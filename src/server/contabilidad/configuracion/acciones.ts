"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";

import { requerirUsuario, type UsuarioSesion } from "@/lib/auth";
import { enTransaccionComo } from "@/lib/db";
import { esFechaIso, esUuid, montoValido } from "@/lib/contabilidad/formato";
import { esTipoComprobanteRd } from "@/lib/contabilidad/comprobantes-rd";
import { limpiarIdentificacion, rncValido } from "@/lib/contabilidad/identificacion";
import {
  esFormatoValorCargo,
  esPropositoCargo,
  esTipoValorCargo,
} from "@/lib/contabilidad/impuestos-cargos";
import { usuarioTienePermiso, type Permiso } from "@/lib/rbac";
import { fijarAccion } from "@/server/contabilidad/bitacora";
import { esDeEjercicioCerrado } from "@/server/contabilidad/cierre/ejercicio";
import { FORMA_PARAMETRO_SQL } from "@/server/contabilidad/configuracion/consultas";
import { contextoDe, estadoDeError, type EstadoErrorContable } from "@/server/contabilidad/sesion";

/**
 * Escrituras de Configuración contable (§4.13).
 *
 * Dos permisos distintos, porque son dos responsabilidades distintas:
 * `configurar` toca la entidad, los parámetros y el catálogo; cerrar y
 * reabrir un período es `cerrar_periodo`, que congela o descongela meses
 * enteros de registros. `owner` no tiene ninguno de los dos: audita.
 *
 * Todo va por `enTransaccionComo`: la bitácora de la base aborta cualquier
 * escritura sin usuario. Nada se borra: un parámetro nuevo cierra el
 * anterior, una cuenta se desactiva.
 */

export type EstadoConfig = {
  estado:
    | "inicial"
    | "ok"
    | "no_permitido"
    | "no_encontrado"
    | "datos_invalidos"
    | "rnc_invalido"
    | "email_invalido"
    | "cifra_invalida"
    | "fecha_invalida"
    | "fecha_anterior"
    | "fecha_solapada"
    | "fecha_en_periodo_cerrado"
    | "forma_no_editable"
    | "periodo_con_borradores"
    | "periodo_no_abierto"
    | "periodo_no_cerrado"
    | "ejercicio_cerrado"
    | "motivo_requerido"
    | "codigo_invalido"
    | "codigo_repetido"
    | "padre_inactivo"
    | "padre_con_movimientos"
    | "padre_en_uso"
    | "cuenta_con_saldo"
    | "subcuentas_activas"
    | "cuenta_en_uso"
    | "cuenta_con_movimientos"
    | "cuenta_con_hijas"
    | EstadoErrorContable;
};

type Estado = EstadoConfig["estado"];

function texto(datos: FormData, campo: string, maximo: number): string {
  return String(datos.get(campo) ?? "").trim().slice(0, maximo);
}

/** El permiso se comprueba aquí y no solo en la página: una acción se puede llamar sin pasar por ella. */
async function usuarioCon(permiso: Permiso): Promise<UsuarioSesion | null> {
  const usuario = await requerirUsuario();
  return usuarioTienePermiso(usuario, permiso) ? usuario : null;
}

/** Errores que lanzan las funciones de 0048 con un texto fijo. */
const ERRORES_SQL = [
  "periodo_con_borradores",
  "periodo_no_abierto",
  "periodo_no_cerrado",
  "ejercicio_cerrado",
  "motivo_requerido",
] as const;

function traducirError(error: unknown): Estado {
  const mensaje = error instanceof Error ? error.message : String(error);
  const conocido = ERRORES_SQL.find((clave) => mensaje.includes(clave));
  if (conocido) return conocido;
  if ((error as { code?: string })?.code === "23505") return "codigo_repetido";
  return estadoDeError(error);
}

/** Error de negocio dentro de la transacción: aborta y llega a la pantalla con su estado. */
class Rechazo extends Error {
  constructor(public readonly estado: Estado) {
    super(estado);
  }
}

async function ejecutar(
  usuario: UsuarioSesion,
  trabajo: (cliente: PoolClient) => Promise<void>,
): Promise<EstadoConfig> {
  try {
    await enTransaccionComo(await contextoDe(usuario), trabajo);
  } catch (error) {
    if (error instanceof Rechazo) return { estado: error.estado };
    return { estado: traducirError(error) };
  }
  revalidatePath("/[locale]/contabilidad/configuracion", "page");
  revalidatePath("/[locale]/configuracion/contabilidad", "page");
  revalidatePath("/[locale]/contabilidad/cajas", "layout");
  return { estado: "ok" };
}

// ----------------------------------------------------------------
// Entidad
// ----------------------------------------------------------------

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEFONO = /^[0-9+()\-\s.]{7,25}$/;

export async function guardarEntidad(_previo: EstadoConfig, datos: FormData): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const razonSocial = texto(datos, "razon_social", 200);
  const nombreComercial = texto(datos, "nombre_comercial", 200) || null;
  const rnc = limpiarIdentificacion(texto(datos, "rnc", 20)) || null;
  const mes = Number(texto(datos, "inicio_ejercicio_mes", 2));
  const decimales = Number(texto(datos, "decimales", 1));
  const direccion = texto(datos, "direccion", 300) || null;
  const telefono = texto(datos, "telefono", 25) || null;
  const email = texto(datos, "email", 160).toLowerCase() || null;

  if (!razonSocial || !Number.isInteger(mes) || mes < 1 || mes > 12
      || !Number.isInteger(decimales) || decimales < 0 || decimales > 4
      || (telefono && !TELEFONO.test(telefono))) {
    return { estado: "datos_invalidos" };
  }
  // El RNC sale en cada formato de la DGII: uno con el verificador mal
  // haría rechazar el envío entero, así que se valida el dígito y no solo
  // que sean nueve.
  if (rnc && !rncValido(rnc)) return { estado: "rnc_invalido" };
  if (email && !EMAIL.test(email)) return { estado: "email_invalido" };

  // `emision_comprobantes_habilitada` no se toca: la Fundación no emite
  // e-CF y encenderla sin un facturador homologado detrás sería mentirle
  // a la DGII. No hay campo que la reciba.
  return ejecutar(usuario, async (cliente) => {
    const { rowCount } = await cliente.query(
      `UPDATE contabilidad.entidad
          SET razon_social = $1, nombre_comercial = $2, rnc = $3, inicio_ejercicio_mes = $4,
              decimales = $5, direccion = $6, telefono = $7, email = $8,
              actualizado_por = $9, actualizado_en = now()
        WHERE id`,
      [razonSocial, nombreComercial, rnc, mes, decimales, direccion, telefono, email, usuario.id],
    );
    if (!rowCount) throw new Rechazo("no_encontrado");
  });
}

// ----------------------------------------------------------------
// Parámetros legales
// ----------------------------------------------------------------

/**
 * "18" → "0.18", "2.87" → "0.0287". Se corre la coma sobre los dígitos en
 * texto: 2.87 / 100 en float da 0.028700000000000003, y ese número acabaría
 * guardado en el jsonb.
 */
function porcentajeAFraccion(porcentaje: string): string | null {
  const limpio = porcentaje.trim().replace(",", ".");
  const partes = /^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(limpio);
  if (!partes) return null;
  const [, entero, decimales = ""] = partes;
  if (Number(entero) > 100 || (Number(entero) === 100 && /[1-9]/.test(decimales))) return null;

  const escala = decimales.length + 2;
  const digitos = ((entero + decimales).replace(/^0+/, "") || "0").padStart(escala + 1, "0");
  const fraccion = `${digitos.slice(0, -escala)}.${digitos.slice(-escala)}`;
  return fraccion.replace(/0+$/, "").replace(/\.$/, "");
}

type UltimaVigencia = { id: string; desde: string; hasta: string | null; forma: string };

/**
 * Una vigencia nueva: inserta la fila y cierra la anterior en la misma
 * transacción. El valor anterior NO se edita: los cálculos de un mes ya
 * pasado tienen que seguir dando lo mismo (§1.9).
 */
export async function nuevaVigencia(_previo: EstadoConfig, datos: FormData): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const clave = texto(datos, "clave", 120);
  const desde = texto(datos, "desde", 10);
  const cifraTexto = texto(datos, "cifra", 20);
  const fuente = texto(datos, "fuente", 200);
  const nota = texto(datos, "nota", 500) || null;

  if (!clave || fuente.length < 3) return { estado: "datos_invalidos" };
  if (!esFechaIso(desde)) return { estado: "fecha_invalida" };

  return ejecutar(usuario, async (cliente) => {
    // Dos personas cargando a la vez la misma clave podrían cerrar la misma
    // fila dos veces; el bloqueo por clave las pone en fila.
    await cliente.query(`SELECT pg_advisory_xact_lock(hashtext('contabilidad.parametro:' || $1))`, [clave]);

    const { rows } = await cliente.query<UltimaVigencia>(
      `SELECT p.id, to_char(p.vigente_desde, 'YYYY-MM-DD') AS desde,
              to_char(p.vigente_hasta, 'YYYY-MM-DD') AS hasta, ${FORMA_PARAMETRO_SQL} AS forma
         FROM contabilidad.parametro p
        WHERE p.clave = $1
        ORDER BY p.vigente_desde DESC
        LIMIT 1`,
      [clave],
    );
    const ultima = rows[0];
    if (!ultima) throw new Rechazo("no_encontrado");
    if (ultima.forma !== "tasa" && ultima.forma !== "monto") throw new Rechazo("forma_no_editable");

    const cifra = ultima.forma === "tasa" ? porcentajeAFraccion(cifraTexto) : montoValido(cifraTexto);
    if (cifra === null) throw new Rechazo("cifra_invalida");
    // Las fechas ISO se comparan bien como texto.
    if (desde <= ultima.desde) throw new Rechazo("fecha_anterior");
    if (ultima.hasta && desde < ultima.hasta) throw new Rechazo("fecha_solapada");

    // Un mes cerrado ya se calculó con la tasa de entonces: una vigencia
    // que empiece dentro de él cambiaría lo que dicen sus libros.
    const cerrado = await cliente.query(
      `SELECT 1 FROM contabilidad.periodo_contable
        WHERE estado = 'cerrado'
          AND (make_date(anio, mes, 1) + interval '1 month')::date > $1::date
        LIMIT 1`,
      [desde],
    );
    if (cerrado.rowCount) throw new Rechazo("fecha_en_periodo_cerrado");

    if (!ultima.hasta) {
      await cliente.query(
        `UPDATE contabilidad.parametro SET vigente_hasta = $2::date WHERE id = $1 AND vigente_hasta IS NULL`,
        [ultima.id, desde],
      );
    }

    // El valor nuevo copia la forma del anterior (y sus otras claves, como
    // los conceptos de una retención): solo cambia la cifra. `to_jsonb` de
    // un NUMERIC guarda el decimal exacto.
    await cliente.query(
      `INSERT INTO contabilidad.parametro (clave, valor, vigente_desde, fuente, nota)
       SELECT p.clave,
              CASE WHEN jsonb_typeof(p.valor) = 'object'
                   THEN jsonb_set(p.valor, ARRAY[$2::text], to_jsonb($3::numeric))
                   ELSE to_jsonb($3::numeric) END,
              $4::date, $5, $6
         FROM contabilidad.parametro p
        WHERE p.id = $1`,
      [ultima.id, ultima.forma, cifra, desde, fuente, nota],
    );
  });
}

// ----------------------------------------------------------------
// Períodos
// ----------------------------------------------------------------

export async function cerrarPeriodo(_previo: EstadoConfig, datos: FormData): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.cerrar_periodo");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  if (!esUuid(id)) return { estado: "no_encontrado" };

  return ejecutar(usuario, async (cliente) => {
    await fijarAccion(cliente, "cerrar_periodo");
    await cliente.query(`SELECT contabilidad.cerrar_periodo($1)`, [id]);
  });
}

export async function reabrirPeriodo(_previo: EstadoConfig, datos: FormData): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.cerrar_periodo");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const motivo = texto(datos, "motivo", 500);
  if (!esUuid(id)) return { estado: "no_encontrado" };
  // La base vuelve a exigirlo; aquí se corta antes para no abrir una
  // transacción que va a fallar.
  if (motivo.length < 10) return { estado: "motivo_requerido" };

  return ejecutar(usuario, async (cliente) => {
    if (await esDeEjercicioCerrado(cliente, id)) throw new Rechazo("ejercicio_cerrado");
    await fijarAccion(cliente, "reabrir_periodo", motivo);
    await cliente.query(`SELECT contabilidad.reabrir_periodo($1, $2)`, [id, motivo]);
  });
}

// ----------------------------------------------------------------
// Catálogo de cuentas
// ----------------------------------------------------------------

type CuentaBloqueada = {
  id: string;
  codigo: string;
  tipo: string;
  activa: boolean;
  admite_movimiento: boolean;
  padre_activo: boolean | null;
};

async function bloquearCuenta(cliente: PoolClient, id: string): Promise<CuentaBloqueada> {
  const { rows } = await cliente.query<CuentaBloqueada>(
    `SELECT c.id, c.codigo, c.tipo, c.activa, c.admite_movimiento, p.activa AS padre_activo
       FROM contabilidad.cuenta_contable c
       LEFT JOIN contabilidad.cuenta_contable p ON p.id = c.padre_id
      WHERE c.id = $1
        FOR UPDATE OF c`,
    [id],
  );
  if (!rows[0]) throw new Rechazo("no_encontrado");
  return rows[0];
}

/**
 * Categorías, cuentas bancarias, cajas y recibos que escriben asientos
 * contra esta cuenta. Si deja de ser hoja o se desactiva, el siguiente
 * recibo de esa categoría fallaría al contabilizar.
 */
async function cuentaEnUso(cliente: PoolClient, id: string): Promise<boolean> {
  const { rowCount } = await cliente.query(
    `SELECT 1 FROM contabilidad.categoria WHERE cuenta_id = $1 AND activa
     UNION ALL
     SELECT 1 FROM contabilidad.cuenta_bancaria WHERE cuenta_contable_id = $1 AND estado = 'activa'
     UNION ALL
     SELECT 1 FROM contabilidad.caja WHERE cuenta_contable_id = $1 AND estado = 'activa'
     UNION ALL
     SELECT 1 FROM contabilidad.recibo WHERE cuenta_contrapartida_id = $1 AND estado = 'borrador'
     LIMIT 1`,
    [id],
  );
  return Boolean(rowCount);
}

const SEGMENTO = /^\d{1,4}$/;

export async function crearSubcuenta(_previo: EstadoConfig, datos: FormData): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const padreId = texto(datos, "padre_id", 40);
  const codigo = texto(datos, "codigo", 40);
  const nombre = texto(datos, "nombre", 160);
  if (!esUuid(padreId)) return { estado: "no_encontrado" };
  if (!nombre) return { estado: "datos_invalidos" };

  return ejecutar(usuario, async (cliente) => {
    const padre = await bloquearCuenta(cliente, padreId);
    if (!padre.activa) throw new Rechazo("padre_inactivo");
    // El código dice dónde está la cuenta en el árbol: una hija cuyo
    // código no empiece por el del padre se perdería en los reportes.
    if (!codigo.startsWith(`${padre.codigo}.`) || !SEGMENTO.test(codigo.slice(padre.codigo.length + 1))) {
      throw new Rechazo("codigo_invalido");
    }

    const repetido = await cliente.query(
      `SELECT 1 FROM contabilidad.cuenta_contable WHERE codigo = $1`,
      [codigo],
    );
    if (repetido.rowCount) throw new Rechazo("codigo_repetido");

    if (padre.admite_movimiento) {
      // Una cuenta con movimientos que pasa a tener hijas dejaría su saldo
      // en un nivel que ya no recibe asientos: el saldo no se movería nunca.
      const movimientos = await cliente.query(
        `SELECT 1 FROM contabilidad.asiento_linea WHERE cuenta_id = $1 LIMIT 1`,
        [padre.id],
      );
      if (movimientos.rowCount) throw new Rechazo("padre_con_movimientos");
      if (await cuentaEnUso(cliente, padre.id)) throw new Rechazo("padre_en_uso");
      await cliente.query(
        `UPDATE contabilidad.cuenta_contable SET admite_movimiento = false WHERE id = $1`,
        [padre.id],
      );
    }

    await cliente.query(
      `INSERT INTO contabilidad.cuenta_contable
         (codigo, nombre, tipo, padre_id, admite_movimiento, agregar_a_facturas,
          agregar_a_caja_chica, agregar_a_caja_ingreso, agregar_a_caja_egreso)
       VALUES ($1, $2, $3, $4, true, $5, $6, $7, $8)`,
      [
        codigo,
        nombre,
        padre.tipo,
        padre.id,
        texto(datos, "agregar_a_facturas", 1) === "1",
        texto(datos, "agregar_a_caja_chica", 1) === "1",
        texto(datos, "agregar_a_caja_ingreso", 1) === "1",
        texto(datos, "agregar_a_caja_egreso", 1) === "1",
      ],
    );
  });
}

const TIPOS = ["activo", "pasivo", "patrimonio", "ingreso", "gasto"] as const;
const RAIZ = /^\d{1,2}$/;

/** Ids de la cuenta y de todas sus descendientes: el código dice dónde cuelga cada una. */
async function ramaDe(cliente: PoolClient, codigo: string): Promise<string[]> {
  const { rows } = await cliente.query<{ id: string }>(
    `SELECT id FROM contabilidad.cuenta_contable
      WHERE codigo = $1 OR starts_with(codigo, $1 || '.')`,
    [codigo],
  );
  return rows.map((f) => f.id);
}

async function ramaConMovimientos(cliente: PoolClient, ids: string[]): Promise<boolean> {
  const { rowCount } = await cliente.query(
    `SELECT 1 FROM contabilidad.asiento_linea WHERE cuenta_id = ANY($1::uuid[]) LIMIT 1`,
    [ids],
  );
  return Boolean(rowCount);
}

async function ramaEnUso(cliente: PoolClient, ids: string[]): Promise<boolean> {
  for (const id of ids) if (await cuentaEnUso(cliente, id)) return true;
  return false;
}

/**
 * Edita una cuenta: nombre siempre; código, tipo y si recibe asientos solo
 * mientras nada dependa de ellos. Los reportes, la nómina y el cierre
 * buscan cuentas por código y por tipo, así que cambiarlos con asientos o
 * con una categoría, caja o banco apuntando a la cuenta los descuadraría.
 */
export async function editarCuenta(_previo: EstadoConfig, datos: FormData): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const nombre = texto(datos, "nombre", 160);
  const codigoNuevo = texto(datos, "codigo", 40);
  const tipoNuevo = texto(datos, "tipo", 20);
  const movimientoNuevo = texto(datos, "movimiento", 1) === "1";
  const agregarAFacturasNuevo = movimientoNuevo && texto(datos, "agregar_a_facturas", 1) === "1";
  const agregarACajaChicaNuevo = movimientoNuevo && texto(datos, "agregar_a_caja_chica", 1) === "1";
  const agregarACajaIngresoNuevo = movimientoNuevo && texto(datos, "agregar_a_caja_ingreso", 1) === "1";
  const agregarACajaEgresoNuevo = movimientoNuevo && texto(datos, "agregar_a_caja_egreso", 1) === "1";
  if (!esUuid(id)) return { estado: "no_encontrado" };
  if (!nombre) return { estado: "datos_invalidos" };

  return ejecutar(usuario, async (cliente) => {
    const { rows } = await cliente.query<{
      codigo: string;
      tipo: string;
      padre_id: string | null;
      admite_movimiento: boolean;
      padre_codigo: string | null;
    }>(
      `SELECT c.codigo, c.tipo, c.padre_id, c.admite_movimiento, p.codigo AS padre_codigo
         FROM contabilidad.cuenta_contable c
         LEFT JOIN contabilidad.cuenta_contable p ON p.id = c.padre_id
        WHERE c.id = $1
          FOR UPDATE OF c`,
      [id],
    );
    const cuenta = rows[0];
    if (!cuenta) throw new Rechazo("no_encontrado");

    const cambiaCodigo = codigoNuevo !== "" && codigoNuevo !== cuenta.codigo;
    const cambiaTipo = tipoNuevo !== "" && tipoNuevo !== cuenta.tipo;
    const cambiaMovimiento = movimientoNuevo !== cuenta.admite_movimiento;
    const rama = await ramaDe(cliente, cuenta.codigo);

    if (cambiaCodigo || cambiaTipo || cambiaMovimiento) {
      if (await ramaConMovimientos(cliente, rama)) throw new Rechazo("cuenta_con_movimientos");
      if (await ramaEnUso(cliente, rama)) throw new Rechazo("cuenta_en_uso");
    }

    if (cambiaCodigo) {
      const valido = cuenta.padre_codigo
        ? codigoNuevo.startsWith(`${cuenta.padre_codigo}.`) &&
          SEGMENTO.test(codigoNuevo.slice(cuenta.padre_codigo.length + 1))
        : RAIZ.test(codigoNuevo);
      if (!valido) throw new Rechazo("codigo_invalido");
      // Fuera de su propia rama, que se va a renumerar con ella.
      const choque = await cliente.query(
        `SELECT 1 FROM contabilidad.cuenta_contable
          WHERE (codigo = $1 OR starts_with(codigo, $1 || '.'))
            AND NOT (codigo = $2 OR starts_with(codigo, $2 || '.'))
          LIMIT 1`,
        [codigoNuevo, cuenta.codigo],
      );
      if (choque.rowCount) throw new Rechazo("codigo_repetido");
      await cliente.query(
        `UPDATE contabilidad.cuenta_contable
            SET codigo = $1 || substr(codigo, length($2) + 1)
          WHERE id = ANY($3::uuid[])`,
        [codigoNuevo, cuenta.codigo, rama],
      );
    }

    if (cambiaTipo) {
      // Las hijas heredan el tipo de la madre: solo una raíz lo decide.
      if (cuenta.padre_id || !TIPOS.includes(tipoNuevo as (typeof TIPOS)[number])) {
        throw new Rechazo("datos_invalidos");
      }
      await cliente.query(
        `UPDATE contabilidad.cuenta_contable SET tipo = $1 WHERE id = ANY($2::uuid[])`,
        [tipoNuevo, rama],
      );
    }

    if (cambiaMovimiento && movimientoNuevo) {
      const hijas = await cliente.query(
        `SELECT 1 FROM contabilidad.cuenta_contable WHERE padre_id = $1 LIMIT 1`,
        [id],
      );
      if (hijas.rowCount) throw new Rechazo("cuenta_con_hijas");
    }

    await cliente.query(
      `UPDATE contabilidad.cuenta_contable
          SET nombre = $2,
              admite_movimiento = $3,
              agregar_a_facturas = $4,
              agregar_a_caja_chica = $5,
              agregar_a_caja_ingreso = $6,
              agregar_a_caja_egreso = $7
        WHERE id = $1`,
      [
        id,
        nombre,
        movimientoNuevo,
        agregarAFacturasNuevo,
        agregarACajaChicaNuevo,
        agregarACajaIngresoNuevo,
        agregarACajaEgresoNuevo,
      ],
    );
  });
}

/** Una cuenta de primer nivel (un tipo nuevo de rubro). Nace agrupadora: sus hijas son las que reciben asientos. */
export async function crearCuentaRaiz(_previo: EstadoConfig, datos: FormData): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const codigo = texto(datos, "codigo", 4);
  const nombre = texto(datos, "nombre", 160);
  const tipo = texto(datos, "tipo", 20);
  if (!nombre || !TIPOS.includes(tipo as (typeof TIPOS)[number])) return { estado: "datos_invalidos" };
  if (!RAIZ.test(codigo)) return { estado: "codigo_invalido" };

  return ejecutar(usuario, async (cliente) => {
    await cliente.query(
      `INSERT INTO contabilidad.cuenta_contable (codigo, nombre, tipo, padre_id, admite_movimiento)
       VALUES ($1, $2, $3, NULL, false)`,
      [codigo, nombre, tipo],
    );
  });
}

export async function cambiarEstadoCuenta(_previo: EstadoConfig, datos: FormData): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const activar = texto(datos, "activar", 1) === "1";
  if (!esUuid(id)) return { estado: "no_encontrado" };

  return ejecutar(usuario, async (cliente) => {
    const cuenta = await bloquearCuenta(cliente, id);
    if (cuenta.activa === activar) return;

    if (activar) {
      if (cuenta.padre_activo === false) throw new Rechazo("padre_inactivo");
    } else {
      // Una cuenta con saldo que desaparece del catálogo descuadra el
      // balance: primero se traslada el saldo con un asiento.
      const saldo = await cliente.query(
        `SELECT 1 FROM contabilidad.asiento_linea WHERE cuenta_id = $1
          HAVING sum(debe) - sum(haber) <> 0`,
        [id],
      );
      if (saldo.rowCount) throw new Rechazo("cuenta_con_saldo");
      const hijas = await cliente.query(
        `SELECT 1 FROM contabilidad.cuenta_contable WHERE padre_id = $1 AND activa LIMIT 1`,
        [id],
      );
      if (hijas.rowCount) throw new Rechazo("subcuentas_activas");
      if (await cuentaEnUso(cliente, id)) throw new Rechazo("cuenta_en_uso");
    }

    await cliente.query(
      `UPDATE contabilidad.cuenta_contable SET activa = $2 WHERE id = $1`,
      [id, activar],
    );
  });
}

// ----------------------------------------------------------------
// Formatos de estado de cuenta bancario (0126)
// ----------------------------------------------------------------

function parsearListaColumnas(crudo: string): string[] {
  return crudo
    .split(/[,\n]/)
    .map((c) => c.trim())
    .filter(Boolean);
}

export async function guardarFormatoEstadoBanco(
  _previo: EstadoConfig,
  datos: FormData,
): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const nombre = texto(datos, "nombre", 120);
  const filasTexto = texto(datos, "filas_omitir_inicio", 4);
  const filasOmitirInicio = filasTexto === "" ? Number.NaN : Number(filasTexto);
  const omitirUltimaFila = texto(datos, "omitir_ultima_fila", 1) === "1";
  const columnas = parsearListaColumnas(texto(datos, "columnas", 1000));

  if (id && !esUuid(id)) return { estado: "no_encontrado" };
  if (
    !nombre ||
    !Number.isInteger(filasOmitirInicio) ||
    filasOmitirInicio < 0 ||
    filasOmitirInicio > 100 ||
    columnas.length === 0
  ) {
    return { estado: "datos_invalidos" };
  }

  return ejecutar(usuario, async (cliente) => {
    if (id) {
      await fijarAccion(cliente, "editar");
      const { rowCount } = await cliente.query(
        `UPDATE contabilidad.formato_estado_banco
            SET nombre = $2,
                filas_omitir_inicio = $3,
                omitir_ultima_fila = $4,
                columnas = $5::jsonb,
                actualizado_en = now()
          WHERE id = $1`,
        [id, nombre, filasOmitirInicio, omitirUltimaFila, JSON.stringify(columnas)],
      );
      if (!rowCount) throw new Rechazo("no_encontrado");
    } else {
      await cliente.query(
        `INSERT INTO contabilidad.formato_estado_banco
           (nombre, filas_omitir_inicio, omitir_ultima_fila, columnas, activo)
         VALUES ($1, $2, $3, $4::jsonb, true)`,
        [nombre, filasOmitirInicio, omitirUltimaFila, JSON.stringify(columnas)],
      );
    }
  });
}

export async function cambiarEstadoFormatoEstadoBanco(
  _previo: EstadoConfig,
  datos: FormData,
): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const activo = texto(datos, "activo", 1) === "1";
  if (!esUuid(id)) return { estado: "no_encontrado" };

  return ejecutar(usuario, async (cliente) => {
    await fijarAccion(cliente, "editar");
    const { rowCount } = await cliente.query(
      `UPDATE contabilidad.formato_estado_banco
          SET activo = $2, actualizado_en = now()
        WHERE id = $1`,
      [id, activo],
    );
    if (!rowCount) throw new Rechazo("no_encontrado");
  });
}

// ----------------------------------------------------------------
// Parámetros legales: Impuestos y Cargos / Reglas legales (0134)
// ----------------------------------------------------------------

function valorCargoValido(crudo: string, formato: "numero" | "porcentaje"): string | null {
  const limpio = crudo.replace(/,/g, "").trim();
  if (!/^\d+(?:\.\d{1,4})?$/.test(limpio)) return null;
  const n = Number(limpio);
  if (!Number.isFinite(n) || n < 0) return null;
  if (formato === "porcentaje" && n > 100) return null;
  if (formato === "numero" && n > 999_999_999_999.99) return null;
  return limpio;
}

export async function guardarImpuestoCargo(
  _previo: EstadoConfig,
  datos: FormData,
): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const nombre = texto(datos, "nombre", 160);
  const tipoValor = texto(datos, "tipo_valor", 20);
  const formatoCrudo = texto(datos, "formato_valor", 20);
  const valorCrudo = texto(datos, "valor", 24);
  const proposito = texto(datos, "proposito", 20);
  const cuentaId = texto(datos, "cuenta_id", 40);

  if (id && !esUuid(id)) return { estado: "no_encontrado" };
  if (!nombre || !esTipoValorCargo(tipoValor) || !esPropositoCargo(proposito) || !esUuid(cuentaId)) {
    return { estado: "datos_invalidos" };
  }

  let formatoValor: "numero" | "porcentaje" | null = null;
  let valor: string | null = null;

  if (tipoValor === "fijo") {
    if (!esFormatoValorCargo(formatoCrudo)) return { estado: "datos_invalidos" };
    const limpio = valorCargoValido(valorCrudo, formatoCrudo);
    if (limpio === null) return { estado: "cifra_invalida" };
    formatoValor = formatoCrudo;
    valor = limpio;
  }

  const res = await ejecutar(usuario, async (cliente) => {
    const cuentaOk = await cliente.query(
      `SELECT 1 FROM contabilidad.cuenta_contable
        WHERE id = $1 AND admite_movimiento = true AND activa = true`,
      [cuentaId],
    );
    if (!cuentaOk.rowCount) throw new Rechazo("datos_invalidos");

    if (id) {
      await fijarAccion(cliente, "editar");
      const { rowCount } = await cliente.query(
        `UPDATE contabilidad.impuesto_cargo
            SET nombre = $2,
                tipo_valor = $3,
                formato_valor = $4,
                valor = $5::numeric,
                proposito = $6,
                cuenta_id = $7,
                actualizado_en = now()
          WHERE id = $1`,
        [id, nombre, tipoValor, formatoValor, valor, proposito, cuentaId],
      );
      if (!rowCount) throw new Rechazo("no_encontrado");
    } else {
      await cliente.query(
        `INSERT INTO contabilidad.impuesto_cargo
           (nombre, tipo_valor, formato_valor, valor, proposito, cuenta_id, activo)
         VALUES ($1, $2, $3, $4::numeric, $5, $6, true)`,
        [nombre, tipoValor, formatoValor, valor, proposito, cuentaId],
      );
    }
  });
  if (res.estado === "ok") {
    revalidatePath("/[locale]/contabilidad/bancos", "layout");
    revalidatePath("/[locale]/contabilidad/cuentas-por-pagar", "layout");
  }
  return res;
}

export async function cambiarEstadoImpuestoCargo(
  _previo: EstadoConfig,
  datos: FormData,
): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const activo = texto(datos, "activo", 1) === "1";
  if (!esUuid(id)) return { estado: "no_encontrado" };

  const res = await ejecutar(usuario, async (cliente) => {
    await fijarAccion(cliente, "editar");
    const { rowCount } = await cliente.query(
      `UPDATE contabilidad.impuesto_cargo
          SET activo = $2, actualizado_en = now()
        WHERE id = $1`,
      [id, activo],
    );
    if (!rowCount) throw new Rechazo("no_encontrado");
  });
  if (res.estado === "ok") {
    revalidatePath("/[locale]/contabilidad/bancos", "layout");
    revalidatePath("/[locale]/contabilidad/cuentas-por-pagar", "layout");
  }
  return res;
}

export async function guardarReglaLegal(
  _previo: EstadoConfig,
  datos: FormData,
): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const nombre = texto(datos, "nombre", 160);
  const valor = texto(datos, "valor", 120) || null;
  const descripcion = texto(datos, "descripcion", 400) || null;

  if (id && !esUuid(id)) return { estado: "no_encontrado" };
  if (!nombre) return { estado: "datos_invalidos" };

  return ejecutar(usuario, async (cliente) => {
    if (id) {
      await fijarAccion(cliente, "editar");
      const { rowCount } = await cliente.query(
        `UPDATE contabilidad.regla_legal
            SET nombre = $2, valor = $3, descripcion = $4, actualizado_en = now()
          WHERE id = $1`,
        [id, nombre, valor, descripcion],
      );
      if (!rowCount) throw new Rechazo("no_encontrado");
    } else {
      await cliente.query(
        `INSERT INTO contabilidad.regla_legal (nombre, valor, descripcion, activo)
         VALUES ($1, $2, $3, true)`,
        [nombre, valor, descripcion],
      );
    }
  });
}

export async function cambiarEstadoReglaLegal(
  _previo: EstadoConfig,
  datos: FormData,
): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const activo = texto(datos, "activo", 1) === "1";
  if (!esUuid(id)) return { estado: "no_encontrado" };

  return ejecutar(usuario, async (cliente) => {
    await fijarAccion(cliente, "editar");
    const { rowCount } = await cliente.query(
      `UPDATE contabilidad.regla_legal
          SET activo = $2, actualizado_en = now()
        WHERE id = $1`,
      [id, activo],
    );
    if (!rowCount) throw new Rechazo("no_encontrado");
  });
}

// ----------------------------------------------------------------
// Retenciones de factura (0175)
// ----------------------------------------------------------------

/** `Servicios técnicos 2 %` → `isr_servicios_tecnicos_2`: el código nace del nombre y ya no cambia. */
function codigoDeRetencion(impuesto: string, nombre: string, porcentaje: number): string {
  const base = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);

  return `${impuesto}_${base || "retencion"}_${String(porcentaje).replace(".", "_")}`.slice(0, 80);
}

/**
 * Crear o editar una retención. El porcentaje llega como se escribe (10, 5.4, 2) y se guarda como
 * tasa efectiva (0.10, 0.054, 0.02). Al editar, el `codigo` no cambia: es lo que guardan las
 * facturas ya registradas.
 */
export async function guardarRetencionFactura(
  _previo: EstadoConfig,
  datos: FormData,
): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const codigo = texto(datos, "codigo", 80);
  const impuesto = texto(datos, "impuesto", 10);
  const nombre = texto(datos, "nombre", 200);
  const nombreEn = texto(datos, "nombre_en", 200) || null;
  const porcentaje = Number(texto(datos, "porcentaje", 12).replace(",", "."));
  const etiqueta = texto(datos, "etiqueta_tasa", 60) || null;
  const baseLegal = texto(datos, "base_legal", 160) || null;
  const aplicaA = texto(datos, "aplica_a", 10) || "ambos";

  if (!nombre || (impuesto !== "isr" && impuesto !== "itbis")) return { estado: "datos_invalidos" };
  if (!["fisica", "juridica", "ambos"].includes(aplicaA)) return { estado: "datos_invalidos" };
  if (!Number.isFinite(porcentaje) || porcentaje <= 0 || porcentaje > 100) return { estado: "cifra_invalida" };
  if (codigo && !/^[a-z0-9_]{3,80}$/.test(codigo)) return { estado: "no_encontrado" };

  const tasa = Math.round(porcentaje * 1000) / 100000;

  return ejecutar(usuario, async (cliente) => {
    if (codigo) {
      await fijarAccion(cliente, "editar");
      const { rowCount } = await cliente.query(
        `UPDATE contabilidad.retencion_factura
            SET impuesto = $2, nombre = $3, nombre_en = $4, tasa = $5, etiqueta_tasa = $6,
                base_legal = $7, aplica_a = $8, actualizado_en = now()
          WHERE codigo = $1`,
        [codigo, impuesto, nombre, nombreEn, tasa, etiqueta, baseLegal, aplicaA],
      );
      if (!rowCount) throw new Rechazo("no_encontrado");
    } else {
      // Al final de su impuesto; si el código ya existe (mismo nombre y tasa), no se duplica.
      const { rowCount } = await cliente.query(
        `INSERT INTO contabilidad.retencion_factura
                (codigo, impuesto, nombre, nombre_en, tasa, etiqueta_tasa, base_legal, aplica_a, orden)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8,
                 coalesce((SELECT max(orden) FROM contabilidad.retencion_factura WHERE impuesto = $2), 0) + 10)
         ON CONFLICT (codigo) DO NOTHING`,
        [codigoDeRetencion(impuesto, nombre, porcentaje), impuesto, nombre, nombreEn, tasa, etiqueta, baseLegal, aplicaA],
      );
      if (!rowCount) throw new Rechazo("datos_invalidos");
    }
  });
}

/** Activar o desactivar: en contabilidad nada se borra. */
export async function cambiarEstadoRetencionFactura(
  _previo: EstadoConfig,
  datos: FormData,
): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const codigo = texto(datos, "id", 80);
  const activo = texto(datos, "activo", 1) === "1";
  if (!/^[a-z0-9_]{3,80}$/.test(codigo)) return { estado: "no_encontrado" };

  return ejecutar(usuario, async (cliente) => {
    await fijarAccion(cliente, "editar");
    const { rowCount } = await cliente.query(
      `UPDATE contabilidad.retencion_factura SET activo = $2, actualizado_en = now() WHERE codigo = $1`,
      [codigo, activo],
    );
    if (!rowCount) throw new Rechazo("no_encontrado");
  });
}

// ----------------------------------------------------------------
// Comprobantes fiscales (0140)
// ----------------------------------------------------------------

export async function agregarComprobanteSecuencia(
  _previo: EstadoConfig,
  datos: FormData,
): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const tipo = texto(datos, "tipo", 10).toUpperCase();
  const cantidadTexto = texto(datos, "cantidad", 12).replace(/\D/g, "");
  const cantidad = Number.parseInt(cantidadTexto, 10);

  if (!esTipoComprobanteRd(tipo) || !Number.isInteger(cantidad) || cantidad <= 0 || cantidad > 10_000_000) {
    return { estado: "datos_invalidos" };
  }

  return ejecutar(usuario, async (cliente) => {
    const { rows: [ultima] } = await cliente.query<{ ultimo: string }>(
      `SELECT coalesce(max(hasta), 0)::text AS ultimo
         FROM contabilidad.comprobante_secuencia
        WHERE tipo = $1`,
      [tipo],
    );
    const desde = Number(ultima?.ultimo ?? 0) + 1;
    const hasta = desde + cantidad;

    await fijarAccion(cliente, "crear");
    await cliente.query(
      `INSERT INTO contabilidad.comprobante_secuencia
         (tipo, cantidad, desde, hasta, usados, vigente, creado_por)
       VALUES ($1, $2, $3, $4, 0, NULL, $5)`,
      [tipo, cantidad, desde, hasta, usuario.id],
    );
  });
}

export async function definirVigenciaComprobante(
  _previo: EstadoConfig,
  datos: FormData,
): Promise<EstadoConfig> {
  const usuario = await usuarioCon("contabilidad.configurar");
  if (!usuario) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const respuesta = texto(datos, "vigente", 5);
  if (!esUuid(id) || (respuesta !== "si" && respuesta !== "no")) {
    return { estado: "datos_invalidos" };
  }

  return ejecutar(usuario, async (cliente) => {
    await fijarAccion(cliente, "editar");
    const { rowCount } = await cliente.query(
      `UPDATE contabilidad.comprobante_secuencia
          SET vigente = $2,
              actualizado_por = $3,
              actualizado_en = now()
        WHERE id = $1
          AND vigente IS NULL`,
      [id, respuesta === "si", usuario.id],
    );
    if (!rowCount) throw new Rechazo("no_encontrado");
  });
}

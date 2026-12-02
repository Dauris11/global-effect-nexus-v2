"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";

import { requerirUsuario } from "@/lib/auth";
import { esFechaIso } from "@/lib/contabilidad/formato";
import {
  decimalValido,
  esClaveTasaNomina,
  FRECUENCIAS_NOMINA,
  validarTramos,
  type ErrorTramos,
  type FrecuenciaNomina,
  type TramoIsrEditable,
} from "@/lib/contabilidad/nomina-configuracion";
import { enTransaccionComo } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { fijarAccion } from "@/server/contabilidad/bitacora";
import { contextoDe } from "@/server/contabilidad/sesion";

export type ErrorConfigNomina =
  | ErrorTramos
  | "no_permitido"
  | "datos_invalidos"
  | "no_encontrado"
  | "anio_existente"
  | "sin_escala_base"
  | "fecha_invalida"
  | "fecha_en_periodo_cerrado"
  | "periodo_cerrado_en_escala"
  | "programa_duplicado"
  | "error";

export type ResultadoConfigNomina = { ok: true } | { ok: false; error: ErrorConfigNomina };

class Rechazo extends Error {
  constructor(readonly clave: ErrorConfigNomina) {
    super(clave);
  }
}

/**
 * Estas pantallas reescriben los mismos parámetros que Configuración contable >
 * Parámetros, así que piden el mismo permiso que esa pestaña, además del de
 * nómina con que se entra a la pantalla.
 */
async function usuarioEditor() {
  const usuario = await requerirUsuario();
  const puede =
    usuarioTienePermiso(usuario, "contabilidad.nomina") &&
    usuarioTienePermiso(usuario, "contabilidad.configurar");
  return puede ? usuario : null;
}

async function ejecutar(
  trabajo: (cliente: PoolClient, usuarioId: string) => Promise<void>,
): Promise<ResultadoConfigNomina> {
  const usuario = await usuarioEditor();
  if (!usuario) return { ok: false, error: "no_permitido" };
  try {
    await enTransaccionComo(await contextoDe(usuario), (cliente) => trabajo(cliente, usuario.id));
  } catch (error) {
    if (error instanceof Rechazo) return { ok: false, error: error.clave };
    console.error("[nomina/configuracion]", error);
    return { ok: false, error: "error" };
  }
  revalidatePath("/[locale]/contabilidad/nomina", "layout");
  revalidatePath("/[locale]/contabilidad/configuracion", "page");
  return { ok: true };
}

/** Un mes cerrado ya se calculó con lo de entonces: no se reescribe lo que lo cubre. */
async function hayPeriodoCerradoEntre(
  cliente: PoolClient,
  desde: string,
  hasta: string | null,
): Promise<boolean> {
  const { rowCount } = await cliente.query(
    `SELECT 1 FROM contabilidad.periodo_contable
      WHERE estado = 'cerrado'
        AND (make_date(anio, mes, 1) + interval '1 month')::date > $1::date
        AND ($2::date IS NULL OR make_date(anio, mes, 1) < $2::date)
      LIMIT 1`,
    [desde, hasta],
  );
  return (rowCount ?? 0) > 0;
}

/** Tramos validados → jsonb en SQL, para que los decimales no pasen por `number`. */
async function tramosAJson(cliente: PoolClient, tramos: readonly TramoIsrEditable[]): Promise<string> {
  const col = (f: (t: TramoIsrEditable) => string) => tramos.map((t) => decimalValido(f(t)) ?? "");
  const { rows: [fila] } = await cliente.query<{ json: string }>(
    `SELECT jsonb_agg(jsonb_build_object(
              'desde', d::numeric,
              'hasta', NULLIF(h, '')::numeric,
              'tasa', trim_scale(t::numeric / 100),
              'cuota_fija', c::numeric,
              'excedente_desde', e::numeric
            ) ORDER BY o)::text AS json
       FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])
            WITH ORDINALITY AS x(d, h, t, c, e, o)`,
    [
      col((t) => t.desde),
      tramos.map((t) => (t.hasta.trim() === "" ? "" : decimalValido(t.hasta) ?? "")),
      col((t) => t.tasa),
      col((t) => t.cuota),
      col((t) => t.excedente),
    ],
  );
  return fila.json;
}

// ---------------------------------------------------------------------------
// Escala anual del ISR
// ---------------------------------------------------------------------------

/** Corrige la escala de un año en su sitio: es la misma vigencia, no una nueva. */
export async function guardarEscalaIsrAction(datos: {
  id: string;
  tramos: TramoIsrEditable[];
}): Promise<ResultadoConfigNomina> {
  if (typeof datos?.id !== "string" || !Array.isArray(datos.tramos) || datos.tramos.length > 12) {
    return { ok: false, error: "datos_invalidos" };
  }
  const invalido = validarTramos(datos.tramos);
  if (invalido) return { ok: false, error: invalido };

  return ejecutar(async (cliente) => {
    await cliente.query(`SELECT pg_advisory_xact_lock(hashtext('contabilidad.parametro:isr.escala'))`);
    const { rows: [fila] } = await cliente.query<{ desde: string; hasta: string | null }>(
      `SELECT to_char(vigente_desde, 'YYYY-MM-DD') AS desde, to_char(vigente_hasta, 'YYYY-MM-DD') AS hasta
         FROM contabilidad.parametro
        WHERE id = $1::uuid AND clave = 'isr.escala'
        FOR UPDATE`,
      [datos.id],
    );
    if (!fila) throw new Rechazo("no_encontrado");
    if (await hayPeriodoCerradoEntre(cliente, fila.desde, fila.hasta)) {
      throw new Rechazo("periodo_cerrado_en_escala");
    }

    const tramos = await tramosAJson(cliente, datos.tramos);
    await fijarAccion(cliente, "editar", "Escala ISR (Nómina > Configuración)");
    await cliente.query(
      `UPDATE contabilidad.parametro
          SET valor = jsonb_set(valor, '{tramos}', $2::jsonb)
        WHERE id = $1::uuid`,
      [datos.id, tramos],
    );
  });
}

/**
 * Escala de un año nuevo (ajuste anual por inflación): copia la que rige el 1 de
 * enero de ese año y la deja vigente desde esa fecha hasta la siguiente escala
 * que ya exista, si hay una. La de antes queda cerrada el 31 de diciembre.
 */
export async function crearEscalaIsrAction(datos: { anio: number }): Promise<ResultadoConfigNomina> {
  const anio = Math.trunc(Number(datos?.anio));
  if (!Number.isFinite(anio) || anio < 2020 || anio > 2100) return { ok: false, error: "datos_invalidos" };
  const inicio = `${anio}-01-01`;

  return ejecutar(async (cliente) => {
    await cliente.query(`SELECT pg_advisory_xact_lock(hashtext('contabilidad.parametro:isr.escala'))`);
    const { rowCount: existe } = await cliente.query(
      `SELECT 1 FROM contabilidad.parametro
        WHERE clave = 'isr.escala' AND EXTRACT(YEAR FROM vigente_desde)::int = $1`,
      [anio],
    );
    if (existe) throw new Rechazo("anio_existente");
    if (await hayPeriodoCerradoEntre(cliente, inicio, null)) throw new Rechazo("fecha_en_periodo_cerrado");

    const { rows: [base] } = await cliente.query<{ id: string; hasta: string | null }>(
      `SELECT id, to_char(vigente_hasta, 'YYYY-MM-DD') AS hasta
         FROM contabilidad.parametro
        WHERE clave = 'isr.escala'
          AND vigente_desde <= $1::date
          AND (vigente_hasta IS NULL OR vigente_hasta > $1::date)
        FOR UPDATE`,
      [inicio],
    );
    if (!base) throw new Rechazo("sin_escala_base");

    await fijarAccion(cliente, "crear", `Escala ISR ${anio} (Nómina > Configuración)`);
    await cliente.query(
      `UPDATE contabilidad.parametro SET vigente_hasta = $2::date WHERE id = $1::uuid`,
      [base.id, inicio],
    );
    await cliente.query(
      `INSERT INTO contabilidad.parametro (clave, valor, vigente_desde, vigente_hasta, fuente, nota)
       SELECT 'isr.escala',
              jsonb_set(valor - 'ley', '{anio}', to_jsonb($2::int)),
              $3::date, $4::date,
              'Copia de la escala anterior — ajustar al dato oficial de la DGII',
              'Creada desde Nómina > Configuración.'
         FROM contabilidad.parametro WHERE id = $1::uuid`,
      [base.id, anio, inicio, base.hasta],
    );
  });
}

// ---------------------------------------------------------------------------
// Tasas de la TSS (AFP, SFS, Riesgo laboral, INFOTEP)
// ---------------------------------------------------------------------------

/**
 * Cambia las tasas a partir de una fecha. Si la vigencia que cubre esa fecha
 * empieza ese mismo día, se corrige en su sitio; si no, se cierra en esa fecha y
 * se abre otra hasta donde terminaba la anterior, así una tasa futura ya cargada
 * no se pisa. Solo se escriben las tasas que cambiaron.
 */
export async function guardarTasasNominaAction(datos: {
  vigenteDesde: string;
  tasas: { clave: string; porcentaje: string }[];
}): Promise<ResultadoConfigNomina> {
  if (!esFechaIso(datos?.vigenteDesde)) return { ok: false, error: "fecha_invalida" };
  if (!Array.isArray(datos.tasas)) return { ok: false, error: "datos_invalidos" };

  const tasas: { clave: string; porcentaje: string }[] = [];
  for (const t of datos.tasas) {
    if (!esClaveTasaNomina(String(t?.clave))) return { ok: false, error: "datos_invalidos" };
    const texto = String(t.porcentaje ?? "").trim();
    if (texto === "") continue; // vacío = sin cambios: la base no admite «quitar» una tasa
    const porcentaje = decimalValido(texto);
    if (!porcentaje || Number(porcentaje) > 100) return { ok: false, error: "tasa_fuera_de_rango" };
    tasas.push({ clave: t.clave, porcentaje });
  }
  const desde = datos.vigenteDesde;

  return ejecutar(async (cliente) => {
    if (await hayPeriodoCerradoEntre(cliente, desde, null)) throw new Rechazo("fecha_en_periodo_cerrado");
    await fijarAccion(cliente, "editar", "Tasas TSS (Nómina > Configuración)");

    for (const { clave, porcentaje } of tasas) {
      await cliente.query(`SELECT pg_advisory_xact_lock(hashtext('contabilidad.parametro:' || $1))`, [clave]);
      const { rows: [actual] } = await cliente.query<{
        id: string;
        desde: string;
        hasta: string | null;
        igual: boolean;
      }>(
        `SELECT id, to_char(vigente_desde, 'YYYY-MM-DD') AS desde, to_char(vigente_hasta, 'YYYY-MM-DD') AS hasta,
                (jsonb_typeof(valor) = 'number' AND (valor #>> '{}')::numeric = $3::numeric / 100) AS igual
           FROM contabilidad.parametro
          WHERE clave = $1
            AND vigente_desde <= $2::date
            AND (vigente_hasta IS NULL OR vigente_hasta > $2::date)
          FOR UPDATE`,
        [clave, desde, porcentaje],
      );
      if (actual?.igual) continue;

      if (actual && actual.desde === desde) {
        await cliente.query(
          `UPDATE contabilidad.parametro SET valor = to_jsonb(trim_scale($2::numeric / 100)) WHERE id = $1::uuid`,
          [actual.id, porcentaje],
        );
        continue;
      }
      if (actual) {
        await cliente.query(`UPDATE contabilidad.parametro SET vigente_hasta = $2::date WHERE id = $1::uuid`, [
          actual.id,
          desde,
        ]);
      }
      // Sin vigencia que cubra la fecha, la nueva llega hasta la primera que venga después.
      await cliente.query(
        `INSERT INTO contabilidad.parametro (clave, valor, vigente_desde, vigente_hasta, fuente, nota)
         VALUES ($1, to_jsonb(trim_scale($2::numeric / 100)), $3::date,
                 COALESCE($4::date, (SELECT min(vigente_desde) FROM contabilidad.parametro
                                      WHERE clave = $1 AND vigente_desde > $3::date)),
                 'Nómina > Configuración', NULL)`,
        [clave, porcentaje, desde, actual?.hasta ?? null],
      );
    }
  });
}

// ---------------------------------------------------------------------------
// Tipos de nómina
// ---------------------------------------------------------------------------

export async function guardarTiposNominaAction(datos: {
  normal: { activo: boolean; frecuencia: FrecuenciaNomina };
  pascual: { activo: boolean; mesPago: number; diaLimitePago: number };
}): Promise<ResultadoConfigNomina> {
  const normal = datos?.normal;
  const pascual = datos?.pascual;
  const mes = Math.trunc(Number(pascual?.mesPago));
  const dia = Math.trunc(Number(pascual?.diaLimitePago));
  if (
    !normal ||
    !pascual ||
    !(FRECUENCIAS_NOMINA as readonly string[]).includes(normal.frecuencia) ||
    !(mes >= 1 && mes <= 12) ||
    !(dia >= 1 && dia <= 31)
  ) {
    return { ok: false, error: "datos_invalidos" };
  }

  return ejecutar(async (cliente, usuarioId) => {
    await fijarAccion(cliente, "editar", "Tipos de nómina (Nómina > Configuración)");
    await cliente.query(
      `UPDATE contabilidad.nomina_tipo
          SET activo = $1, frecuencia = $2, actualizado_por = $3, actualizado_en = now()
        WHERE codigo = 'normal'`,
      [Boolean(normal.activo), normal.frecuencia, usuarioId],
    );
    await cliente.query(
      `UPDATE contabilidad.nomina_tipo
          SET activo = $1, mes_pago = $2, dia_limite_pago = $3, actualizado_por = $4, actualizado_en = now()
        WHERE codigo = 'pascual'`,
      [Boolean(pascual.activo), mes, dia, usuarioId],
    );
  });
}

// ---------------------------------------------------------------------------
// Programas de nómina (asignables a empleados)
// ---------------------------------------------------------------------------

/** Crea o edita un programa de nómina validando nombre único sin distinguir mayúsculas. */
export async function guardarProgramaNominaAction(datos: {
  id?: string;
  nombre: string;
  descripcion?: string;
  activo: boolean;
}): Promise<ResultadoConfigNomina> {
  const nombre = String(datos?.nombre ?? "").trim();
  const descripcion = String(datos?.descripcion ?? "").trim() || null;
  if (!nombre || nombre.length > 120) {
    return { ok: false, error: "datos_invalidos" };
  }
  const id = datos?.id ? String(datos.id).trim() : null;

  return ejecutar(async (cliente) => {
    const { rowCount: duplicado } = await cliente.query(
      `SELECT 1
         FROM contabilidad.nomina_programa
        WHERE lower(trim(nombre)) = lower($1)
          AND ($2::uuid IS NULL OR id <> $2::uuid)
        LIMIT 1`,
      [nombre, id],
    );
    if (duplicado) throw new Rechazo("programa_duplicado");

    if (id) {
      await fijarAccion(cliente, "editar", `Programa de nómina: ${nombre}`);
      const { rowCount } = await cliente.query(
        `UPDATE contabilidad.nomina_programa
            SET nombre = $2,
                descripcion = $3,
                activo = $4,
                actualizado_en = now()
          WHERE id = $1::uuid`,
        [id, nombre, descripcion, Boolean(datos.activo)],
      );
      if (!rowCount) throw new Rechazo("no_encontrado");
    } else {
      await fijarAccion(cliente, "crear", `Programa de nómina: ${nombre}`);
      await cliente.query(
        `INSERT INTO contabilidad.nomina_programa (nombre, descripcion, activo, orden)
         VALUES (
           $1,
           $2,
           $3,
           COALESCE((SELECT max(orden) + 1 FROM contabilidad.nomina_programa), 1)
         )`,
        [nombre, descripcion, Boolean(datos.activo)],
      );
    }
  });
}

/** Activa o desactiva un programa existente sin borrar historial de empleados. */
export async function cambiarEstadoProgramaNominaAction(datos: {
  id: string;
  activo: boolean;
}): Promise<ResultadoConfigNomina> {
  const id = String(datos?.id ?? "").trim();
  if (!id) return { ok: false, error: "datos_invalidos" };

  return ejecutar(async (cliente) => {
    await fijarAccion(cliente, "editar", datos.activo ? "Activar programa de nómina" : "Desactivar programa de nómina");
    const { rowCount } = await cliente.query(
      `UPDATE contabilidad.nomina_programa
          SET activo = $2,
              actualizado_en = now()
        WHERE id = $1::uuid`,
      [id, Boolean(datos.activo)],
    );
    if (!rowCount) throw new Rechazo("no_encontrado");
  });
}

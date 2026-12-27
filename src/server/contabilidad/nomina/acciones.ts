"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import type { PoolClient } from "pg";
import { enTransaccion, enTransaccionComo, consultarUna, consultar } from "@/lib/db";
import { obtenerNomina, type NominaDetallada } from "./consultas";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import {
  armarCorreoVolanteNomina,
  origenDelSitio,
  urlConIdioma,
  type IdiomaCorreo,
} from "@/lib/correos-plantillas";
import { TASA_POR_DEFECTO } from "@/lib/contabilidad/nomina-configuracion";
import {
  clasificarDocumentoParaTercero,
  ESTADOS_EMPLEADO_FORM,
  normalizarDocumentoIdentidad,
  parsearFechaDdMmYyyy,
  parsearSalarioPositivo,
  SEXOS_EMPLEADO,
  type EstadoEmpleadoForm,
  type SexoEmpleado,
} from "@/lib/contabilidad/nomina-empleados";
import { esUuid } from "@/lib/contabilidad/formato";
import { usuarioTienePermiso } from "@/lib/rbac";
import { claveDia } from "@/lib/fechas";
import { fijarAccion } from "@/server/contabilidad/bitacora";
import { Rechazo } from "@/server/contabilidad/cajas/registro";
import { contextoDe, debeAprobarOtro } from "@/server/contabilidad/sesion";
import { despacharColaCorreo, encolarCorreo } from "@/server/compartidos/notificaciones";
import {
  construirLineasPorCodigo,
  ErrorCodigosTransaccion,
  previsualizarLineasPorCodigo,
} from "@/server/contabilidad/codigos-transaccion/asiento";
import { descripcionDesembolso, partidasDeNomina } from "@/server/contabilidad/nomina/asiento";
import {
  FaltaDesglose,
  NetoConCentavos,
  registrarSalidaDeCaja,
  revisarSalidaDeCaja,
  type DesglosePedido,
} from "@/server/contabilidad/nomina/desembolso";
import { vistaDeLineasPorCodigo } from "@/server/contabilidad/asientos/vista";
import type { VistaAsiento } from "@/lib/contabilidad/vista-asiento";

export type ErrorEmpleadoNomina =
  | "no_permitido"
  | "nombres_requeridos"
  | "primer_apellido_requerido"
  | "fecha_nacimiento_invalida"
  | "salario_invalido"
  | "programa_requerido"
  | "programa_inactivo"
  | "fecha_ingreso_invalida"
  | "sexo_invalido"
  | "documento_requerido"
  | "documento_duplicado"
  | "estado_invalido"
  | "usuario_no_encontrado"
  | "usuario_ya_vinculado"
  | "no_encontrado"
  | "error";

export type ResultadoEmpleadoNomina =
  | { ok: true; id: string }
  | { ok: false; error: ErrorEmpleadoNomina };

export type GuardarEmpleadoInput = {
  id?: string;
  nombres: string;
  primer_apellido: string;
  segundo_apellido?: string;
  fecha_nacimiento: string; // DD/MM/YYYY
  salario: string | number;
  programa_id: string;
  fecha_ingreso: string; // DD/MM/YYYY
  sexo: SexoEmpleado;
  documento_identidad: string;
  estado: EstadoEmpleadoForm;
  usuario_id?: string | null;
};

class RechazoEmpleado extends Error {
  constructor(readonly clave: ErrorEmpleadoNomina) {
    super(clave);
  }
}

/**
 * Crea o actualiza un empleado (Etapa #2 de Nómina) validando todos los campos
 * obligatorios, sincronizando el registro de `contabilidad.tercero` y evitando
 * duplicados de cédula/pasaporte o de usuario vinculado.
 */
export async function guardarEmpleadoAction(
  input: GuardarEmpleadoInput,
): Promise<ResultadoEmpleadoNomina> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.nomina")) {
    return { ok: false, error: "no_permitido" };
  }

  const id = input?.id ? String(input.id).trim() : null;
  const nombres = String(input?.nombres ?? "").trim();
  const primerApellido = String(input?.primer_apellido ?? "").trim();
  const segundoApellido = String(input?.segundo_apellido ?? "").trim();
  if (!nombres || nombres.length > 120) return { ok: false, error: "nombres_requeridos" };
  if (!primerApellido || primerApellido.length > 80) {
    return { ok: false, error: "primer_apellido_requerido" };
  }
  if (segundoApellido.length > 80) {
    return { ok: false, error: "primer_apellido_requerido" };
  }
  const apellidos = segundoApellido ? `${primerApellido} ${segundoApellido}` : primerApellido;

  const fechaNacimientoIso = parsearFechaDdMmYyyy(String(input?.fecha_nacimiento ?? ""));
  if (!fechaNacimientoIso || fechaNacimientoIso > claveDia()) return { ok: false, error: "fecha_nacimiento_invalida" };

  const salario = parsearSalarioPositivo(input?.salario);
  if (salario === null) return { ok: false, error: "salario_invalido" };

  const programaId = String(input?.programa_id ?? "").trim();
  if (!programaId) return { ok: false, error: "programa_requerido" };

  const fechaIso = parsearFechaDdMmYyyy(String(input?.fecha_ingreso ?? ""));
  if (!fechaIso) return { ok: false, error: "fecha_ingreso_invalida" };

  const sexo = String(input?.sexo ?? "").trim().toUpperCase();
  if (!(SEXOS_EMPLEADO as readonly string[]).includes(sexo)) {
    return { ok: false, error: "sexo_invalido" };
  }

  const documentoRaw = String(input?.documento_identidad ?? "").trim();
  const docTercero = clasificarDocumentoParaTercero(documentoRaw);
  const docNormalizado = normalizarDocumentoIdentidad(documentoRaw);
  if (!docTercero || docNormalizado.length < 3 || documentoRaw.length > 40) {
    return { ok: false, error: "documento_requerido" };
  }

  const estado = String(input?.estado ?? "").trim().toLowerCase();
  if (!(ESTADOS_EMPLEADO_FORM as readonly string[]).includes(estado)) {
    return { ok: false, error: "estado_invalido" };
  }

  const usuarioId = input?.usuario_id ? String(input.usuario_id).trim() : null;
  const nombreCompleto = `${nombres} ${apellidos}`.trim();

  try {
    const ctx = await contextoDe(usuario);
    const empleadoId = await enTransaccionComo(ctx, async (cliente) => {
      // 1) Validar programa
      const { rows: [programa] } = await cliente.query<{
        id: string;
        nombre: string;
        activo: boolean;
      }>(
        `SELECT id, nombre, activo FROM contabilidad.nomina_programa WHERE id = $1::uuid`,
        [programaId],
      );
      if (!programa) throw new RechazoEmpleado("programa_requerido");

      // Al crear exigimos programa activo; al editar permitimos conservar el mismo programa si ya estaba asignado
      let programaActualId: string | null = null;
      if (id) {
        const { rows: [empActual] } = await cliente.query<{
          id: string;
          programa_id: string;
          tercero_id: string;
        }>(
          `SELECT id, programa_id, tercero_id FROM contabilidad.empleado WHERE id = $1::uuid FOR UPDATE`,
          [id],
        );
        if (!empActual) throw new RechazoEmpleado("no_encontrado");
        programaActualId = empActual.programa_id;
      }
      if (!programa.activo && programa.id !== programaActualId) {
        throw new RechazoEmpleado("programa_inactivo");
      }

      // 2) Evitar duplicados de cédula/pasaporte en empleados
      const { rowCount: dupDoc } = await cliente.query(
        `SELECT 1
           FROM contabilidad.empleado
          WHERE upper(regexp_replace(trim(documento_identidad), '[\\s-]+', '', 'g')) = $1
            AND ($2::uuid IS NULL OR id <> $2::uuid)
          LIMIT 1`,
        [docNormalizado, id],
      );
      if (dupDoc) throw new RechazoEmpleado("documento_duplicado");

      // 3) Validar usuario vinculado opcional
      if (usuarioId) {
        const { rowCount: existeUser } = await cliente.query(
          `SELECT 1 FROM public.usuario WHERE id = $1::uuid LIMIT 1`,
          [usuarioId],
        );
        if (!existeUser) throw new RechazoEmpleado("usuario_no_encontrado");

        const { rowCount: dupUser } = await cliente.query(
          `SELECT 1
             FROM contabilidad.empleado
            WHERE usuario_id = $1::uuid
              AND ($2::uuid IS NULL OR id <> $2::uuid)
            LIMIT 1`,
          [usuarioId, id],
        );
        if (dupUser) throw new RechazoEmpleado("usuario_ya_vinculado");
      }

      // 4) Sincronizar / reutilizar tercero contable para compatibilidad con corridas de nómina
      const { rows: [terceroExistente] } = await cliente.query<{ id: string }>(
        `SELECT id
           FROM contabilidad.tercero
          WHERE tipo_id = $1 AND identificacion = $2
          LIMIT 1`,
        [docTercero.tipoId, docTercero.identificacion],
      );

      let terceroId: string;
      if (terceroExistente) {
        terceroId = terceroExistente.id;
        await fijarAccion(cliente, "editar", `Sincronizar tercero de empleado: ${nombreCompleto}`);
        await cliente.query(
          `UPDATE contabilidad.tercero
              SET nombre_razon_social = $2,
                  es_empleado = true,
                  usuario_id = COALESCE($3::uuid, usuario_id),
                  activo = true,
                  actualizado_en = now()
            WHERE id = $1::uuid`,
          [terceroId, nombreCompleto, usuarioId],
        );
      } else {
        await fijarAccion(cliente, "crear", `Tercero para empleado: ${nombreCompleto}`);
        const { rows: [nuevoTercero] } = await cliente.query<{ id: string }>(
          `INSERT INTO contabilidad.tercero
             (tipo_persona, tipo_id, identificacion, nombre_razon_social, es_empleado, usuario_id, activo, creado_por)
           VALUES ('fisica', $1, $2, $3, true, $4::uuid, true, $5::uuid)
           RETURNING id`,
          [docTercero.tipoId, docTercero.identificacion, nombreCompleto, usuarioId, usuario.id],
        );
        terceroId = nuevoTercero.id;
      }

      // 5) Insertar o actualizar empleado
      if (id) {
        await fijarAccion(cliente, "editar", `Actualizar empleado: ${nombreCompleto}`);
        await cliente.query(
          `UPDATE contabilidad.empleado
              SET tercero_id = $2::uuid,
                  usuario_id = $3::uuid,
                  programa_id = $4::uuid,
                  nombres = $5,
                  primer_apellido = $6,
                  segundo_apellido = $7,
                  apellidos = $8,
                  documento_identidad = $9,
                  sexo = $10,
                  fecha_nacimiento = $11::date,
                  departamento = $12,
                  fecha_ingreso = $13::date,
                  salario_base = $14,
                  estado = $15,
                  actualizado_en = now()
            WHERE id = $1::uuid`,
          [
            id,
            terceroId,
            usuarioId,
            programa.id,
            nombres,
            primerApellido,
            segundoApellido,
            apellidos,
            documentoRaw,
            sexo,
            fechaNacimientoIso,
            programa.nombre,
            fechaIso,
            salario,
            estado,
          ],
        );
        return id;
      }

      // Centro de costo predeterminado para mantener compatibilidad con corridas de nómina
      const { rows: [cc] } = await cliente.query<{ id: string }>(
        `SELECT id
           FROM contabilidad.centro_costo
          ORDER BY (codigo = 'CC-ADMIN') DESC, codigo ASC
          LIMIT 1`,
      );
      if (!cc) throw new RechazoEmpleado("error");

      // Código correlativo EMP-001, EMP-002...
      const { rows: [seq] } = await cliente.query<{ siguiente: number }>(
        `SELECT COALESCE(
                  MAX(
                    CASE WHEN codigo_empleado ~ '^EMP-[0-9]+$'
                         THEN substring(codigo_empleado FROM 5)::int
                         ELSE 0 END
                  ),
                  0
                ) + 1 AS siguiente
           FROM contabilidad.empleado`,
      );
      const codigoEmpleado = `EMP-${String(seq.siguiente).padStart(3, "0")}`;

      await fijarAccion(cliente, "crear", `Crear empleado: ${nombreCompleto}`);
      const { rows: [nuevo] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.empleado
           (tercero_id, usuario_id, centro_costo_id, programa_id, codigo_empleado,
            nombres, primer_apellido, segundo_apellido, apellidos, documento_identidad,
            sexo, fecha_nacimiento, cargo, departamento,
            fecha_ingreso, estado, tipo_contrato, salario_base, cotiza_tss, aplica_isr)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5,
                 $6, $7, $8, $9, $10,
                 $11, $12::date, 'Colaborador', $13,
                 $14::date, $15, 'indefinido', $16, true, true)
         RETURNING id`,
        [
          terceroId,
          usuarioId,
          cc.id,
          programa.id,
          codigoEmpleado,
          nombres,
          primerApellido,
          segundoApellido,
          apellidos,
          documentoRaw,
          sexo,
          fechaNacimientoIso,
          programa.nombre,
          fechaIso,
          estado,
          salario,
        ],
      );
      return nuevo.id;
    });

    revalidatePath("/[locale]/contabilidad/nomina", "layout");
    return { ok: true, id: empleadoId };
  } catch (err) {
    if (err instanceof RechazoEmpleado) {
      return { ok: false, error: err.clave };
    }
    const pgErr = err as { code?: string; constraint?: string };
    if (pgErr?.code === "23505" && pgErr?.constraint === "uq_empleado_documento_identidad") {
      return { ok: false, error: "documento_duplicado" };
    }
    console.error("[nomina/guardarEmpleadoAction]", err);
    return { ok: false, error: "error" };
  }
}

export type CrearEmpleadoInput = {
  tercero_id: string;
  usuario_id?: string | null;
  centro_costo_id: string;
  codigo_empleado: string;
  cargo: string;
  departamento: string;
  fecha_ingreso: string;
  tipo_contrato: "indefinido" | "fijo" | "proyecto" | "pasantia";
  salario_base: number;
  banco_nombre?: string;
  banco_cuenta?: string;
  banco_tipo_cuenta?: "ahorros" | "corriente";
  cotiza_tss?: boolean;
  aplica_isr?: boolean;
};

export type CrearNominaInput = {
  anio: number;
  mes: number;
  periodo_tipo: "mensual" | "primera_quincena" | "segunda_quincena" | "regalia_pascual";
  fecha_corte: string;
  fecha_pago: string;
  notas?: string;
};

/**
 * Calcula la retención mensual del ISR para un salario gravable según
 * la escala de la DGII vigente en la fecha indicada (respetando `excedente_desde`).
 */
function calcularIsrMensual(
  salarioGravableMensual: number,
  tramos: Array<{
    desde: number;
    hasta: number | null;
    tasa: number;
    cuota_fija: number;
    excedente_desde?: number | null;
  }>,
): number {
  const salarioAnual = salarioGravableMensual * 12;

  for (const tramo of tramos) {
    const baseExcedente = Number(tramo.excedente_desde ?? tramo.desde);
    const cuotaFija = Number(tramo.cuota_fija ?? 0);
    const tasa = Number(tramo.tasa ?? 0);
    const desde = Number(tramo.desde ?? 0);
    const hasta = tramo.hasta === null || tramo.hasta === undefined ? null : Number(tramo.hasta);

    if (hasta === null) {
      if (salarioAnual > desde) {
        const excedente = Math.max(0, salarioAnual - baseExcedente);
        const impuestoAnual = cuotaFija + excedente * tasa;
        return Math.round((impuestoAnual / 12) * 100) / 100;
      }
    } else if (salarioAnual > desde && salarioAnual <= hasta) {
      const excedente = Math.max(0, salarioAnual - baseExcedente);
      const impuestoAnual = cuotaFija + excedente * tasa;
      return Math.round((impuestoAnual / 12) * 100) / 100;
    }
  }

  return 0;
}

export type ErrorGenerarNomina =
  | "no_permitido"
  | "datos_invalidos"
  | "tipo_inactivo"
  | "sin_empleados_activos"
  | "nomina_duplicada"
  | "no_encontrada"
  | "nomina_no_editable"
  | "error";

export type ResultadoGenerarNomina =
  | { ok: true; nominaId: string; codigo: string }
  | { ok: false; error: ErrorGenerarNomina };

export type ResultadoActualizarNomina =
  | { ok: true; empleadosActualizados: number }
  | { ok: false; error: ErrorGenerarNomina };

class RechazoNomina extends Error {
  constructor(readonly clave: ErrorGenerarNomina) {
    super(clave);
  }
}

/**
 * Recalcula y reemplaza todas las líneas de una corrida de nómina en `borrador`
 * tomando el estado actual de los empleados activos y la configuración vigente
 * de tasas (SFS, AFP, RL, INFOTEP) y escala de ISR (Etapa #1).
 */
async function recalcularLineasNomina(
  cliente: PoolClient,
  nominaId: string,
  anio: number,
  mes: number,
  periodoTipo: "mensual" | "primera_quincena" | "segunda_quincena" | "regalia_pascual" | "liquidacion",
  fechaCorte: string,
): Promise<number> {
  // Tomar la vigencia más reciente de cada parámetro para la fecha de corte
  const { rows: rowsParametros } = await cliente.query<{ clave: string; valor: unknown }>(
    `SELECT DISTINCT ON (clave) clave, valor
       FROM contabilidad.parametro
      WHERE vigente_desde <= $1::date
        AND (vigente_hasta IS NULL OR vigente_hasta > $1::date)
      ORDER BY clave, vigente_desde DESC`,
    [fechaCorte],
  );

  const params: Record<string, unknown> = {};
  for (const p of rowsParametros) {
    params[p.clave] = p.valor;
  }

  const numParam = (clave: string, def: number) => {
    const v = params[clave];
    const n = Number(v);
    return Number.isFinite(n) && v !== null && v !== undefined ? n : def;
  };

  const tasaAfpEmpleado = numParam("tss.afp.empleado.tasa", TASA_POR_DEFECTO["tss.afp.empleado.tasa"]);
  const tasaSfsEmpleado = numParam("tss.sfs.empleado.tasa", TASA_POR_DEFECTO["tss.sfs.empleado.tasa"]);
  const topeAfpMensual = numParam("tss.afp.tope_mensual", 464460.0);
  const topeSfsMensual = numParam("tss.sfs.tope_mensual", 232230.0);
  const topeSrlMensual = numParam("tss.srl.tope_mensual", 92892.0);

  const tasaAfpPatronal = numParam("tss.afp.empleador.tasa", TASA_POR_DEFECTO["tss.afp.empleador.tasa"]);
  const tasaSfsPatronal = numParam("tss.sfs.empleador.tasa", TASA_POR_DEFECTO["tss.sfs.empleador.tasa"]);
  const tasaSrlPatronal = numParam("tss.srl.empleador.tasa", TASA_POR_DEFECTO["tss.srl.empleador.tasa"]);
  const tasaInfotepPatronal = numParam(
    "tss.infotep.empleador.tasa",
    TASA_POR_DEFECTO["tss.infotep.empleador.tasa"],
  );

  const escalaRaw = params["isr.escala"] as
    | {
        tramos?: Array<{
          desde: number;
          hasta: number | null;
          tasa: number;
          cuota_fija: number;
          excedente_desde?: number | null;
        }>;
      }
    | undefined;

  const escalaIsr = escalaRaw?.tramos ?? [
    { desde: 0, hasta: 416220.01, tasa: 0, cuota_fija: 0, excedente_desde: 0 },
    { desde: 416220.01, hasta: 624329.01, tasa: 0.15, cuota_fija: 0, excedente_desde: 416220.01 },
    { desde: 624329.01, hasta: 867123.0, tasa: 0.2, cuota_fija: 31216.0, excedente_desde: 624329.01 },
    { desde: 867123.01, hasta: null, tasa: 0.25, cuota_fija: 79776.0, excedente_desde: 867123.01 },
  ];

  // Empleados activos actuales (si un empleado pasó a inactivo, sale de la corrida al actualizar)
  const { rows: empleados } = await cliente.query<{
    id: string;
    salario_base: string;
    centro_costo_id: string;
    cotiza_tss: boolean;
    aplica_isr: boolean;
    anio_ingreso: number;
    mes_ingreso: number;
  }>(
    `SELECT id,
            salario_base::text AS salario_base,
            centro_costo_id,
            cotiza_tss,
            aplica_isr,
            EXTRACT(YEAR FROM fecha_ingreso)::int AS anio_ingreso,
            EXTRACT(MONTH FROM fecha_ingreso)::int AS mes_ingreso
       FROM contabilidad.empleado
      WHERE estado = 'activo'
      ORDER BY codigo_empleado ASC`,
  );

  if (empleados.length === 0) {
    throw new RechazoNomina("sin_empleados_activos");
  }

  const esPascual = periodoTipo === "regalia_pascual";
  const esQuincenal = periodoTipo === "primera_quincena" || periodoTipo === "segunda_quincena";
  const factorPeriodo = esQuincenal ? 0.5 : 1.0;
  const diasPeriodo = esQuincenal ? 15 : 30;

  // Detectar formularios de vacaciones y tardanzas/permisos pendientes de aplicar
  // (o ya vinculados a esta corrida en recálculo)
  type AcumuladoVacacion = {
    bruto: number;
    dias: number;
    afpEmp: number;
    sfsEmp: number;
    tssPat: number;
    ids: string[];
  };
  type AcumuladoTardanza = {
    horas: number;
    descuento: number;
    ids: string[];
  };
  const vacacionesPorEmpleado = new Map<string, AcumuladoVacacion>();
  const tardanzasPorEmpleado = new Map<string, AcumuladoTardanza>();
  const vacacionesAplicadasIds: string[] = [];
  const tardanzasAplicadasIds: string[] = [];

  if (!esPascual) {
    const { rows: rowsVac } = await cliente.query<{
      id: string;
      empleado_id: string;
      dias_habiles: number;
      monto_bruto: string;
      deduccion_afp: string;
      deduccion_sfs: string;
      total_tss_patronal: string;
    }>(
      `SELECT id,
              empleado_id,
              dias_habiles::int AS dias_habiles,
              monto_bruto::text AS monto_bruto,
              deduccion_afp::text AS deduccion_afp,
              deduccion_sfs::text AS deduccion_sfs,
              total_tss_patronal::text AS total_tss_patronal
         FROM contabilidad.nomina_vacacion
        WHERE periodo_anio = $1
          AND periodo_mes = $2
          AND (estado = 'pendiente_aplicar' OR (estado = 'aplicado' AND nomina_id = $3::uuid))
        FOR UPDATE`,
      [anio, mes, nominaId],
    );

    for (const v of rowsVac) {
      const prev = vacacionesPorEmpleado.get(v.empleado_id) ?? {
        bruto: 0,
        dias: 0,
        afpEmp: 0,
        sfsEmp: 0,
        tssPat: 0,
        ids: [],
      };
      prev.bruto = Math.round((prev.bruto + Number(v.monto_bruto)) * 100) / 100;
      prev.dias += v.dias_habiles;
      prev.afpEmp = Math.round((prev.afpEmp + Number(v.deduccion_afp)) * 100) / 100;
      prev.sfsEmp = Math.round((prev.sfsEmp + Number(v.deduccion_sfs)) * 100) / 100;
      prev.tssPat = Math.round((prev.tssPat + Number(v.total_tss_patronal)) * 100) / 100;
      prev.ids.push(v.id);
      vacacionesPorEmpleado.set(v.empleado_id, prev);
    }

    const quincenaObjetivo =
      periodoTipo === "primera_quincena" ? 1 : periodoTipo === "segunda_quincena" ? 2 : null;

    const { rows: rowsTard } = await cliente.query<{
      id: string;
      empleado_id: string;
      horas_descontar: string;
      monto_descuento: string;
    }>(
      `SELECT id,
              empleado_id,
              horas_descontar::text AS horas_descontar,
              monto_descuento::text AS monto_descuento
         FROM contabilidad.nomina_tardanza_permiso
        WHERE periodo_anio = $1
          AND periodo_mes = $2
          AND ($4::smallint IS NULL OR periodo_quincena IS NULL OR periodo_quincena = $4::smallint)
          AND (estado = 'pendiente_aplicar' OR (estado = 'aplicado' AND nomina_id = $3::uuid))
        FOR UPDATE`,
      [anio, mes, nominaId, quincenaObjetivo],
    );

    for (const td of rowsTard) {
      const prev = tardanzasPorEmpleado.get(td.empleado_id) ?? {
        horas: 0,
        descuento: 0,
        ids: [],
      };
      prev.horas = Math.round((prev.horas + Number(td.horas_descontar)) * 100) / 100;
      prev.descuento = Math.round((prev.descuento + Number(td.monto_descuento)) * 100) / 100;
      prev.ids.push(td.id);
      tardanzasPorEmpleado.set(td.empleado_id, prev);
    }
  }

  // Limpiar líneas anteriores antes de insertar el recálculo fresco
  await cliente.query(`DELETE FROM contabilidad.nomina_linea WHERE nomina_id = $1::uuid`, [nominaId]);

  let totDevengado = 0;
  let totAfpEmp = 0;
  let totSfsEmp = 0;
  let totIsrEmp = 0;
  let totNeto = 0;
  let totAfpPat = 0;
  let totSfsPat = 0;
  let totSrlPat = 0;
  let totInfotepPat = 0;

  for (const emp of empleados) {
    const salarioBaseMes = Number(emp.salario_base);

    let salarioPeriodo = Math.round(salarioBaseMes * factorPeriodo * 100) / 100;
    if (esPascual) {
      // Regalía Pascual (Ley 16-92 Art. 219): duodécima parte proporcional a los meses trabajados en el año
      const mesesTrabajados =
        emp.anio_ingreso < anio
          ? 12
          : emp.anio_ingreso > anio
          ? 0
          : Math.max(1, Math.min(12, 12 - emp.mes_ingreso + 1));
      salarioPeriodo = Math.round(((salarioBaseMes * mesesTrabajados) / 12) * 100) / 100;
    }

    const vac = !esPascual ? vacacionesPorEmpleado.get(emp.id) : undefined;
    const vacBruto = vac ? vac.bruto : 0;
    const vacDias = vac ? vac.dias : 0;
    const vacAfpYaCobrado = vac ? vac.afpEmp : 0;
    const vacSfsYaCobrado = vac ? vac.sfsEmp : 0;
    const vacTssPatronal = vac ? vac.tssPat : 0;
    if (vac) {
      vacacionesAplicadasIds.push(...vac.ids);
    }

    const tard = !esPascual ? tardanzasPorEmpleado.get(emp.id) : undefined;
    const tardHoras = tard ? tard.horas : 0;
    const tardDescuento = tard ? tard.descuento : 0;
    if (tard) {
      tardanzasAplicadasIds.push(...tard.ids);
    }

    // Salario Efectivo (base cotizable TSS, ISR y SUIR) = Salario Base del período - Tardanzas/Permisos.
    // Salario Restante en esta nómina = Salario Efectivo - Bruto pagado anticipadamente en Vacaciones.
    const salarioEfectivo = Math.max(0, Math.round((salarioPeriodo - tardDescuento) * 100) / 100);
    const salarioRestante = Math.max(0, Math.round((salarioEfectivo - vacBruto) * 100) / 100);

    let afpEmpTotal = 0;
    let sfsEmpTotal = 0;
    let afpEmp = 0;
    let sfsEmp = 0;
    let afpDescontadoVac = 0;
    let sfsDescontadoVac = 0;
    let afpPat = 0;
    let sfsPat = 0;
    let srlPat = 0;
    let infotepPat = 0;
    let isrEmp = 0;

    // La regalía pascual está exenta de retenciones TSS, aportes patronales TSS/INFOTEP e ISR ordinario.
    // TSS e ISR se calculan sobre el Salario Efectivo (descontando tardanzas/permisos y manteniendo
    // vacaciones dentro de la base cotizable); luego se descuenta la TSS ya retenida en vacaciones.
    if (!esPascual && emp.cotiza_tss) {
      const cotizableAfp = Math.min(salarioEfectivo, topeAfpMensual * factorPeriodo);
      const cotizableSfs = Math.min(salarioEfectivo, topeSfsMensual * factorPeriodo);
      const cotizableSrl = Math.min(salarioEfectivo, topeSrlMensual * factorPeriodo);

      afpEmpTotal = Math.round(cotizableAfp * tasaAfpEmpleado * 100) / 100;
      sfsEmpTotal = Math.round(cotizableSfs * tasaSfsEmpleado * 100) / 100;

      afpEmp = Math.max(0, Math.round((afpEmpTotal - vacAfpYaCobrado) * 100) / 100);
      sfsEmp = Math.max(0, Math.round((sfsEmpTotal - vacSfsYaCobrado) * 100) / 100);
      afpDescontadoVac = Math.round((afpEmpTotal - afpEmp) * 100) / 100;
      sfsDescontadoVac = Math.round((sfsEmpTotal - sfsEmp) * 100) / 100;

      afpPat = Math.round(cotizableAfp * tasaAfpPatronal * 100) / 100;
      sfsPat = Math.round(cotizableSfs * tasaSfsPatronal * 100) / 100;
      srlPat = Math.round(cotizableSrl * tasaSrlPatronal * 100) / 100;
      infotepPat = Math.round(salarioEfectivo * tasaInfotepPatronal * 100) / 100;
    }

    if (!esPascual && emp.aplica_isr) {
      const salarioEfectivoMensual = salarioEfectivo / factorPeriodo;
      const gravableMensual = Math.max(
        0,
        salarioEfectivoMensual - afpEmpTotal / factorPeriodo - sfsEmpTotal / factorPeriodo,
      );
      const isrMensualTotal = calcularIsrMensual(gravableMensual, escalaIsr);
      isrEmp = Math.round(isrMensualTotal * factorPeriodo * 100) / 100;
    }

    const totalDeducciones = Math.round((afpEmp + sfsEmp + isrEmp) * 100) / 100;
    const netoPagar = Math.round((salarioRestante - totalDeducciones) * 100) / 100;

    await cliente.query(
      `INSERT INTO contabilidad.nomina_linea
         (nomina_id, empleado_id, centro_costo_id, salario_base, dias_trabajados,
          total_devengado, deduccion_afp, deduccion_sfs, deduccion_isr,
          total_deducciones, neto_a_pagar, aporte_afp_patronal, aporte_sfs_patronal,
          aporte_srl_patronal, aporte_infotep_patronal,
          vacaciones_bruto, vacaciones_dias, vacaciones_afp_descontado,
          vacaciones_sfs_descontado, vacaciones_tss_patronal,
          tardanzas_horas, tardanzas_descuento)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)`,
      [
        nominaId,
        emp.id,
        emp.centro_costo_id,
        esPascual ? salarioPeriodo : salarioBaseMes,
        diasPeriodo,
        salarioRestante,
        afpEmp,
        sfsEmp,
        isrEmp,
        totalDeducciones,
        netoPagar,
        afpPat,
        sfsPat,
        srlPat,
        infotepPat,
        vacBruto,
        vacDias,
        afpDescontadoVac,
        sfsDescontadoVac,
        vacTssPatronal,
        tardHoras,
        tardDescuento,
      ],
    );

    totDevengado += salarioRestante;
    totAfpEmp += afpEmp;
    totSfsEmp += sfsEmp;
    totIsrEmp += isrEmp;
    totNeto += netoPagar;
    totAfpPat += afpPat;
    totSfsPat += sfsPat;
    totSrlPat += srlPat;
    totInfotepPat += infotepPat;
  }

  // Marcar como 'aplicado' los formularios de vacaciones y tardanzas/permisos vinculados
  if (vacacionesAplicadasIds.length > 0) {
    await cliente.query(
      `UPDATE contabilidad.nomina_vacacion
          SET estado = 'aplicado',
              nomina_id = $1::uuid,
              aplicado_en = COALESCE(aplicado_en, now())
        WHERE id = ANY($2::uuid[])`,
      [nominaId, vacacionesAplicadasIds],
    );
  }
  if (tardanzasAplicadasIds.length > 0) {
    await cliente.query(
      `UPDATE contabilidad.nomina_tardanza_permiso
          SET estado = 'aplicado',
              nomina_id = $1::uuid,
              aplicado_en = COALESCE(aplicado_en, now())
        WHERE id = ANY($2::uuid[])`,
      [nominaId, tardanzasAplicadasIds],
    );
  }

  const totCostoPatronal = Math.round((totAfpPat + totSfsPat + totSrlPat + totInfotepPat) * 100) / 100;

  await cliente.query(
    `UPDATE contabilidad.nomina
        SET total_devengado         = $2,
            total_afp_empleado      = $3,
            total_sfs_empleado      = $4,
            total_isr_empleado      = $5,
            total_otras_deducciones = 0,
            total_neto              = $6,
            total_costo_patronal    = $7,
            actualizado_en          = now()
      WHERE id = $1::uuid`,
    [
      nominaId,
      Math.round(totDevengado * 100) / 100,
      Math.round(totAfpEmp * 100) / 100,
      Math.round(totSfsEmp * 100) / 100,
      Math.round(totIsrEmp * 100) / 100,
      Math.round(totNeto * 100) / 100,
      totCostoPatronal,
    ],
  );

  return empleados.length;
}

/**
 * Genera una corrida de nómina a partir de Mes, Año y Tipo de nómina (`normal` | `pascual`)
 * configurado en la Etapa #1, persistiendo cabecera y líneas en base de datos.
 */
export async function generarNominaAction(datos: {
  anio: number;
  mes: number;
  tipo: "normal" | "pascual";
}): Promise<ResultadoGenerarNomina> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.nomina")) {
    return { ok: false, error: "no_permitido" };
  }

  const anio = Math.trunc(Number(datos?.anio));
  const mes = Math.trunc(Number(datos?.mes));
  const tipo = datos?.tipo;
  if (
    !Number.isFinite(anio) ||
    anio < 2020 ||
    anio > 2100 ||
    !Number.isFinite(mes) ||
    mes < 1 ||
    mes > 12 ||
    (tipo !== "normal" && tipo !== "pascual")
  ) {
    return { ok: false, error: "datos_invalidos" };
  }

  try {
    const ctx = await contextoDe(usuario);
    const resultado = await enTransaccionComo(ctx, async (cliente) => {
      const { rows: [tipoCfg] } = await cliente.query<{
        activo: boolean;
        dia_limite_pago: number | null;
      }>(
        `SELECT activo, dia_limite_pago::int AS dia_limite_pago
           FROM contabilidad.nomina_tipo
          WHERE codigo = $1`,
        [tipo],
      );
      if (!tipoCfg || !tipoCfg.activo) {
        throw new RechazoNomina("tipo_inactivo");
      }

      const periodoTipo = tipo === "pascual" ? "regalia_pascual" : "mensual";
      const sufijo = tipo === "pascual" ? "REG" : "M";
      const codigo = `NOM-${anio}-${String(mes).padStart(2, "0")}-${sufijo}`;

      const { rowCount: existe } = await cliente.query(
        `SELECT 1
           FROM contabilidad.nomina
          WHERE codigo = $1
            AND estado <> 'anulada'
          LIMIT 1`,
        [codigo],
      );
      if (existe) throw new RechazoNomina("nomina_duplicada");

      // Último día calendario del mes elegido
      const ultimoDiaMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
      const diaCorte =
        tipo === "pascual" && tipoCfg.dia_limite_pago
          ? Math.min(ultimoDiaMes, Math.max(1, tipoCfg.dia_limite_pago))
          : ultimoDiaMes;
      const fechaCorte = `${anio}-${String(mes).padStart(2, "0")}-${String(diaCorte).padStart(2, "0")}`;

      await fijarAccion(cliente, "crear", `Generar nómina ${codigo} (${tipo})`);
      const { rows: [nomina] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.nomina
           (codigo, anio, mes, periodo_tipo, fecha_corte, fecha_pago, estado, creado_por)
         VALUES ($1, $2, $3, $4, $5::date, $5::date, 'borrador', $6::uuid)
         RETURNING id`,
        [codigo, anio, mes, periodoTipo, fechaCorte, usuario.id],
      );

      await recalcularLineasNomina(cliente, nomina.id, anio, mes, periodoTipo, fechaCorte);
      return { nominaId: nomina.id, codigo };
    });

    revalidatePath("/[locale]/contabilidad/nomina", "layout");
    return { ok: true, ...resultado };
  } catch (err) {
    if (err instanceof RechazoNomina) {
      return { ok: false, error: err.clave };
    }
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return { ok: false, error: "nomina_duplicada" };
    }
    console.error("[nomina/generarNominaAction]", err);
    return { ok: false, error: "error" };
  }
}

/**
 * Recalcula dinámicamente una nómina generada (en borrador) tomando los cambios
 * más recientes en el perfil de los empleados (salario, estado) y en la
 * configuración vigente de deducciones/escalas (ISR, SFS, AFP, RL, INFOTEP).
 */
export async function actualizarNominaAction(datos: {
  nominaId: string;
}): Promise<ResultadoActualizarNomina> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.nomina")) {
    return { ok: false, error: "no_permitido" };
  }

  const nominaId = String(datos?.nominaId ?? "").trim();
  if (!nominaId) return { ok: false, error: "datos_invalidos" };

  try {
    const ctx = await contextoDe(usuario);
    const empleadosActualizados = await enTransaccionComo(ctx, async (cliente) => {
      const { rows: [nom] } = await cliente.query<{
        id: string;
        codigo: string;
        anio: number;
        mes: number;
        periodo_tipo: "mensual" | "primera_quincena" | "segunda_quincena" | "regalia_pascual" | "liquidacion";
        fecha_corte: string;
        estado: "borrador" | "aprobada" | "pagada" | "anulada";
      }>(
        `SELECT id, codigo, anio, mes, periodo_tipo,
                to_char(fecha_corte, 'YYYY-MM-DD') AS fecha_corte,
                estado
           FROM contabilidad.nomina
          WHERE id = $1::uuid
          FOR UPDATE`,
        [nominaId],
      );

      if (!nom) throw new RechazoNomina("no_encontrada");
      if (nom.estado !== "borrador") throw new RechazoNomina("nomina_no_editable");

      await fijarAccion(cliente, "editar", `Recalcular nómina ${nom.codigo}`);
      return recalcularLineasNomina(cliente, nom.id, nom.anio, nom.mes, nom.periodo_tipo, nom.fecha_corte);
    });

    revalidatePath("/[locale]/contabilidad/nomina", "layout");
    return { ok: true, empleadosActualizados };
  } catch (err) {
    if (err instanceof RechazoNomina) {
      return { ok: false, error: err.clave };
    }
    console.error("[nomina/actualizarNominaAction]", err);
    return { ok: false, error: "error" };
  }
}

/** Carga el detalle actualizado de una nómina para refrescar la tabla en pantalla. */
export async function obtenerNominaDetalladaAction(
  nominaId: string,
): Promise<NominaDetallada | null> {
  await requerirPermiso("contabilidad.nomina");
  return obtenerNomina(nominaId);
}

/**
 * Registra un nuevo empleado en el catálogo institucional.
 * Requiere el permiso `contabilidad.nomina`.
 */
export async function crearEmpleado(input: CrearEmpleadoInput): Promise<{ id: string }> {
  const usuario = await requerirPermiso("contabilidad.nomina");
  const ctx = await contextoDe(usuario);

  if (input.salario_base <= 0) {
    throw new Error("El salario base debe ser mayor a cero.");
  }

  const res = await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "crear", "Crear empleado");

    const { rows } = await cliente.query<{ id: string }>(
      `INSERT INTO contabilidad.empleado
         (tercero_id, usuario_id, centro_costo_id, codigo_empleado, cargo,
          departamento, fecha_ingreso, tipo_contrato, salario_base,
          banco_nombre, banco_cuenta, banco_tipo_cuenta, cotiza_tss, aplica_isr)
       VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id`,
      [
        input.tercero_id,
        input.usuario_id || null,
        input.centro_costo_id,
        input.codigo_empleado.trim(),
        input.cargo.trim(),
        input.departamento.trim(),
        input.fecha_ingreso,
        input.tipo_contrato,
        input.salario_base,
        input.banco_nombre?.trim() || null,
        input.banco_cuenta?.trim() || null,
        input.banco_tipo_cuenta || null,
        input.cotiza_tss ?? true,
        input.aplica_isr ?? true,
      ],
    );

    return rows[0];
  });

  revalidatePath("/[locale]/contabilidad/nomina", "layout");
  revalidatePath("/[locale]/contabilidad/asientos", "layout");
  revalidatePath("/[locale]/contabilidad/libros", "layout");
  return res;
}

/**
 * Actualiza el expediente y condiciones de un empleado.
 */
export async function actualizarEmpleado(
  id: string,
  cambios: Partial<CrearEmpleadoInput> & {
    estado?: "activo" | "licencia" | "suspendido" | "desvinculado";
    fecha_salida?: string | null;
  },
): Promise<void> {
  const usuario = await requerirPermiso("contabilidad.nomina");
  const ctx = await contextoDe(usuario);

  await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "editar", "Actualizar empleado");

    const campos: string[] = [];
    const valores: unknown[] = [id];

    if (cambios.cargo) {
      valores.push(cambios.cargo.trim());
      campos.push(`cargo = $${valores.length}`);
    }
    if (cambios.departamento) {
      valores.push(cambios.departamento.trim());
      campos.push(`departamento = $${valores.length}`);
    }
    if (cambios.centro_costo_id) {
      valores.push(cambios.centro_costo_id);
      campos.push(`centro_costo_id = $${valores.length}`);
    }
    if (cambios.salario_base !== undefined) {
      if (cambios.salario_base <= 0) throw new Error("El salario debe ser mayor a cero.");
      valores.push(cambios.salario_base);
      campos.push(`salario_base = $${valores.length}`);
    }
    if (cambios.estado) {
      valores.push(cambios.estado);
      campos.push(`estado = $${valores.length}`);
    }
    if (cambios.fecha_salida !== undefined) {
      valores.push(cambios.fecha_salida ? cambios.fecha_salida : null);
      campos.push(`fecha_salida = $${valores.length}::date`);
    }
    if (cambios.banco_nombre !== undefined) {
      valores.push(cambios.banco_nombre ? cambios.banco_nombre.trim() : null);
      campos.push(`banco_nombre = $${valores.length}`);
    }
    if (cambios.banco_cuenta !== undefined) {
      valores.push(cambios.banco_cuenta ? cambios.banco_cuenta.trim() : null);
      campos.push(`banco_cuenta = $${valores.length}`);
    }
    if (cambios.banco_tipo_cuenta !== undefined) {
      valores.push(cambios.banco_tipo_cuenta || null);
      campos.push(`banco_tipo_cuenta = $${valores.length}`);
    }
    if (cambios.cotiza_tss !== undefined) {
      valores.push(cambios.cotiza_tss);
      campos.push(`cotiza_tss = $${valores.length}`);
    }
    if (cambios.aplica_isr !== undefined) {
      valores.push(cambios.aplica_isr);
      campos.push(`aplica_isr = $${valores.length}`);
    }

    if (campos.length > 0) {
      campos.push(`actualizado_en = now()`);
      await cliente.query(
        `UPDATE contabilidad.empleado
            SET ${campos.join(", ")}
          WHERE id = $1`,
        valores,
      );
    }
  });

  revalidatePath("/contabilidad/nomina");
}

/**
 * Genera una nueva corrida de nómina con cálculo automático de aportes
 * y retenciones para todos los empleados activos según los parámetros
 * vigentes en la fecha de corte.
 */
export async function crearNomina(input: CrearNominaInput): Promise<{ id: string; codigo: string }> {
  const usuario = await requerirPermiso("contabilidad.nomina");
  const ctx = await contextoDe(usuario);

  const res = await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "crear", "Crear nómina");

    const sufijoPeriodo =
      input.periodo_tipo === "mensual"
        ? "M"
        : input.periodo_tipo === "primera_quincena"
        ? "Q1"
        : input.periodo_tipo === "segunda_quincena"
        ? "Q2"
        : "REG";

    const codigo = `NOM-${input.anio}-${String(input.mes).padStart(2, "0")}-${sufijoPeriodo}`;

    // Obtener parámetros vigentes
    const { rows: rowsParametros } = await cliente.query<{ clave: string; valor: any }>(
      `SELECT clave, valor
         FROM contabilidad.parametro
        WHERE vigente_desde <= $1::date
          AND (vigente_hasta IS NULL OR vigente_hasta > $1::date)`,
      [input.fecha_corte],
    );

    const params: Record<string, any> = {};
    for (const p of rowsParametros) {
      params[p.clave] = p.valor;
    }

    const tasaAfpEmpleado = Number(params["tss.afp.empleado.tasa"] ?? TASA_POR_DEFECTO["tss.afp.empleado.tasa"]);
    const tasaSfsEmpleado = Number(params["tss.sfs.empleado.tasa"] ?? TASA_POR_DEFECTO["tss.sfs.empleado.tasa"]);
    const topeAfpMensual = Number(params["tss.afp.tope_mensual"] ?? 464460.0);
    const topeSfsMensual = Number(params["tss.sfs.tope_mensual"] ?? 232230.0);
    const topeSrlMensual = Number(params["tss.srl.tope_mensual"] ?? 92892.0);

    const tasaAfpPatronal = Number(params["tss.afp.empleador.tasa"] ?? TASA_POR_DEFECTO["tss.afp.empleador.tasa"]);
    const tasaSfsPatronal = Number(params["tss.sfs.empleador.tasa"] ?? TASA_POR_DEFECTO["tss.sfs.empleador.tasa"]);
    const tasaSrlPatronal = Number(params["tss.srl.empleador.tasa"] ?? TASA_POR_DEFECTO["tss.srl.empleador.tasa"]);
    const tasaInfotepPatronal = Number(params["tss.infotep.empleador.tasa"] ?? TASA_POR_DEFECTO["tss.infotep.empleador.tasa"]);

    const escalaIsr = params["isr.escala"]?.tramos ?? [
      { desde: 0, hasta: 416220, tasa: 0, cuota_fija: 0 },
      { desde: 416220, hasta: 624329, tasa: 0.15, cuota_fija: 0 },
      { desde: 624329, hasta: 867123, tasa: 0.2, cuota_fija: 31216.35 },
      { desde: 867123, hasta: null, tasa: 0.25, cuota_fija: 79776.15 },
    ];

    // Obtener empleados activos
    const { rows: empleados } = await cliente.query<{
      id: string;
      salario_base: string;
      centro_costo_id: string;
      cotiza_tss: boolean;
      aplica_isr: boolean;
    }>(
      `SELECT id, salario_base::text AS salario_base, centro_costo_id, cotiza_tss, aplica_isr
         FROM contabilidad.empleado
        WHERE estado = 'activo'
        ORDER BY codigo_empleado ASC`,
    );

    if (empleados.length === 0) {
      throw new Error("No hay empleados activos registrados para procesar la nómina.");
    }

    const esQuincenal = input.periodo_tipo.includes("quincena");
    const factorPeriodo = esQuincenal ? 0.5 : 1.0;
    const diasPeriodo = esQuincenal ? 15 : 30;

    // Insertar cabecera en borrador
    const { rows: rowsNomina } = await cliente.query<{ id: string }>(
      `INSERT INTO contabilidad.nomina
         (codigo, anio, mes, periodo_tipo, fecha_corte, fecha_pago, estado, notas, creado_por)
       VALUES ($1, $2, $3, $4, $5::date, $6::date, 'borrador', $7, $8)
       RETURNING id`,
      [
        codigo,
        input.anio,
        input.mes,
        input.periodo_tipo,
        input.fecha_corte,
        input.fecha_pago,
        input.notas?.trim() || null,
        usuario.id,
      ],
    );
    const nominaId = rowsNomina[0].id;

    let totDevengado = 0;
    let totAfpEmp = 0;
    let totSfsEmp = 0;
    let totIsrEmp = 0;
    let totOtrasDed = 0;
    let totNeto = 0;
    let totAfpPat = 0;
    let totSfsPat = 0;
    let totSrlPat = 0;
    let totInfotepPat = 0;

    for (const emp of empleados) {
      const salarioBaseMes = Number(emp.salario_base);
      const salarioPeriodo = Math.round(salarioBaseMes * factorPeriodo * 100) / 100;

      let afpEmp = 0;
      let sfsEmp = 0;
      let afpPat = 0;
      let sfsPat = 0;
      let srlPat = 0;
      let infotepPat = 0;
      let isrEmp = 0;

      if (emp.cotiza_tss) {
        const cotizableAfp = Math.min(salarioPeriodo, topeAfpMensual * factorPeriodo);
        const cotizableSfs = Math.min(salarioPeriodo, topeSfsMensual * factorPeriodo);
        const cotizableSrl = Math.min(salarioPeriodo, topeSrlMensual * factorPeriodo);

        afpEmp = Math.round(cotizableAfp * tasaAfpEmpleado * 100) / 100;
        sfsEmp = Math.round(cotizableSfs * tasaSfsEmpleado * 100) / 100;

        afpPat = Math.round(cotizableAfp * tasaAfpPatronal * 100) / 100;
        sfsPat = Math.round(cotizableSfs * tasaSfsPatronal * 100) / 100;
        srlPat = Math.round(cotizableSrl * tasaSrlPatronal * 100) / 100;
        infotepPat = Math.round(salarioPeriodo * tasaInfotepPatronal * 100) / 100;
      }

      if (emp.aplica_isr) {
        // En República Dominicana, las cotizaciones a la TSS (AFP y SFS) son deducibles de la base del ISR
        const gravableMensual = salarioBaseMes - (afpEmp / factorPeriodo) - (sfsEmp / factorPeriodo);
        const isrMensualTotal = calcularIsrMensual(gravableMensual, escalaIsr);
        isrEmp = Math.round(isrMensualTotal * factorPeriodo * 100) / 100;
      }

      const totalDeducciones = afpEmp + sfsEmp + isrEmp;
      const netoPagar = salarioPeriodo - totalDeducciones;

      await cliente.query(
        `INSERT INTO contabilidad.nomina_linea
           (nomina_id, empleado_id, centro_costo_id, salario_base, dias_trabajados,
            total_devengado, deduccion_afp, deduccion_sfs, deduccion_isr,
            total_deducciones, neto_a_pagar, aporte_afp_patronal, aporte_sfs_patronal,
            aporte_srl_patronal, aporte_infotep_patronal)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [
          nominaId,
          emp.id,
          emp.centro_costo_id,
          salarioBaseMes,
          diasPeriodo,
          salarioPeriodo,
          afpEmp,
          sfsEmp,
          isrEmp,
          totalDeducciones,
          netoPagar,
          afpPat,
          sfsPat,
          srlPat,
          infotepPat,
        ],
      );

      totDevengado += salarioPeriodo;
      totAfpEmp += afpEmp;
      totSfsEmp += sfsEmp;
      totIsrEmp += isrEmp;
      totNeto += netoPagar;
      totAfpPat += afpPat;
      totSfsPat += sfsPat;
      totSrlPat += srlPat;
      totInfotepPat += infotepPat;
    }

    const totCostoPatronal = totAfpPat + totSfsPat + totSrlPat + totInfotepPat;

    await cliente.query(
      `UPDATE contabilidad.nomina
          SET total_devengado         = $2,
              total_afp_empleado      = $3,
              total_sfs_empleado      = $4,
              total_isr_empleado      = $5,
              total_otras_deducciones = $6,
              total_neto              = $7,
              total_afp_empleador     = $8,
              total_sfs_empleador     = $9,
              total_srl_empleador     = $10,
              total_infotep_empleador = $11,
              total_costo_patronal    = $12
        WHERE id = $1`,
      [
        nominaId,
        totDevengado,
        totAfpEmp,
        totSfsEmp,
        totIsrEmp,
        totOtrasDed,
        totNeto,
        totAfpPat,
        totSfsPat,
        totSrlPat,
        totInfotepPat,
        totCostoPatronal,
      ],
    );

    return { id: nominaId, codigo };
  });

  revalidatePath("/[locale]/contabilidad/nomina", "layout");
  revalidatePath("/[locale]/contabilidad/asientos", "layout");
  revalidatePath("/[locale]/contabilidad/libros", "layout");
  return res;
}

/**
 * Aprueba una corrida de nómina. El asiento contable nace al pagarla (ver
 * `pagarNomina`): el catálogo vigente no tiene pasivo de sueldos.
 */
export async function aprobarNomina(nominaId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  // Se devuelve el motivo: en producción Next oculta el mensaje de lo que una acción lanza.
  try {
    await aprobar(nominaId);
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: error instanceof Error ? error.message : "" };
  }
}

async function aprobar(nominaId: string): Promise<void> {
  const usuario = await requerirPermiso("contabilidad.aprobar");
  const ctx = await contextoDe(usuario);

  const res = await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "aprobar", "Aprobar nómina");

    const { rows: nomRows } = await cliente.query<{
      id: string;
      codigo: string;
      creado_por: string | null;
      estado: string;
      anio: number;
      mes: number;
      fecha_corte: string;
      total_devengado: string;
      total_afp_empleado: string;
      total_sfs_empleado: string;
      total_isr_empleado: string;
      total_neto: string;
      total_costo_patronal: string;
      total_afp_empleador: string;
      total_sfs_empleador: string;
      total_srl_empleador: string;
      total_infotep_empleador: string;
    }>(
      `SELECT id, codigo, estado, creado_por, anio, mes,
              to_char(fecha_corte, 'YYYY-MM-DD') AS fecha_corte,
              total_devengado::text AS total_devengado,
              total_afp_empleado::text AS total_afp_empleado,
              total_sfs_empleado::text AS total_sfs_empleado,
              total_isr_empleado::text AS total_isr_empleado,
              total_neto::text AS total_neto,
              total_costo_patronal::text AS total_costo_patronal,
              total_afp_empleador::text AS total_afp_empleador,
              total_sfs_empleador::text AS total_sfs_empleador,
              total_srl_empleador::text AS total_srl_empleador,
              total_infotep_empleador::text AS total_infotep_empleador
         FROM contabilidad.nomina
        WHERE id = $1
          FOR UPDATE`,
      [nominaId],
    );

    const nom = nomRows[0];
    if (!nom) throw new Error("Nómina no encontrada.");
    if (nom.estado !== "borrador") {
      throw new Error(`La nómina está en estado '${nom.estado}' y no puede ser aprobada.`);
    }
    if (await debeAprobarOtro(usuario.id, nom.creado_por)) {
      throw new Error((await getTranslations("contab.nomina"))("mismoUsuario"));
    }

    // El catálogo de la Fundación no tiene «Sueldos por pagar»: no se puede
    // devengar la nómina (gasto contra pasivo). El asiento se hace al pagar,
    // gasto contra banco y por pagar. Aprobar solo exige que cada código de
    // transacción usado tenga cuenta, para fallar aquí y no después de que
    // alguien preparó el pago (el banco se elige al pagar, por eso va vacío).
    const { partidas, neto } = await partidasDeNomina(cliente, nominaId, nom.codigo);
    const previa = await previsualizarLineasPorCodigo(cliente, partidas, [
      { cuenta_id: null, debe: 0, haber: neto, descripcion: "" },
    ]);
    if (previa.sinCuenta.length || previa.cuentaInactiva.length) {
      const faltan = [...previa.sinCuenta, ...previa.cuentaInactiva];
      throw new ErrorCodigosTransaccion(
        previa.sinCuenta.length ? "codigo_sin_cuenta" : "cuenta_no_usable",
        `Estos códigos de transacción de nómina no tienen una cuenta válida: ${faltan.join(", ")}. Asígnalos en Configuración contable > Catálogo.`,
        faltan,
      );
    }

    // Actualizar estado de la nómina (sin asiento: nace al pagarse)
    await cliente.query(
      `UPDATE contabilidad.nomina
          SET estado = 'aprobada',
              aprobado_por = $2,
              aprobado_en = now()
        WHERE id = $1`,
      [nominaId, usuario.id],
    );

    return { codigo: nom.codigo };
  });

  // Avisa al equipo contable y dirección para proceder con el desembolso.
  try {
    await consultar(
      `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
       SELECT u.id, $2, $3, 'nomina', '/contabilidad/nomina'
         FROM public.usuario u
         JOIN public.permiso p ON p.codigo = 'contabilidad.aprobar'
        WHERE u.activo
          AND u.id <> $1
          AND coalesce(
                (SELECT up.concedido FROM public.usuario_permiso up
                  WHERE up.usuario_id = u.id AND up.permiso_id = p.id),
                EXISTS (SELECT 1 FROM public.rol_permiso rp
                         WHERE rp.rol_id = u.rol_id AND rp.permiso_id = p.id))`,
      [usuario.id, `Nómina aprobada · ${res.codigo}`, `La corrida ${res.codigo} fue aprobada y está lista para pago.`],
    );
    await despacharColaCorreo();
  } catch (errAviso) {
    console.error("[nomina] no se pudo notificar aprobación", errAviso);
  }

  revalidatePath("/[locale]/contabilidad/nomina", "layout");
}

export type ResultadoPagarNomina =
  | { ok: true; asientoPagoId: string }
  /** Con `desglose`, la cuenta elegida es una caja y falta decir con qué billetes se paga. */
  | { ok: false; error: string; desglose?: DesglosePedido };

/**
 * Paga una nómina aprobada: genera el asiento contable automático (sueldos por
 * programa, gastos/retenciones TSS, INFOTEP, ISR y desembolso), registra la
 * transacción en el libro del banco (o caja) elegido y pasa la nómina a
 * 'pagada' (Histórico).
 */
export async function pagarNomina(
  nominaId: string,
  cuentaBancoId: string,
  desglose: { denominacion: number; cantidad: number }[] = [],
): Promise<ResultadoPagarNomina> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.aprobar") && !usuarioTienePermiso(usuario, "contabilidad.nomina")) {
    return { ok: false, error: "No tienes permiso para confirmar el pago de la nómina." };
  }
  if (!esUuid(cuentaBancoId) || !Array.isArray(desglose)) {
    return { ok: false, error: "Selecciona el banco o caja de desembolso." };
  }

  try {
    const ctx = await contextoDe(usuario);
    const fechaDesembolso = claveDia();

    const res = await enTransaccionComo(ctx, async (cliente) => {
      // bitacora_accion_check solo admite acciones canónicas ('pagar', 'aprobar', 'crear', ...)
      await fijarAccion(cliente, "pagar", "Confirmar pago bancario de nómina");

      const { rows: nomRows } = await cliente.query<{
        id: string;
        codigo: string;
        estado: string;
        anio: number;
        mes: number;
        fecha_pago: string;
      }>(
        `SELECT id, codigo, estado, anio, mes,
                to_char(fecha_pago, 'YYYY-MM-DD') AS fecha_pago
           FROM contabilidad.nomina
          WHERE id = $1
            FOR UPDATE`,
        [nominaId],
      );

      const nom = nomRows[0];
      if (!nom) throw new Error("Nómina no encontrada.");
      if (nom.estado !== "aprobada") {
        throw new Error(`La nómina debe estar aprobada para poder pagarse (actual: '${nom.estado}').`);
      }

      const { partidas, neto, lineasExtraPuente } = await partidasDeNomina(cliente, nominaId, nom.codigo);
      const lineasPuente = lineasExtraPuente.map((l) => {
        if (!l.cuenta_id) {
          throw new Error(
            "Falta asignar la cuenta contable al código NOM_PUENTE_TSS_PATRONAL en Configuración.",
          );
        }
        return {
          cuenta_id: l.cuenta_id,
          debe: l.debe,
          haber: l.haber,
          descripcion: l.descripcion,
        };
      });
      const lineas = await construirLineasPorCodigo(cliente, partidas, [
        ...lineasPuente,
        { cuenta_id: cuentaBancoId, debe: 0, haber: neto, descripcion: descripcionDesembolso(nom.codigo) },
      ]);

      // De dónde sale el dinero, antes de escribir nada: sin banco ni caja que lo pague no hay asiento.
      const { rows: [banco] } = await cliente.query<{
        id: string;
        moneda: "DOP" | "USD";
      }>(
        `SELECT id, moneda
           FROM contabilidad.cuenta_bancaria
          WHERE cuenta_contable_id = $1::uuid
            AND estado = 'activa'
          LIMIT 1`,
        [cuentaBancoId],
      );

      const salida =
        !banco && neto > 0 ? await revisarSalidaDeCaja(cliente, cuentaBancoId, neto, desglose) : null;

      // 1) Asiento contable automático ligado a la nómina
      const { rows: asRows } = await cliente.query<{ id: string }>(
        `SELECT contabilidad.crear_asiento($1::date, $2, 'automatico', 'contabilidad.nomina', $3, $4::jsonb) AS id`,
        [fechaDesembolso, `Nómina ${nom.codigo}: gastos, TSS por pagar y desembolso`, nominaId, JSON.stringify(lineas)],
      );
      const asientoPagoId = asRows[0].id;

      // 2) Transacción en el libro del banco o de la caja
      if (banco && neto > 0) {
        let tasa: number | null = null;
        let montoBanco = neto;
        if (banco.moneda === "USD") {
          const { rows: [tasaRow] } = await cliente.query<{ tasa: string | null }>(
            `SELECT contabilidad.tasa_referencia($1::date)::text AS tasa`,
            [fechaDesembolso],
          );
          if (!tasaRow?.tasa) {
            throw new Error("No hay tasa de cambio de referencia registrada para esa fecha.");
          }
          tasa = Number(tasaRow.tasa);
          montoBanco = Math.round((neto / tasa) * 100) / 100;
        }

        await cliente.query(
          `INSERT INTO contabilidad.movimiento_bancario
             (numero, cuenta_id, periodo_id, fecha, tipo, monto, moneda, tasa, monto_dop,
              concepto, referencia, estado, origen_tabla, origen_id, creado_por)
           VALUES (
             contabilidad.siguiente_numero('MB'),
             $1::uuid, contabilidad.periodo_para($2::date), $2::date, 'transferencia_enviada',
             $3::numeric, $4, $5::numeric, $6::numeric, $7, $8, 'vigente',
             'contabilidad.nomina', $9::uuid, $10::uuid
           )`,
          [
            banco.id,
            fechaDesembolso,
            montoBanco.toFixed(2),
            banco.moneda,
            tasa,
            neto.toFixed(2),
            `Pago nómina ${nom.codigo}`,
            nom.codigo,
            nominaId,
            usuario.id,
          ],
        );
      } else if (salida) {
        await registrarSalidaDeCaja(cliente, salida, {
          fecha: fechaDesembolso,
          concepto: `Pago nómina ${nom.codigo}`,
          usuarioId: usuario.id,
        });
      }

      // 3) Pasar la nómina a pagada (Histórico)
      await cliente.query(
        `UPDATE contabilidad.nomina
            SET estado = 'pagada',
                fecha_pago = $3::date,
                asiento_id = $2,
                actualizado_en = now()
          WHERE id = $1`,
        [nominaId, asientoPagoId, fechaDesembolso],
      );

      return { asientoPagoId };
    });

    // Envío de volantes de pago por correo tras confirmar el pago contable.
    try {
      await enviarVolantesNomina(nominaId);
    } catch (errCorreo) {
      console.error("[nomina] no se pudieron encolar volantes de pago", errCorreo);
    }

    revalidatePath("/[locale]/contabilidad/nomina", "layout");
    revalidatePath("/[locale]/contabilidad/bancos", "layout");
    revalidatePath("/[locale]/contabilidad/cajas", "layout");
    revalidatePath("/[locale]/contabilidad/asientos", "layout");
    revalidatePath("/[locale]/contabilidad/libros", "layout");
    return { ok: true, asientoPagoId: res.asientoPagoId };
  } catch (err) {
    if (err instanceof FaltaDesglose || err instanceof Rechazo) {
      const t = await getTranslations("contab.cajas.errores");
      return err instanceof FaltaDesglose
        ? { ok: false, error: t("desglose_requerido"), desglose: err.pedido }
        : { ok: false, error: t(err.clave) };
    }
    if (err instanceof NetoConCentavos) {
      return { ok: false, error: (await getTranslations("contab.nomina"))("netoConCentavos") };
    }
    console.error("[nomina/pagarNomina]", err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo confirmar el pago bancario.",
    };
  }
}

/**
 * Anula una corrida de nómina que esté en borrador.
 */
export async function anularNomina(nominaId: string, motivo: string): Promise<void> {
  const usuario = await requerirPermiso("contabilidad.aprobar");
  const razon = String(motivo ?? "").trim().slice(0, 500);
  // En contabilidad nada se anula sin decir por qué; el mínimo es el de las demás anulaciones.
  if (razon.length < 5) throw new Error((await getTranslations("contab.error"))("motivo_requerido"));
  const ctx = await contextoDe(usuario);

  await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "anular", razon);

    const { rows } = await cliente.query<{ estado: string }>(
      `SELECT estado FROM contabilidad.nomina WHERE id = $1 FOR UPDATE`,
      [nominaId],
    );

    if (!rows[0]) throw new Error("Nómina no encontrada.");
    if (rows[0].estado !== "borrador") {
      throw new Error(`Solo se pueden anular nóminas en estado 'borrador' (actual: '${rows[0].estado}').`);
    }

    await cliente.query(
      `UPDATE contabilidad.nomina
          SET estado = 'anulada',
              notas = COALESCE(notas || ' | ', '') || 'Anulada: ' || $2,
              actualizado_en = now()
        WHERE id = $1`,
      [nominaId, razon],
    );

    // Si la nómina tenía formularios de vacaciones o tardanzas aplicados, vuelven a 'pendiente_aplicar'
    await cliente.query(
      `UPDATE contabilidad.nomina_vacacion
          SET estado = 'pendiente_aplicar',
              nomina_id = NULL,
              aplicado_en = NULL
        WHERE nomina_id = $1::uuid
          AND estado = 'aplicado'`,
      [nominaId],
    );
    await cliente.query(
      `UPDATE contabilidad.nomina_tardanza_permiso
          SET estado = 'pendiente_aplicar',
              nomina_id = NULL,
              aplicado_en = NULL
        WHERE nomina_id = $1::uuid
          AND estado = 'aplicado'`,
      [nominaId],
    );
  });

  revalidatePath("/contabilidad/nomina");
}

export async function obtenerDetalleNominaAccion(nominaId: string) {
  await requerirPermiso("contabilidad.nomina");
  const { obtenerNomina } = await import("./consultas");
  return obtenerNomina(nominaId);
}

export async function generarTxtTssAccion(nominaId: string) {
  await requerirPermiso("contabilidad.nomina");
  const { generarTxtTssSuirPlus } = await import("./consultas");
  return generarTxtTssSuirPlus(nominaId);
}

/**
 * Opción «Asiento» de la nómina (ejemplo canónico del contrato
 * `VistaAsiento`): mismo motor y mismas partidas que `pagarNomina`, pero sin
 * escribir nada (por eso no necesita la transacción con usuario que exige la
 * bitácora). El permiso es el del módulo; otros módulos usan `contabilidad.leer`.
 */
export async function previsualizarAsientoNominaAccion(nominaId: string, cuentaBancoId: string | null): Promise<VistaAsiento> {
  await requerirPermiso("contabilidad.nomina");
  return enTransaccion(async (cliente) => {
    const nom = (await cliente.query<{ codigo: string; estado: string }>(
      `SELECT codigo, estado FROM contabilidad.nomina WHERE id = $1`, [nominaId],
    )).rows[0];
    if (!nom) throw new Error("Nómina no encontrada.");
    const { partidas, neto, lineasExtraPuente } = await partidasDeNomina(cliente, nominaId, nom.codigo);
    return vistaDeLineasPorCodigo(cliente, partidas, {
      descripcion: nom.codigo,
      lineasExtra: [
        ...lineasExtraPuente,
        { cuenta_id: cuentaBancoId, debe: 0, haber: neto, descripcion: descripcionDesembolso(nom.codigo) },
      ],
    });
  });
}

function etiquetaPeriodoNomina(
  periodoTipo: string,
  mes: number,
  anio: number,
  idioma: IdiomaCorreo,
): string {
  const mapaEs: Record<string, string> = {
    mensual: "Mensual",
    primera_quincena: "Primera quincena",
    segunda_quincena: "Segunda quincena",
    regalia_pascual: "Regalía pascual",
    liquidacion: "Liquidación",
  };
  const mapaEn: Record<string, string> = {
    mensual: "Monthly",
    primera_quincena: "First fortnight",
    segunda_quincena: "Second fortnight",
    regalia_pascual: "Christmas bonus",
    liquidacion: "Severance",
  };
  const etiqueta = (idioma === "en" ? mapaEn : mapaEs)[periodoTipo] ?? periodoTipo;
  return `${etiqueta} · ${String(mes).padStart(2, "0")}/${anio}`;
}

/**
 * Envía los volantes de pago por correo (y aviso interno en el portal) a cada
 * colaborador de una corrida de nómina pagada.
 */
async function enviarVolantesNomina(
  nominaId: string,
): Promise<{ enviados: number; sinCorreo: number }> {
  const filas = await consultar<{
    codigo: string;
    anio: number;
    mes: number;
    periodo_tipo: string;
    fecha_corte: string;
    fecha_pago: string;
    empleado_nombre: string;
    codigo_empleado: string;
    cargo: string;
    departamento: string;
    banco_nombre: string | null;
    banco_cuenta: string | null;
    usuario_id: string | null;
    usuario_idioma: string | null;
    correo_destino: string | null;
    salario_base: string;
    total_devengado: string;
    deduccion_afp: string;
    deduccion_sfs: string;
    deduccion_isr: string;
    otras_deducciones: string;
    total_deducciones: string;
    neto_a_pagar: string;
  }>(
    `SELECT n.codigo,
            n.anio,
            n.mes,
            n.periodo_tipo,
            to_char(n.fecha_corte, 'DD/MM/YYYY') AS fecha_corte,
            to_char(n.fecha_pago, 'DD/MM/YYYY') AS fecha_pago,
            t.nombre_razon_social AS empleado_nombre,
            e.codigo_empleado,
            e.cargo,
            e.departamento,
            e.banco_nombre,
            e.banco_cuenta,
            e.usuario_id,
            u.idioma AS usuario_idioma,
            coalesce(nullif(trim(u.email::text), ''), nullif(trim(t.email::text), '')) AS correo_destino,
            l.salario_base::text AS salario_base,
            l.total_devengado::text AS total_devengado,
            l.deduccion_afp::text AS deduccion_afp,
            l.deduccion_sfs::text AS deduccion_sfs,
            l.deduccion_isr::text AS deduccion_isr,
            l.otras_deducciones::text AS otras_deducciones,
            l.total_deducciones::text AS total_deducciones,
            l.neto_a_pagar::text AS neto_a_pagar
       FROM contabilidad.nomina n
       JOIN contabilidad.nomina_linea l ON l.nomina_id = n.id
       JOIN contabilidad.empleado e ON e.id = l.empleado_id
       JOIN contabilidad.tercero t ON t.id = e.tercero_id
  LEFT JOIN public.usuario u ON u.id = e.usuario_id AND u.activo
      WHERE n.id = $1`,
    [nominaId],
  );

  if (filas.length === 0) return { enviados: 0, sinCorreo: 0 };

  const cabeceras = await headers().catch(() => null);
  const origen = origenDelSitio(cabeceras);
  let enviados = 0;
  let sinCorreo = 0;

  for (const f of filas) {
    const idioma: IdiomaCorreo = f.usuario_idioma === "en" ? "en" : "es";

    if (f.usuario_id) {
      // Aviso interno 'info' (no dispara segundo correo genérico: abajo va el volante detallado).
      await consultarUna(
        `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
         VALUES ($1, $2, $3, 'info', '/inicio')
         RETURNING id`,
        [
          f.usuario_id,
          `Volante disponible · ${f.codigo}`,
          `Pago acreditado el ${f.fecha_pago}: RD$ ${Number(f.neto_a_pagar).toLocaleString("es-DO", { minimumFractionDigits: 2 })}`,
        ],
      ).catch(() => null);
    }

    if (!f.correo_destino || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.correo_destino)) {
      sinCorreo++;
      continue;
    }

    const ultimos = f.banco_cuenta && f.banco_cuenta.trim().length >= 4
      ? f.banco_cuenta.trim().slice(-4)
      : null;

    const correo = armarCorreoVolanteNomina({
      empleadoNombre: f.empleado_nombre,
      codigoEmpleado: f.codigo_empleado,
      cargo: f.cargo,
      departamento: f.departamento,
      nominaCodigo: f.codigo,
      periodoLabel: etiquetaPeriodoNomina(f.periodo_tipo, f.mes, f.anio, idioma),
      fechaCorte: f.fecha_corte,
      fechaPago: f.fecha_pago,
      salarioBase: Number(f.salario_base),
      totalDevengado: Number(f.total_devengado),
      afp: Number(f.deduccion_afp),
      sfs: Number(f.deduccion_sfs),
      isr: Number(f.deduccion_isr),
      otrasDeducciones: Number(f.otras_deducciones),
      totalDeducciones: Number(f.total_deducciones),
      netoPagar: Number(f.neto_a_pagar),
      bancoNombre: f.banco_nombre,
      ultimosDigitosCuenta: ultimos,
      enlacePortal: urlConIdioma("/inicio", idioma, origen),
      idioma,
    });

    await encolarCorreo({
      destinatario: f.correo_destino,
      asunto: correo.asunto,
      cuerpoHtml: correo.html,
      cuerpoTexto: correo.texto,
      tipo: "nomina",
      inmediato: false,
    });
    enviados++;
  }

  if (enviados > 0) {
    await despacharColaCorreo(Math.max(25, enviados + 5));
  }

  return { enviados, sinCorreo };
}

/** Reenvía manualmente los volantes de pago de una corrida ya pagada. */
export async function reenviarVolantesNominaAccion(
  nominaId: string,
): Promise<{ enviados: number; sinCorreo: number }> {
  await requerirPermiso("contabilidad.nomina");

  const nom = await consultarUna<{ estado: string }>(
    `SELECT estado FROM contabilidad.nomina WHERE id = $1`,
    [nominaId],
  );
  if (!nom) throw new Error("Nómina no encontrada.");
  if (nom.estado !== "pagada") {
    throw new Error("Solo se pueden enviar volantes de nóminas pagadas.");
  }

  return enviarVolantesNomina(nominaId);
}

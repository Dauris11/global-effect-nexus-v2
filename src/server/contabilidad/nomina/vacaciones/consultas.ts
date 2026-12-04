import { consultar, consultarUna } from "@/lib/db";
import { requerirPermiso } from "@/lib/auth";
import {
  TASAS_TSS_VACACIONES_DEFECTO,
  type TasasTssVacaciones,
} from "@/lib/contabilidad/nomina-vacaciones";
import { claveDia } from "@/lib/fechas";

export type EstadoFormularioVacaciones = "pendiente_aplicar" | "aplicado" | "anulado";

export type FormularioVacacionesRegistro = {
  id: string;
  numero: number;
  folio: string;
  empleado_id: string;
  empleado_codigo: string;
  empleado_nombre: string;
  empleado_documento: string;
  empleado_cargo: string;
  programa_nombre: string;
  salario_mensual_base: number;
  salario_diario: number;
  fecha_salida: string; // YYYY-MM-DD
  fecha_entrada: string; // YYYY-MM-DD
  dias_habiles: number;
  periodo_anio: number;
  periodo_mes: number;
  cuenta_bancaria_id: string;
  cuenta_bancaria_nombre: string;
  cuenta_bancaria_moneda: string;
  monto_bruto: number;
  deduccion_afp: number;
  deduccion_sfs: number;
  total_tss_empleado: number;
  neto_pagar: number;
  aporte_afp_patronal: number;
  aporte_sfs_patronal: number;
  aporte_srl_patronal: number;
  total_tss_patronal: number;
  estado: EstadoFormularioVacaciones;
  asiento_id: string | null;
  asiento_reverso_id: string | null;
  nomina_id: string | null;
  nomina_codigo: string | null;
  motivo_anulacion: string | null;
  creado_por_nombre: string;
  creado_en: string; // YYYY-MM-DD
};

export type EmpleadoParaVacaciones = {
  id: string;
  codigo_empleado: string;
  nombre_completo: string;
  documento_identidad: string;
  cargo: string;
  programa_nombre: string;
  salario_base: number;
  cotiza_tss: boolean;
};

export type BancoParaVacaciones = {
  id: string;
  nombre: string;
  moneda: string;
  cuenta_contable_id: string;
};

/** Lee las tasas TSS vigentes en la fecha de hoy para el cálculo en pantalla y servidor. */
export async function obtenerTasasTssVigentes(fechaIso?: string): Promise<TasasTssVacaciones> {
  const fecha = fechaIso ?? claveDia();
  const filas = await consultar<{ clave: string; valor: unknown }>(
    `SELECT DISTINCT ON (clave) clave, valor
       FROM contabilidad.parametro
      WHERE clave IN (
              'tss.afp.empleado.tasa',
              'tss.sfs.empleado.tasa',
              'tss.afp.empleador.tasa',
              'tss.sfs.empleador.tasa',
              'tss.srl.empleador.tasa'
            )
        AND vigente_desde <= $1::date
        AND (vigente_hasta IS NULL OR vigente_hasta > $1::date)
      ORDER BY clave, vigente_desde DESC`,
    [fecha],
  );

  const mapa = new Map<string, number>();
  for (const f of filas) {
    const num = Number(f.valor);
    if (Number.isFinite(num)) mapa.set(f.clave, num);
  }

  return {
    afpEmpleado: mapa.get("tss.afp.empleado.tasa") ?? TASAS_TSS_VACACIONES_DEFECTO.afpEmpleado,
    sfsEmpleado: mapa.get("tss.sfs.empleado.tasa") ?? TASAS_TSS_VACACIONES_DEFECTO.sfsEmpleado,
    afpPatronal: mapa.get("tss.afp.empleador.tasa") ?? TASAS_TSS_VACACIONES_DEFECTO.afpPatronal,
    sfsPatronal: mapa.get("tss.sfs.empleador.tasa") ?? TASAS_TSS_VACACIONES_DEFECTO.sfsPatronal,
    srlPatronal: mapa.get("tss.srl.empleador.tasa") ?? TASAS_TSS_VACACIONES_DEFECTO.srlPatronal,
  };
}

/** Empleados activos con salario base para el selector del Formulario de Vacaciones. */
export async function listarEmpleadosParaVacaciones(): Promise<EmpleadoParaVacaciones[]> {
  await requerirPermiso("contabilidad.nomina");
  const filas = await consultar<{
    id: string;
    codigo_empleado: string;
    nombre_completo: string;
    documento_identidad: string;
    cargo: string;
    programa_nombre: string;
    salario_base: string;
    cotiza_tss: boolean;
  }>(
    `SELECT e.id,
            e.codigo_empleado,
            trim(concat_ws(' ', e.nombres, e.primer_apellido, e.segundo_apellido)) AS nombre_completo,
            e.documento_identidad,
            e.cargo,
            COALESCE(np.nombre, 'Administrativo') AS programa_nombre,
            e.salario_base::text AS salario_base,
            e.cotiza_tss
       FROM contabilidad.empleado e
  LEFT JOIN contabilidad.nomina_programa np ON np.id = e.programa_id
      WHERE e.estado = 'activo'
      ORDER BY lower(e.nombres) ASC, lower(e.apellidos) ASC`,
  );

  return filas.map((f) => ({
    ...f,
    salario_base: Number(f.salario_base),
  }));
}

/** Cuentas bancarias activas disponibles para desembolso anticipado de vacaciones. */
export async function listarBancosParaVacaciones(): Promise<BancoParaVacaciones[]> {
  await requerirPermiso("contabilidad.nomina");
  return consultar<BancoParaVacaciones>(
    `SELECT cb.id,
            cb.nombre,
            cb.moneda,
            cb.cuenta_contable_id
       FROM contabilidad.cuenta_bancaria cb
       JOIN contabilidad.cuenta_contable cc ON cc.id = cb.cuenta_contable_id
      WHERE cb.estado = 'activa'
        AND cc.activa = true
      ORDER BY cb.nombre ASC`,
  );
}

/** Lista los formularios de vacaciones registrados (más recientes primero). */
export async function listarFormulariosVacaciones(): Promise<FormularioVacacionesRegistro[]> {
  await requerirPermiso("contabilidad.nomina");

  const filas = await consultar<{
    id: string;
    numero: string;
    empleado_id: string;
    empleado_codigo: string;
    empleado_nombre: string;
    empleado_documento: string;
    empleado_cargo: string;
    programa_nombre: string;
    salario_mensual_base: string;
    salario_diario: string;
    fecha_salida: string;
    fecha_entrada: string;
    dias_habiles: number;
    periodo_anio: number;
    periodo_mes: number;
    cuenta_bancaria_id: string;
    cuenta_bancaria_nombre: string;
    cuenta_bancaria_moneda: string;
    monto_bruto: string;
    deduccion_afp: string;
    deduccion_sfs: string;
    total_tss_empleado: string;
    neto_pagar: string;
    aporte_afp_patronal: string;
    aporte_sfs_patronal: string;
    aporte_srl_patronal: string;
    total_tss_patronal: string;
    estado: EstadoFormularioVacaciones;
    asiento_id: string | null;
    asiento_reverso_id: string | null;
    nomina_id: string | null;
    nomina_codigo: string | null;
    motivo_anulacion: string | null;
    creado_por_nombre: string;
    creado_en: string;
  }>(
    `SELECT v.id,
            v.numero::text AS numero,
            v.empleado_id,
            e.codigo_empleado AS empleado_codigo,
            trim(concat_ws(' ', e.nombres, e.primer_apellido, e.segundo_apellido)) AS empleado_nombre,
            e.documento_identidad AS empleado_documento,
            e.cargo AS empleado_cargo,
            COALESCE(np.nombre, 'Administrativo') AS programa_nombre,
            v.salario_mensual_base::text AS salario_mensual_base,
            v.salario_diario::text AS salario_diario,
            to_char(v.fecha_salida, 'YYYY-MM-DD') AS fecha_salida,
            to_char(v.fecha_entrada, 'YYYY-MM-DD') AS fecha_entrada,
            v.dias_habiles::int AS dias_habiles,
            v.periodo_anio::int AS periodo_anio,
            v.periodo_mes::int AS periodo_mes,
            v.cuenta_bancaria_id,
            cb.nombre AS cuenta_bancaria_nombre,
            cb.moneda AS cuenta_bancaria_moneda,
            v.monto_bruto::text AS monto_bruto,
            v.deduccion_afp::text AS deduccion_afp,
            v.deduccion_sfs::text AS deduccion_sfs,
            v.total_tss_empleado::text AS total_tss_empleado,
            v.neto_pagar::text AS neto_pagar,
            v.aporte_afp_patronal::text AS aporte_afp_patronal,
            v.aporte_sfs_patronal::text AS aporte_sfs_patronal,
            v.aporte_srl_patronal::text AS aporte_srl_patronal,
            v.total_tss_patronal::text AS total_tss_patronal,
            v.estado,
            v.asiento_id,
            v.asiento_reverso_id,
            v.nomina_id,
            n.codigo AS nomina_codigo,
            v.motivo_anulacion,
            u.nombre AS creado_por_nombre,
            to_char(v.creado_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS creado_en
       FROM contabilidad.nomina_vacacion v
       JOIN contabilidad.empleado e ON e.id = v.empleado_id
  LEFT JOIN contabilidad.nomina_programa np ON np.id = e.programa_id
       JOIN contabilidad.cuenta_bancaria cb ON cb.id = v.cuenta_bancaria_id
  LEFT JOIN contabilidad.nomina n ON n.id = v.nomina_id
       JOIN public.usuario u ON u.id = v.creado_por
      ORDER BY v.creado_en DESC, v.numero DESC
      LIMIT 200`,
  );

  return filas.map((f) => {
    const numero = Number(f.numero);
    return {
      ...f,
      numero,
      folio: `FV-${String(numero).padStart(6, "0")}`,
      salario_mensual_base: Number(f.salario_mensual_base),
      salario_diario: Number(f.salario_diario),
      monto_bruto: Number(f.monto_bruto),
      deduccion_afp: Number(f.deduccion_afp),
      deduccion_sfs: Number(f.deduccion_sfs),
      total_tss_empleado: Number(f.total_tss_empleado),
      neto_pagar: Number(f.neto_pagar),
      aporte_afp_patronal: Number(f.aporte_afp_patronal),
      aporte_sfs_patronal: Number(f.aporte_sfs_patronal),
      aporte_srl_patronal: Number(f.aporte_srl_patronal),
      total_tss_patronal: Number(f.total_tss_patronal),
    };
  });
}

export async function obtenerAsientoIdDeVacacion(id: string): Promise<string | null> {
  await requerirPermiso("contabilidad.nomina");
  const fila = await consultarUna<{ asiento_id: string | null }>(
    `SELECT asiento_id FROM contabilidad.nomina_vacacion WHERE id = $1::uuid`,
    [id],
  );
  return fila?.asiento_id ?? null;
}

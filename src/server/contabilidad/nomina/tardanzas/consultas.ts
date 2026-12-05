import { consultar } from "@/lib/db";
import { requerirPermiso } from "@/lib/auth";
import type { EstadoFormularioVacaciones } from "../vacaciones/consultas";

export type FormularioTardanzaRegistro = {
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
  valor_hora_ordinaria: number;
  fecha_evento: string; // YYYY-MM-DD
  hora_salida: string; // HH:MM
  hora_entrada: string; // HH:MM
  horas_descontar: number;
  periodo_anio: number;
  periodo_mes: number;
  periodo_quincena: number | null;
  monto_descuento: number;
  motivo: string | null;
  estado: EstadoFormularioVacaciones;
  nomina_id: string | null;
  nomina_codigo: string | null;
  motivo_anulacion: string | null;
  creado_por_nombre: string;
  creado_en: string; // YYYY-MM-DD
};

/** Lista los formularios de tardanzas o permisos registrados (más recientes primero). */
export async function listarFormulariosTardanzas(): Promise<FormularioTardanzaRegistro[]> {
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
    valor_hora_ordinaria: string;
    fecha_evento: string;
    hora_salida: string;
    hora_entrada: string;
    horas_descontar: string;
    periodo_anio: number;
    periodo_mes: number;
    periodo_quincena: number | null;
    monto_descuento: string;
    motivo: string | null;
    estado: EstadoFormularioVacaciones;
    nomina_id: string | null;
    nomina_codigo: string | null;
    motivo_anulacion: string | null;
    creado_por_nombre: string;
    creado_en: string;
  }>(
    `SELECT t.id,
            t.numero::text AS numero,
            t.empleado_id,
            e.codigo_empleado AS empleado_codigo,
            trim(concat_ws(' ', e.nombres, e.primer_apellido, e.segundo_apellido)) AS empleado_nombre,
            e.documento_identidad AS empleado_documento,
            e.cargo AS empleado_cargo,
            COALESCE(np.nombre, 'Administrativo') AS programa_nombre,
            t.salario_mensual_base::text AS salario_mensual_base,
            t.salario_diario::text AS salario_diario,
            t.valor_hora_ordinaria::text AS valor_hora_ordinaria,
            to_char(t.fecha_evento, 'YYYY-MM-DD') AS fecha_evento,
            to_char(t.hora_salida, 'HH24:MI') AS hora_salida,
            to_char(t.hora_entrada, 'HH24:MI') AS hora_entrada,
            t.horas_descontar::text AS horas_descontar,
            t.periodo_anio::int AS periodo_anio,
            t.periodo_mes::int AS periodo_mes,
            t.periodo_quincena::int AS periodo_quincena,
            t.monto_descuento::text AS monto_descuento,
            t.motivo,
            t.estado,
            t.nomina_id,
            n.codigo AS nomina_codigo,
            t.motivo_anulacion,
            u.nombre AS creado_por_nombre,
            to_char(t.creado_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS creado_en
       FROM contabilidad.nomina_tardanza_permiso t
       JOIN contabilidad.empleado e ON e.id = t.empleado_id
  LEFT JOIN contabilidad.nomina_programa np ON np.id = e.programa_id
  LEFT JOIN contabilidad.nomina n ON n.id = t.nomina_id
       JOIN public.usuario u ON u.id = t.creado_por
      ORDER BY t.creado_en DESC, t.numero DESC
      LIMIT 200`,
  );

  return filas.map((f) => {
    const numero = Number(f.numero);
    return {
      ...f,
      numero,
      folio: `FT-${String(numero).padStart(6, "0")}`,
      salario_mensual_base: Number(f.salario_mensual_base),
      salario_diario: Number(f.salario_diario),
      valor_hora_ordinaria: Number(f.valor_hora_ordinaria),
      horas_descontar: Number(f.horas_descontar),
      monto_descuento: Number(f.monto_descuento),
    };
  });
}

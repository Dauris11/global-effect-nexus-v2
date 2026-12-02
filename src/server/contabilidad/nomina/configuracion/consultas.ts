import { requerirPermiso } from "@/lib/auth";
import {
  TASAS_NOMINA,
  type ClaveTasaNomina,
  type FrecuenciaNomina,
  type TramoIsrEditable,
} from "@/lib/contabilidad/nomina-configuracion";
import { consultar } from "@/lib/db";

export type EscalaIsr = {
  id: string;
  anio: number;
  /** Primer día de vigencia (YYYY-MM-DD). */
  desde: string;
  /** Primer día en que YA NO vale; null si sigue abierta. */
  hasta: string | null;
  fuente: string | null;
  vigenteHoy: boolean;
  tramos: TramoIsrEditable[];
};

export type TasaNomina = {
  clave: ClaveTasaNomina;
  /** Porcentaje vigente hoy («2.87»); null si la base no tiene cifra. */
  porcentaje: string | null;
  vigenteDesde: string | null;
};

export type TipoNomina = {
  codigo: "normal" | "pascual";
  activo: boolean;
  frecuencia: FrecuenciaNomina | null;
  mesPago: number | null;
  diaLimitePago: number | null;
  actualizadoEn: string;
  actualizadoPor: string | null;
};

export type ProgramaNomina = {
  id: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  orden: number;
  empleadosAsignados: number;
};

export type ConfiguracionNomina = {
  escalas: EscalaIsr[];
  tasas: TasaNomina[];
  tipos: TipoNomina[];
  programas: ProgramaNomina[];
};

/**
 * Lista los programas configurados en Nómina (para Configuración y para el
 * selector obligatorio en la ficha de empleados).
 */
export async function listarProgramasNomina(opciones?: {
  soloActivos?: boolean;
}): Promise<ProgramaNomina[]> {
  await requerirPermiso("contabilidad.leer");
  const filtro = opciones?.soloActivos ? "WHERE p.activo = true" : "";
  return consultar<ProgramaNomina>(
    `SELECT p.id,
            p.nombre,
            p.descripcion,
            p.activo,
            p.orden::int AS orden,
            (SELECT count(*)::int
               FROM contabilidad.empleado e
              WHERE e.programa_id = p.id) AS "empleadosAsignados"
       FROM contabilidad.nomina_programa p
      ${filtro}
      ORDER BY p.activo DESC, p.orden ASC, lower(p.nombre) ASC`,
  );
}

/**
 * Todo lo que muestra Nómina > Configuración. Las escalas van una por año (cada
 * fila de `isr.escala` es la vigencia de un año) para no editar la de 2026
 * creyendo que es la que regirá en enero.
 */
export async function configuracionNomina(): Promise<ConfiguracionNomina> {
  await requerirPermiso("contabilidad.nomina");

  const hoy = `(now() AT TIME ZONE 'America/Santo_Domingo')::date`;

  const [escalas, tasas, tipos, programas] = await Promise.all([
    consultar<EscalaIsr>(
      `SELECT p.id,
              COALESCE((p.valor ->> 'anio')::int, EXTRACT(YEAR FROM p.vigente_desde)::int) AS anio,
              to_char(p.vigente_desde, 'YYYY-MM-DD') AS desde,
              to_char(p.vigente_hasta, 'YYYY-MM-DD') AS hasta,
              p.fuente,
              (p.vigente_desde <= ${hoy} AND (p.vigente_hasta IS NULL OR p.vigente_hasta > ${hoy})) AS "vigenteHoy",
              COALESCE((
                SELECT json_agg(json_build_object(
                         'desde', COALESCE(trim_scale((t.tramo ->> 'desde')::numeric)::text, '0'),
                         'hasta', COALESCE(trim_scale((t.tramo ->> 'hasta')::numeric)::text, ''),
                         'tasa', trim_scale((t.tramo ->> 'tasa')::numeric * 100)::text,
                         'cuota', COALESCE(trim_scale((t.tramo ->> 'cuota_fija')::numeric)::text, '0'),
                         -- Las escalas viejas no traen excedente_desde: el cálculo usa «desde».
                         'excedente', COALESCE(trim_scale((t.tramo ->> 'excedente_desde')::numeric),
                                               trim_scale((t.tramo ->> 'desde')::numeric))::text
                       ) ORDER BY t.orden)
                  FROM jsonb_array_elements(p.valor -> 'tramos') WITH ORDINALITY AS t(tramo, orden)
              ), '[]'::json) AS tramos
         FROM contabilidad.parametro p
        WHERE p.clave = 'isr.escala'
        ORDER BY p.vigente_desde`,
    ),
    // La cifra que rige hoy sale de `parametro_en`, la misma función que usan los
    // cálculos: la pantalla no puede mostrar una tasa distinta de la que se cobra.
    consultar<{ clave: ClaveTasaNomina; porcentaje: string | null; vigenteDesde: string | null }>(
      `SELECT k.clave,
              CASE WHEN jsonb_typeof(v.valor) = 'number'
                   THEN trim_scale((v.valor #>> '{}')::numeric * 100)::text END AS porcentaje,
              (SELECT to_char(p.vigente_desde, 'YYYY-MM-DD')
                 FROM contabilidad.parametro p
                WHERE p.clave = k.clave
                  AND p.vigente_desde <= ${hoy}
                  AND (p.vigente_hasta IS NULL OR p.vigente_hasta > ${hoy})
                ORDER BY p.vigente_desde DESC
                LIMIT 1) AS "vigenteDesde"
         FROM unnest($1::text[]) AS k(clave)
         CROSS JOIN LATERAL (SELECT contabilidad.parametro_en(k.clave, ${hoy}) AS valor) v`,
      [TASAS_NOMINA.map((t) => t.clave)],
    ),
    consultar<TipoNomina>(
      `SELECT t.codigo, t.activo, t.frecuencia,
              t.mes_pago::int AS "mesPago",
              t.dia_limite_pago::int AS "diaLimitePago",
              to_char(t.actualizado_en AT TIME ZONE 'America/Santo_Domingo', 'DD/MM/YYYY HH24:MI') AS "actualizadoEn",
              u.nombre AS "actualizadoPor"
         FROM contabilidad.nomina_tipo t
         LEFT JOIN public.usuario u ON u.id = t.actualizado_por
        ORDER BY CASE t.codigo WHEN 'normal' THEN 1 ELSE 2 END`,
    ),
    listarProgramasNomina(),
  ]);

  const porClave = new Map(tasas.map((t) => [t.clave, t]));
  return {
    escalas: escalas.map((e) => ({ ...e, tramos: Array.isArray(e.tramos) ? e.tramos : [] })),
    tasas: TASAS_NOMINA.map(({ clave }) => ({
      clave,
      porcentaje: porClave.get(clave)?.porcentaje ?? null,
      vigenteDesde: porClave.get(clave)?.vigenteDesde ?? null,
    })),
    tipos,
    programas,
  };
}

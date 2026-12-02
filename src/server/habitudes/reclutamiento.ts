import { requerirPermiso } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { FAMILIA_FIJA } from "@/lib/expedientes";
import { usuarioTienePermiso } from "@/lib/rbac";

export type FamiliarReclutado = {
  nombre: string | null;
  edad: number | null;
  telefono: string | null;
  profesion: string | null;
};

export type CandidatoReclutamiento = {
  id: string;
  nombre: string;
  cedula: string | null;
  telefono: string | null;
  email: string | null;
  fecha_nacimiento: string | null;
  lugar_nacimiento: string | null;
  nacionalidad: string | null;
  genero: string | null;
  sexo_documento: string | null;
  religion: string | null;
  programa: string | null;
  notas_adicionales: string | null;
  estado: string;
  created_at: string;
  liceo_id: string | null;
  centro_educativo: string | null;
  director_centro: string | null;
  facilitador_habitudes: string | null;
  grado: string | null;
  seccion: string | null;
  breve_historia_habitudes: string | null;
  historia_de_vida: string | null;
  situacion_familiar: string | null;
  situacion_economica: string | null;
  motivo_beca: string | null;
  metas_academicas: string | null;
  con_quien_vive: string | null;
  por_que_vive_con_esa_persona: string | null;
  hermanos_cantidad: number | null;
  casa_propia: string | null;
  tipo_casa: string | null;
  bano_dentro: string | null;
  habitaciones: number | null;
  camas: number | null;
  quienes_duermen_cama: string | null;
  direccion: string | null;
  municipio: string | null;
  sector: string | null;
  comunidad: string | null;
  ciudad_residencia: string | null;
  pais_residencia: string | null;
  enfermedades: string | null;
  alergias: string | null;
  contacto_emergencia_nombre: string | null;
  contacto_emergencia_telefono: string | null;
  reclutado_por: string | null;
  reclutado_por_nombre: string | null;
  filtro_habitudes_por_nombre: string | null;
  filtro_habitudes_en: string | null;
  validado_admin_por_nombre: string | null;
  validado_admin_en: string | null;
  familiares: Partial<Record<(typeof FAMILIA_FIJA)[number], FamiliarReclutado>>;
};

export type LiceoParaReclutar = {
  id: string;
  nombre: string;
  municipio: string | null;
  sector: string | null;
  director_nombre: string | null;
  asignadoAMi: boolean;
};

export type DatosReclutamientoHabitudes = {
  esDirector: boolean;
  liceos: LiceoParaReclutar[];
  candidatos: CandidatoReclutamiento[];
};

const ESTADOS_EMBUDO = ["reclutado", "postulado", "academia_liderazgo", "retirado"] as const;

/**
 * Carga la cola de reclutamiento para Habitudes (`expedientes.postular`):
 * - El profesor de Habitudes ve únicamente los estudiantes que reclutó o que
 *   pertenecen a sus liceos asignados mientras están en el embudo.
 * - El director (`habitudes.supervisar`) ve todos los candidatos para aplicar el
 *   primer filtro (`reclutado` → `postulado`).
 */
export async function datosReclutamientoHabitudes(): Promise<DatosReclutamientoHabitudes> {
  const usuario = await requerirPermiso("expedientes.postular");
  const esDirector = usuarioTienePermiso(usuario, "habitudes.supervisar");

  const [liceos, filas, familiaresRows] = await Promise.all([
    consultar<LiceoParaReclutar>(
      `SELECT l.id,
              l.nombre,
              l.municipio,
              l.sector,
              l.director_nombre,
              EXISTS (
                SELECT 1 FROM public.habitudes_liceo_profesor lp
                 WHERE lp.liceo_id = l.id AND lp.profesor_id = $1 AND lp.activo = true
              ) AS "asignadoAMi"
         FROM public.habitudes_liceo l
        WHERE l.activo = true
        ORDER BY "asignadoAMi" DESC, l.nombre ASC`,
      [usuario.id],
    ),
    consultar<Omit<CandidatoReclutamiento, "familiares">>(
      `SELECT e.id,
              e.nombre,
              e.cedula,
              e.telefono,
              e.email::text AS email,
              e.fecha_nacimiento::text AS fecha_nacimiento,
              e.lugar_nacimiento,
              e.nacionalidad,
              e.genero::text AS genero,
              e.sexo_documento,
              e.religion,
              e.programa,
              e.notas_adicionales,
              e.estado::text AS estado,
              to_char(e.created_at AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS created_at,
              coalesce(e.liceo_id, le.liceo_id)::text AS liceo_id,
              coalesce(nullif(e.centro_educativo, ''), l.nombre) AS centro_educativo,
              coalesce(nullif(e.director_centro, ''), l.director_nombre) AS director_centro,
              e.facilitador_habitudes,
              le.grado,
              le.seccion,
              e.breve_historia_habitudes,
              o.historia_de_vida,
              o.situacion_familiar,
              o.situacion_economica,
              o.motivo_beca,
              o.metas_academicas,
              v.con_quien_vive,
              v.por_que_vive_con_esa_persona,
              v.hermanos_cantidad,
              v.casa_propia,
              v.tipo_casa,
              v.bano_dentro,
              v.habitaciones,
              v.camas,
              v.quienes_duermen_cama,
              v.direccion,
              v.municipio,
              v.sector,
              v.comunidad,
              v.ciudad_residencia,
              v.pais_residencia,
              s.enfermedades,
              s.alergias,
              s.contacto_emergencia_nombre,
              s.contacto_emergencia_telefono,
              e.reclutado_por::text AS reclutado_por,
              ur.nombre AS reclutado_por_nombre,
              uf.nombre AS filtro_habitudes_por_nombre,
              to_char(e.filtro_habitudes_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS filtro_habitudes_en,
              ua.nombre AS validado_admin_por_nombre,
              to_char(e.validado_admin_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS validado_admin_en
         FROM public.estudiante e
         LEFT JOIN public.habitudes_liceo_estudiante le ON le.estudiante_id = e.id AND le.activo = true
         LEFT JOIN public.habitudes_liceo l ON l.id = coalesce(e.liceo_id, le.liceo_id)
         LEFT JOIN public.perfil_socioeconomico o ON o.estudiante_id = e.id
         LEFT JOIN public.perfil_vivienda v ON v.estudiante_id = e.id
         LEFT JOIN public.perfil_salud s ON s.estudiante_id = e.id
         LEFT JOIN public.usuario ur ON ur.id = e.reclutado_por
         LEFT JOIN public.usuario uf ON uf.id = e.filtro_habitudes_por
         LEFT JOIN public.usuario ua ON ua.id = e.validado_admin_por
        WHERE e.estado::text = ANY($1::text[])
          AND (
            $2::boolean = true
            OR e.reclutado_por = $3::uuid
            OR le.registrado_por = $3::uuid
            OR e.facilitador_habitudes = $4
            OR EXISTS (
              SELECT 1 FROM public.habitudes_liceo_profesor lp
               WHERE lp.liceo_id = coalesce(e.liceo_id, le.liceo_id)
                 AND lp.profesor_id = $3::uuid
                 AND lp.activo = true
            )
          )
        ORDER BY
          CASE e.estado::text
            WHEN 'reclutado' THEN 0
            WHEN 'postulado' THEN 1
            WHEN 'academia_liderazgo' THEN 2
            ELSE 3
          END,
          e.created_at DESC`,
      [[...ESTADOS_EMBUDO], esDirector, usuario.id, usuario.nombre],
    ),
    consultar<{
      estudiante_id: string;
      parentesco: (typeof FAMILIA_FIJA)[number];
      nombre: string | null;
      edad: number | null;
      telefono: string | null;
      profesion: string | null;
    }>(
      `SELECT f.estudiante_id::text AS estudiante_id,
              f.parentesco::text AS parentesco,
              f.nombre,
              f.edad,
              f.telefono,
              f.profesion
         FROM public.familiar f
         JOIN public.estudiante e ON e.id = f.estudiante_id
        WHERE e.estado::text = ANY($1::text[])
          AND f.parentesco = ANY($2::parentesco[])`,
      [[...ESTADOS_EMBUDO], FAMILIA_FIJA],
    ),
  ]);

  const mapaFamiliares = new Map<string, Partial<Record<(typeof FAMILIA_FIJA)[number], FamiliarReclutado>>>();

  for (const f of familiaresRows) {
    const actual = mapaFamiliares.get(f.estudiante_id) ?? {};

    actual[f.parentesco] = { nombre: f.nombre, edad: f.edad, telefono: f.telefono, profesion: f.profesion };
    mapaFamiliares.set(f.estudiante_id, actual);
  }

  return {
    esDirector,
    liceos,
    candidatos: filas.map((fila) => ({
      ...fila,
      familiares: mapaFamiliares.get(fila.id) ?? {},
    })),
  };
}

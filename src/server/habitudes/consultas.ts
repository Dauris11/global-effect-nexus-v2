import { SQL_LICEO_DE_ESTUDIANTE } from "@/server/habitudes/profesores";
import { consultar, consultarUna } from "@/lib/db";
import { enlaceDeDocumento } from "@/lib/supabase/almacen";
import { evidenciaPorProfesor } from "@/lib/habitudes";
import type {
  EvidenciaDeReporte,
  EvidenciaPorProfesor,
  ImpactoMensual,
  ImpactoPorLiceo,
  HabitudesLiceo,
  HabitudesRecurso,
  HabitudesVisitaEvidencia,
  MetricasHabitudes,
  ProfesorMonitoreoItem,
} from "@/lib/habitudes";

/**
 * Métricas generales de impacto del Programa Habitudes.
 */
export async function metricasHabitudes(): Promise<MetricasHabitudes> {
  const query = `
    SELECT
      (SELECT count(*)::int FROM public.habitudes_visita_evidencia WHERE estado <> 'borrador') AS total_visitas,
      (SELECT coalesce(sum(estudiantes_impactados), 0)::int FROM public.habitudes_visita_evidencia WHERE estado <> 'borrador') AS estudiantes_impactados,
      (SELECT count(DISTINCT liceo_id)::int FROM public.habitudes_visita_evidencia WHERE estado <> 'borrador') AS liceos_alcanzados,
      (SELECT count(*)::int FROM public.habitudes_recurso WHERE activo = true) AS recursos_disponibles
  `;

  const fila = await consultarUna<MetricasHabitudes>(query, []);
  return (
    fila ?? {
      total_visitas: 0,
      estudiantes_impactados: 0,
      liceos_alcanzados: 0,
      recursos_disponibles: 0,
    }
  );
}

/**
 * Catálogo de liceos de La Vega con geolocalización y profesores asignados.
 */
export async function listarLiceosHabitudes({ incluirInactivos = false }: { incluirInactivos?: boolean } = {}): Promise<HabitudesLiceo[]> {
  const liceosRows = await consultar<{
    id: string;
    nombre: string;
    codigo: string | null;
    distrito_educativo: string;
    director_nombre: string | null;
    telefono: string | null;
    direccion: string | null;
    activo: boolean;
    municipio: string | null;
    distrito_municipal: string | null;
    sector: string | null;
    calle: string | null;
    latitud: number | null;
    longitud: number | null;
    total_estudiantes: number;
    ultima_visita: string | null;
    total_visitas: number;
  }>(
    `SELECT l.id,
            l.nombre,
            l.codigo,
            l.distrito_educativo,
            l.director_nombre,
            l.telefono,
            l.direccion,
            l.activo,
            l.municipio,
            l.distrito_municipal,
            l.sector,
            l.calle,
            l.latitud::float AS latitud,
            l.longitud::float AS longitud,
            (SELECT count(*)::int FROM public.habitudes_liceo_estudiante le WHERE le.liceo_id = l.id AND le.activo = true) AS total_estudiantes,
            (SELECT to_char(max(v.fecha_visita), 'YYYY-MM-DD')
               FROM public.habitudes_visita_evidencia v
              WHERE v.liceo_id = l.id AND v.estado <> 'borrador') AS ultima_visita,
            (SELECT count(*)::int
               FROM public.habitudes_visita_evidencia v
              WHERE v.liceo_id = l.id AND v.estado <> 'borrador') AS total_visitas
       FROM public.habitudes_liceo l
      WHERE l.activo OR $1::boolean
      ORDER BY l.municipio ASC, l.nombre ASC`,
    [incluirInactivos],
  );

  // Obtener profesores asignados a cada liceo
  const asignacionesRows = await consultar<{
    liceo_id: string;
    profesor_id: string;
    profesor_nombre: string;
    tanda: string;
  }>(
    `SELECT lp.liceo_id,
            lp.profesor_id,
            u.nombre AS profesor_nombre,
            lp.tanda
       FROM public.habitudes_liceo_profesor lp
       JOIN public.usuario u ON u.id = lp.profesor_id
      WHERE lp.activo = true
      ORDER BY u.nombre ASC`,
    [],
  );

  const mapaProfesores = new Map<string, Array<{ profesorId: string; profesorNombre: string; tanda: any }>>();
  for (const asig of asignacionesRows) {
    const arr = mapaProfesores.get(asig.liceo_id) ?? [];
    arr.push({
      profesorId: asig.profesor_id,
      profesorNombre: asig.profesor_nombre,
      tanda: asig.tanda as any,
    });
    mapaProfesores.set(asig.liceo_id, arr);
  }

  return liceosRows.map((l) => ({
    id: l.id,
    nombre: l.nombre,
    codigo: l.codigo,
    distrito_educativo: l.distrito_educativo,
    director_nombre: l.director_nombre,
    telefono: l.telefono,
    direccion: l.direccion,
    activo: l.activo,
    municipio: l.municipio,
    distrito_municipal: l.distrito_municipal,
    sector: l.sector,
    calle: l.calle,
    latitud: l.latitud,
    longitud: l.longitud,
    profesoresAsignados: mapaProfesores.get(l.id) ?? [],
    totalEstudiantes: l.total_estudiantes,
    ultimaVisita: l.ultima_visita,
    totalVisitas: l.total_visitas,
  }));
}

/**
 * Condición SQL que decide si un usuario activo puede actuar como facilitador
 * de Habitudes (permiso `habitudes.evidencias.subir` por su rol o por excepción
 * en `usuario_permiso`, excluyendo owner y admin administrativos salvo
 * que sean del programa).
 */
const CONDICION_FACILITADOR_HABITUDES = `
  u.activo = true
  AND r.nombre NOT IN ('owner', 'admin', 'estudiante', 'contabilidad', 'chofer')
  AND EXISTS (
    SELECT 1
      FROM public.permiso p
     WHERE p.codigo = 'habitudes.evidencias.subir'
       AND coalesce(
             (SELECT up.concedido
                FROM public.usuario_permiso up
               WHERE up.usuario_id = u.id
                 AND up.permiso_id = p.id),
             EXISTS (
               SELECT 1
                 FROM public.rol_permiso rp
                WHERE rp.rol_id = u.rol_id
                  AND rp.permiso_id = p.id
             )
           )
  )`;

/**
 * Panel de Monitoreo de Profesores para el Director de Habitudes (DH).
 * Inspecciona cada facilitador, dónde da clases en La Vega, evidencias y estudiantes alcanzados.
 */
export async function monitoreoProfesoresHabitudes(): Promise<ProfesorMonitoreoItem[]> {
  const profesoresRows = await consultar<{
    id: string;
    nombre: string;
    email: string;
    rol: string;
    total_evidencias: number;
    estudiantes_impactados: number;
    visitas_mes: number;
    ultima_visita: string | null;
  }>(
    `SELECT u.id,
            u.nombre,
            u.email,
            r.nombre AS rol,
            (SELECT count(*)::int FROM public.habitudes_visita_evidencia v WHERE v.facilitador_id = u.id AND v.estado <> 'borrador') AS total_evidencias,
            (SELECT coalesce(sum(estudiantes_impactados), 0)::int FROM public.habitudes_visita_evidencia v WHERE v.facilitador_id = u.id AND v.estado <> 'borrador') AS estudiantes_impactados,
            (SELECT count(*)::int FROM public.habitudes_visita_evidencia v
              WHERE v.facilitador_id = u.id AND v.estado <> 'borrador'
                AND date_trunc('month', v.fecha_visita) = date_trunc('month', (now() AT TIME ZONE 'America/Santo_Domingo')::date)) AS visitas_mes,
            (SELECT max(v.fecha_visita)::text FROM public.habitudes_visita_evidencia v WHERE v.facilitador_id = u.id) AS ultima_visita
       FROM public.usuario u
       JOIN public.rol r ON r.id = u.rol_id
      WHERE ${CONDICION_FACILITADOR_HABITUDES}
      ORDER BY u.nombre ASC`,
    [],
  );

  const asignacionesRows = await consultar<{
    profesor_id: string;
    liceo_id: string;
    liceo_nombre: string;
    tanda: string;
    municipio: string;
  }>(
    `SELECT lp.profesor_id,
            lp.liceo_id,
            l.nombre AS liceo_nombre,
            lp.tanda,
            coalesce(l.municipio, 'Concepción de La Vega') AS municipio
       FROM public.habitudes_liceo_profesor lp
       JOIN public.habitudes_liceo l ON l.id = lp.liceo_id
      WHERE lp.activo = true`,
    [],
  );

  const mapaLiceos = new Map<string, Array<{ liceoId: string; liceoNombre: string; tanda: any; municipio: string }>>();
  for (const asig of asignacionesRows) {
    const arr = mapaLiceos.get(asig.profesor_id) ?? [];
    arr.push({
      liceoId: asig.liceo_id,
      liceoNombre: asig.liceo_nombre,
      tanda: asig.tanda as any,
      municipio: asig.municipio,
    });
    mapaLiceos.set(asig.profesor_id, arr);
  }

  return profesoresRows.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    email: p.email,
    rol: p.rol,
    liceosAsignados: mapaLiceos.get(p.id) ?? [],
    totalEvidencias: p.total_evidencias,
    estudiantesImpactados: p.estudiantes_impactados,
    visitasMes: p.visitas_mes,
    ultimaVisita: p.ultima_visita,
  }));
}

/**
 * Recursos pedagógicos compartidos (diapositivas, guías, dinámicas).
 */
export async function listarRecursosHabitudes(
  categoria?: string,
): Promise<HabitudesRecurso[]> {
  const params: unknown[] = [];
  let where = "WHERE r.activo = true";

  if (categoria && categoria !== "todas") {
    params.push(categoria);
    where += ` AND r.categoria = $${params.length}`;
  }

  const query = `
    SELECT r.id,
           r.titulo,
           r.descripcion,
           r.categoria,
           r.formato,
           r.archivo_url,
           r.archivo_nombre,
           r.tamano_mb::float AS tamano_mb,
           r.subido_por_id,
           u.nombre AS subido_por_nombre,
           r.descargas_conteo,
           r.creado_en::text AS creado_en,
           r.portada_ruta,
           r.vistazo
      FROM public.habitudes_recurso r
      LEFT JOIN public.usuario u ON u.id = r.subido_por_id
     ${where}
     ORDER BY r.creado_en DESC
  `;

  const filas = await consultar<HabitudesRecurso & { portada_ruta: string | null }>(query, params);
  return Promise.all(
    filas.map(async ({ portada_ruta, ...r }) => {
      const portada_url = portada_ruta ? await enlaceDeDocumento(portada_ruta) : null;

      if (r.archivo_url && !r.archivo_url.startsWith("http")) {
        const firmado = r.archivo_url.startsWith("habitudes/") ? await enlaceDeDocumento(r.archivo_url) : null;
        return { ...r, archivo_url: firmado ?? r.archivo_url, portada_url };
      }
      return { ...r, portada_url };
    }),
  );
}

/**
 * Visitas y clases ya registradas, con sus fotos. Los borradores no son evidencia todavía: su dueño los termina desde Inicio.
 * El punto exacto donde estaba cada profesor solo lo reciben él y quien sigue el programa (`veTodo`), no sus compañeros.
 */
export async function listarVisitasEvidenciasHabitudes({ usuarioId, veTodo }: { usuarioId: string; veTodo: boolean }): Promise<HabitudesVisitaEvidencia[]> {
  const query = `
    SELECT v.id,
           v.liceo_id,
           l.nombre AS liceo_nombre,
           l.codigo AS liceo_codigo,
           l.distrito_educativo,
           v.facilitador_id,
           u.nombre AS facilitador_nombre,
           v.fecha_visita::text AS fecha_visita,
           v.tema_impartido,
           v.tanda,
           v.estudiantes_impactados,
           v.observaciones,
           v.fotos_urls,
           v.estado,
           v.creado_en::text AS creado_en,
           CASE WHEN $2::boolean OR v.facilitador_id = $1 THEN v.latitud::float8 END AS latitud,
           CASE WHEN $2::boolean OR v.facilitador_id = $1 THEN v.longitud::float8 END AS longitud,
           l.latitud::float8 AS liceo_latitud,
           l.longitud::float8 AS liceo_longitud,
           v.horario_id,
           to_char(h.hora_inicio, 'HH24:MI') AS hora_clase,
           v.en_liceo,
           v.distancia_m
      FROM public.habitudes_visita_evidencia v
      JOIN public.habitudes_liceo l ON l.id = v.liceo_id
      JOIN public.usuario u ON u.id = v.facilitador_id
      LEFT JOIN public.habitudes_horario h ON h.id = v.horario_id
     WHERE v.estado <> 'borrador'
     ORDER BY v.fecha_visita DESC, v.creado_en DESC
  `;

  const filas = await consultar<HabitudesVisitaEvidencia>(query, [usuarioId, veTodo]);
  // Las fotos guardan la ruta del bucket privado; se firman al leer, igual que
  // los recursos. Las que no se pueden firmar se omiten: mejor eso que una
  // miniatura rota.
  return Promise.all(
    filas.map(async (v) => {
      const fotos = await Promise.all(
        (v.fotos_urls ?? []).map((foto) =>
          foto.startsWith("http") ? Promise.resolve(foto) : enlaceDeDocumento(foto),
        ),
      );
      return { ...v, fotos_urls: fotos.filter((f): f is string => Boolean(f)) };
    }),
  );
}

/**
 * Obtiene facilitadores y estudiantes activos para asignación a liceos de La Vega.
 */
export async function listarDocentesYEstudiantesParaAsignacion(): Promise<{
  docentes: Array<{ id: string; nombre: string; email: string }>;
  estudiantes: Array<{ id: string; nombre: string; matricula: string | null }>;
}> {
  const docentes = await consultar<{ id: string; nombre: string; email: string }>(
    `SELECT u.id, u.nombre, u.email
       FROM public.usuario u
       JOIN public.rol r ON r.id = u.rol_id
      WHERE ${CONDICION_FACILITADOR_HABITUDES}
      ORDER BY u.nombre ASC`,
    [],
  );

  const estudiantes = await consultar<{ id: string; nombre: string; matricula: string | null }>(
    `SELECT e.id, e.nombre, coalesce(e.cedula, (SELECT l.nombre FROM habitudes_liceo l WHERE l.id = ${SQL_LICEO_DE_ESTUDIANTE}), e.centro_educativo) AS matricula
       FROM public.estudiante e
      WHERE estado = 'activo'
      ORDER BY nombre ASC
      LIMIT 200`,
    [],
  );

  return { docentes, estudiantes };
}

/**
 * Impacto del programa: visitas y estudiantes alcanzados por mes (últimos 6, con
 * los meses sin visitas en cero) y por liceo. Las borradoras no cuentan. El mes
 * se corta en hora de La Vega, igual que «hoy» en el resto del sistema.
 */
export async function reporteImpactoHabitudes(): Promise<{
  porMes: ImpactoMensual[];
  porLiceo: ImpactoPorLiceo[];
  porProfesor: EvidenciaPorProfesor[];
  evidencias: EvidenciaDeReporte[];
}> {
  const [porMes, porLiceo, evidencias] = await Promise.all([
    consultar<ImpactoMensual>(
      `SELECT to_char(m.mes, 'YYYY-MM') AS mes,
              count(v.id)::int AS visitas,
              coalesce(sum(v.estudiantes_impactados), 0)::int AS estudiantes
         FROM generate_series(
                date_trunc('month', (now() AT TIME ZONE 'America/Santo_Domingo')::date) - interval '5 months',
                date_trunc('month', (now() AT TIME ZONE 'America/Santo_Domingo')::date),
                interval '1 month') AS m(mes)
         LEFT JOIN public.habitudes_visita_evidencia v
                ON date_trunc('month', v.fecha_visita) = m.mes AND v.estado <> 'borrador'
        GROUP BY m.mes
        ORDER BY m.mes`,
    ),
    consultar<ImpactoPorLiceo>(
      `SELECT l.nombre AS liceo,
              count(v.id)::int AS visitas,
              coalesce(sum(v.estudiantes_impactados), 0)::int AS estudiantes
         FROM public.habitudes_liceo l
         JOIN public.habitudes_visita_evidencia v ON v.liceo_id = l.id AND v.estado <> 'borrador'
        GROUP BY l.id, l.nombre
        ORDER BY visitas DESC, estudiantes DESC
        LIMIT 10`,
    ),
    // Los mismos 6 meses que la tabla por mes, para que las cuentas cuadren entre sí.
    consultar<EvidenciaDeReporte>(
      `SELECT v.id, v.facilitador_id AS profesor_id, u.nombre AS profesor, l.nombre AS liceo, v.fecha_visita::text AS fecha,
              v.estudiantes_impactados AS estudiantes, coalesce(cardinality(v.fotos_urls), 0)::int AS fotos, v.en_liceo, v.distancia_m
         FROM public.habitudes_visita_evidencia v
         JOIN public.habitudes_liceo l ON l.id = v.liceo_id
         JOIN public.usuario u ON u.id = v.facilitador_id
        WHERE v.estado <> 'borrador'
          AND v.fecha_visita >= date_trunc('month', (now() AT TIME ZONE 'America/Santo_Domingo')::date) - interval '5 months'
        ORDER BY v.fecha_visita DESC, v.creado_en DESC`,
    ),
  ]);

  return { porMes, porLiceo, porProfesor: evidenciaPorProfesor(evidencias), evidencias };
}

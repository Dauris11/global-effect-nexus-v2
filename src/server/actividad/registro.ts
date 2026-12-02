import { consultar, consultarUna } from "@/lib/db";
import {
  formatearDetalleEvento,
  type ModoRegistroActividad,
  type PeriodoActividad,
  type PestanaRegistro,
} from "@/lib/registro-actividad";

const ZONA = "America/Santo_Domingo";
const CLINICAS = ["cita_psicologia", "nota_psicologica", "perfil_psicologico"];
export const POR_PAGINA_REGISTRO = 40;

export type FiltroRegistroActividad = {
  periodo: PeriodoActividad;
  pestana: PestanaRegistro;
  q?: string | null;
  usuarioId?: string | null;
  accion?: string | null;
  entidad?: string | null;
  desde?: string | null;
  hasta?: string | null;
  pagina?: number;
};

export type EventoRegistroActividad = {
  id: string;
  cuando: string;
  usuarioId: string | null;
  actorNombre: string | null;
  actorEmail: string | null;
  actorRol: string | null;
  accion: string;
  entidad: string;
  detalle: string;
  canal: "panel" | "portales" | "contabilidad";
  reservado: boolean;
};

export type ResumenRegistroActividad = {
  b1_24h: number;
  b1_7d: number;
  b1_total: number;
  b2_24h: number;
  b2_7d: number;
  b2_total: number;
  cadenaIntegra: boolean | null;
};

export type UsuarioActivoActividad = {
  id: string;
  nombre: string;
  email: string;
  rol: string;
  ultimoAcceso: string;
  minutos: number;
  eventosPeriodo: number;
};

export type DatosGraficosActividad = {
  porDia: { etiqueta: string; valor: number }[];
  porHora: { etiqueta: string; valor: number }[];
  porEntidad: { nombre: string; valor: number }[];
  porUsuario: { nombre: string; valor: number }[];
};

export type OpcionesFiltroActividad = {
  usuarios: { id: string; nombre: string; email: string }[];
  acciones: string[];
  entidades: string[];
};

export type RespuestaRegistroActividad = {
  resumen: ResumenRegistroActividad;
  eventos: EventoRegistroActividad[];
  total: number;
  totalPaginas: number;
  pagina: number;
  conectados: UsuarioActivoActividad[];
  graficos: DatosGraficosActividad;
  filtros: OpcionesFiltroActividad;
};

const FUENTE_GENERAL = `
  SELECT a.id::text AS id,
         a.created_at AS cuando,
         a.usuario_id,
         u.nombre::text AS actor_nombre,
         u.email::text AS actor_email,
         ro.nombre::text AS actor_rol,
         a.accion::text AS accion,
         a.entidad::text AS entidad,
         CASE WHEN a.entidad = ANY($1::text[]) THEN NULL ELSE a.datos END AS datos,
         NULL::jsonb AS antes,
         NULL::jsonb AS despues,
         NULL::text[] AS campos_cambiados,
         NULL::text AS motivo,
         (a.entidad = ANY($1::text[])) AS reservado,
         CASE
           WHEN a.accion LIKE 'sesion.%'
             OR ro.nombre IN ('estudiante', 'docente', 'habitudes', 'dir_habitudes', 'chofer')
             OR a.entidad IN ('entrega', 'prematricula', 'inscripcion_360', 'asistencia_360', 'visita_liceo', 'evidencia_liceo')
           THEN 'portales'::text
           ELSE 'panel'::text
         END AS canal
    FROM public.audit_log a
    LEFT JOIN public.usuario u ON u.id = a.usuario_id
    LEFT JOIN public.rol ro ON ro.id = u.rol_id
  UNION ALL
  SELECT b.id::text AS id,
         b.ocurrido_en AS cuando,
         b.usuario_id,
         b.usuario_nombre::text AS actor_nombre,
         b.usuario_email::text AS actor_email,
         b.usuario_rol::text AS actor_rol,
         ('contabilidad.' || b.accion)::text AS accion,
         replace(b.tabla, 'contabilidad.', '')::text AS entidad,
         NULL::jsonb AS datos,
         b.antes,
         b.despues,
         b.campos_cambiados,
         b.motivo,
         false AS reservado,
         'panel'::text AS canal
    FROM contabilidad.bitacora b
  UNION ALL
  SELECT x.id::text AS id,
         x.created_at AS cuando,
         x.usuario_id,
         u.nombre::text AS actor_nombre,
         u.email::text AS actor_email,
         ro.nombre::text AS actor_rol,
         ('asistente.' || x.herramienta || '.' || x.estado)::text AS accion,
         coalesce(x.entidad_tipo, 'asistente_ia')::text AS entidad,
         jsonb_build_object('herramienta', x.herramienta, 'estado', x.estado) AS datos,
         NULL::jsonb AS antes,
         NULL::jsonb AS despues,
         NULL::text[] AS campos_cambiados,
         NULL::text AS motivo,
         false AS reservado,
         CASE
           WHEN ro.nombre IN ('estudiante', 'docente', 'habitudes', 'dir_habitudes', 'chofer')
           THEN 'portales'::text
           ELSE 'panel'::text
         END AS canal
    FROM public.ai_accion x
    LEFT JOIN public.usuario u ON u.id = x.usuario_id
    LEFT JOIN public.rol ro ON ro.id = u.rol_id
   WHERE x.estado IN ('ejecutada', 'rechazada', 'fallida')
  UNION ALL
  SELECT h.id::text AS id,
         h.created_at AS cuando,
         h.usuario_id,
         u.nombre::text AS actor_nombre,
         u.email::text AS actor_email,
         ro.nombre::text AS actor_rol,
         ('inventario.' || h.accion)::text AS accion,
         'inventario_activo'::text AS entidad,
         jsonb_build_object('ubicacion', h.ubicacion_nueva, 'estado', h.estado_nuevo) AS datos,
         NULL::jsonb AS antes,
         NULL::jsonb AS despues,
         NULL::text[] AS campos_cambiados,
         h.notas::text AS motivo,
         false AS reservado,
         'panel'::text AS canal
    FROM public.inventario_historial h
    LEFT JOIN public.usuario u ON u.id = h.usuario_id
    LEFT JOIN public.rol ro ON ro.id = u.rol_id
`;

const FUENTE_CONTABILIDAD = `
  SELECT b.id::text AS id,
         b.ocurrido_en AS cuando,
         b.usuario_id,
         b.usuario_nombre::text AS actor_nombre,
         b.usuario_email::text AS actor_email,
         b.usuario_rol::text AS actor_rol,
         b.accion::text AS accion,
         replace(b.tabla, 'contabilidad.', '')::text AS entidad,
         NULL::jsonb AS datos,
         b.antes,
         b.despues,
         b.campos_cambiados,
         b.motivo,
         false AS reservado,
         'contabilidad'::text AS canal
    FROM contabilidad.bitacora b
`;

const TABLAS_TESORERIA = [
  "recibo",
  "factura_proveedor",
  "pago_cxp",
  "arqueo_caja",
  "caja",
  "extracto_bancario",
  "extracto_linea",
  "conciliacion_bancaria",
  "conciliacion_partida",
  "movimiento_bancario",
  "cuenta_bancaria",
  "tasareal_actualizacion",
];

const TABLAS_LIBROS = [
  "asiento",
  "asiento_linea",
  "cierre_mensual",
  "cierre_anual",
  "snapshot_financiero",
  "periodo_contable",
  "presupuesto",
];

function inicioDePeriodoSql(periodo: PeriodoActividad): string | null {
  switch (periodo) {
    case "hoy":
      return `((now() AT TIME ZONE '${ZONA}')::date AT TIME ZONE '${ZONA}')`;
    case "7d":
      return `(((now() AT TIME ZONE '${ZONA}')::date - 6) AT TIME ZONE '${ZONA}')`;
    case "30d":
      return `(((now() AT TIME ZONE '${ZONA}')::date - 29) AT TIME ZONE '${ZONA}')`;
    case "90d":
      return `(((now() AT TIME ZONE '${ZONA}')::date - 89) AT TIME ZONE '${ZONA}')`;
    case "12m":
      return `(((now() AT TIME ZONE '${ZONA}')::date - 364) AT TIME ZONE '${ZONA}')`;
    case "todo":
      return null;
  }
}

type FilaCruda = {
  id: string;
  cuando: Date;
  usuario_id: string | null;
  actor_nombre: string | null;
  actor_email: string | null;
  actor_rol: string | null;
  accion: string;
  entidad: string;
  datos: Record<string, unknown> | null;
  antes: Record<string, unknown> | null;
  despues: Record<string, unknown> | null;
  campos_cambiados: string[] | null;
  motivo: string | null;
  reservado: boolean;
  canal: "panel" | "portales" | "contabilidad";
};

function formatearFila(f: FilaCruda): EventoRegistroActividad {
  return {
    id: f.id,
    cuando: f.cuando.toISOString(),
    usuarioId: f.usuario_id,
    actorNombre: f.actor_nombre,
    actorEmail: f.actor_email,
    actorRol: f.actor_rol,
    accion: f.accion,
    entidad: f.entidad,
    detalle: formatearDetalleEvento({
      datos: f.datos,
      antes: f.antes,
      despues: f.despues,
      camposCambiados: f.campos_cambiados,
      motivo: f.motivo,
      reservado: f.reservado,
    }),
    canal: f.canal,
    reservado: f.reservado,
  };
}

function construirCondiciones(
  modo: ModoRegistroActividad,
  filtro: FiltroRegistroActividad,
  baseIndex: number,
) {
  const params: unknown[] = [];
  const clauses: string[] = ["TRUE"];
  const next = (val: unknown) => {
    params.push(val);
    return `$${baseIndex + params.length}`;
  };

  const inicioSql = inicioDePeriodoSql(filtro.periodo);
  if (inicioSql) {
    clauses.push(`e.cuando >= ${inicioSql}`);
  }

  if (filtro.desde) {
    const p = next(filtro.desde);
    clauses.push(`e.cuando >= (${p}::date AT TIME ZONE '${ZONA}')`);
  }
  if (filtro.hasta) {
    const p = next(filtro.hasta);
    clauses.push(`e.cuando < ((${p}::date + 1) AT TIME ZONE '${ZONA}')`);
  }
  if (filtro.usuarioId) {
    const p = next(filtro.usuarioId);
    clauses.push(`e.usuario_id = ${p}::uuid`);
  }
  if (filtro.accion) {
    const p = next(filtro.accion);
    clauses.push(`e.accion = ${p}`);
  }
  if (filtro.entidad) {
    const p = next(filtro.entidad);
    clauses.push(`e.entidad = ${p}`);
  }
  if (filtro.q?.trim()) {
    const p = next(filtro.q.trim());
    clauses.push(`(
      coalesce(e.actor_nombre, '') ILIKE '%' || ${p} || '%'
      OR coalesce(e.actor_email, '') ILIKE '%' || ${p} || '%'
      OR e.accion ILIKE '%' || ${p} || '%'
      OR e.entidad ILIKE '%' || ${p} || '%'
      OR coalesce(e.motivo, '') ILIKE '%' || ${p} || '%'
      OR (NOT e.reservado AND (
        coalesce(e.datos::text, '') ILIKE '%' || ${p} || '%'
        OR coalesce(e.despues::text, '') ILIKE '%' || ${p} || '%'
      ))
    )`);
  }

  if (filtro.pestana === "accesos") {
    if (modo === "general") {
      clauses.push(`e.canal = 'portales'`);
    } else {
      clauses.push(`e.accion IN ('exportar', 'ver_nomina', 'leer', 'cerrar_periodo', 'reabrir_periodo', 'login')`);
    }
  }

  return { whereSql: clauses.join(" AND "), params };
}

async function obtenerResumen(modo: ModoRegistroActividad): Promise<ResumenRegistroActividad> {
  if (modo === "general") {
    const fila = await consultarUna<{
      b1_24h: number;
      b1_7d: number;
      b1_total: number;
      b2_24h: number;
      b2_7d: number;
      b2_total: number;
    }>(
      `WITH e AS (${FUENTE_GENERAL})
       SELECT count(*) FILTER (WHERE canal = 'panel' AND cuando >= now() - interval '24 hours')::int AS b1_24h,
              count(*) FILTER (WHERE canal = 'panel' AND cuando >= (((now() AT TIME ZONE '${ZONA}')::date - 6) AT TIME ZONE '${ZONA}'))::int AS b1_7d,
              count(*) FILTER (WHERE canal = 'panel')::int AS b1_total,
              count(*) FILTER (WHERE canal = 'portales' AND cuando >= now() - interval '24 hours')::int AS b2_24h,
              count(*) FILTER (WHERE canal = 'portales' AND cuando >= (((now() AT TIME ZONE '${ZONA}')::date - 6) AT TIME ZONE '${ZONA}'))::int AS b2_7d,
              count(*) FILTER (WHERE canal = 'portales')::int AS b2_total
         FROM e`,
      [CLINICAS],
    );
    return {
      b1_24h: fila?.b1_24h ?? 0,
      b1_7d: fila?.b1_7d ?? 0,
      b1_total: fila?.b1_total ?? 0,
      b2_24h: fila?.b2_24h ?? 0,
      b2_7d: fila?.b2_7d ?? 0,
      b2_total: fila?.b2_total ?? 0,
      cadenaIntegra: null,
    };
  }

  const [fila, cadena] = await Promise.all([
    consultarUna<{
      b1_24h: number;
      b1_7d: number;
      b1_total: number;
      b2_24h: number;
      b2_7d: number;
      b2_total: number;
    }>(
      `WITH e AS (${FUENTE_CONTABILIDAD})
       SELECT count(*) FILTER (WHERE cuando >= now() - interval '24 hours')::int AS b1_24h,
              count(*) FILTER (WHERE cuando >= (((now() AT TIME ZONE '${ZONA}')::date - 6) AT TIME ZONE '${ZONA}'))::int AS b1_7d,
              count(*)::int AS b1_total,
              count(*) FILTER (WHERE entidad = ANY($1::text[]) AND cuando >= (((now() AT TIME ZONE '${ZONA}')::date - 6) AT TIME ZONE '${ZONA}'))::int AS b2_24h,
              count(*) FILTER (WHERE accion IN ('exportar', 'ver_nomina', 'leer') AND cuando >= (((now() AT TIME ZONE '${ZONA}')::date - 29) AT TIME ZONE '${ZONA}'))::int AS b2_7d,
              count(*) FILTER (WHERE entidad = ANY($2::text[]))::int AS b2_total
         FROM e`,
      [TABLAS_TESORERIA, TABLAS_LIBROS],
    ),
    consultarUna<{ fallas: number }>(
      `SELECT count(*)::int AS fallas FROM contabilidad.verificar_bitacora(now() - interval '90 days', now())`,
    ).catch(() => null),
  ]);

  return {
    b1_24h: fila?.b1_24h ?? 0,
    b1_7d: fila?.b1_7d ?? 0,
    b1_total: fila?.b1_total ?? 0,
    b2_24h: fila?.b2_24h ?? 0,
    b2_7d: fila?.b2_7d ?? 0,
    b2_total: fila?.b2_total ?? 0,
    cadenaIntegra: cadena ? cadena.fallas === 0 : null,
  };
}

async function obtenerOpcionesFiltro(modo: ModoRegistroActividad): Promise<OpcionesFiltroActividad> {
  const fuente = modo === "general" ? FUENTE_GENERAL : FUENTE_CONTABILIDAD;
  const baseParams = modo === "general" ? [CLINICAS] : [];

  const [usuarios, acciones, entidades] = await Promise.all([
    consultar<{ id: string; nombre: string; email: string }>(
      `WITH e AS (${fuente})
       SELECT DISTINCT e.usuario_id AS id,
              coalesce(e.actor_nombre, e.actor_email, '—') AS nombre,
              coalesce(e.actor_email, '') AS email
         FROM e
        WHERE e.usuario_id IS NOT NULL
        ORDER BY nombre LIMIT 200`,
      baseParams,
    ),
    consultar<{ valor: string }>(
      `WITH e AS (${fuente})
       SELECT DISTINCT e.accion AS valor FROM e ORDER BY e.accion LIMIT 200`,
      baseParams,
    ),
    consultar<{ valor: string }>(
      `WITH e AS (${fuente})
       SELECT DISTINCT e.entidad AS valor FROM e ORDER BY e.entidad LIMIT 200`,
      baseParams,
    ),
  ]);

  return {
    usuarios,
    acciones: acciones.map((a) => a.valor),
    entidades: entidades.map((e) => e.valor),
  };
}

async function obtenerConectados(
  modo: ModoRegistroActividad,
  filtro: FiltroRegistroActividad,
): Promise<UsuarioActivoActividad[]> {
  const inicio = inicioDePeriodoSql(filtro.periodo) ?? `(((now() AT TIME ZONE '${ZONA}')::date - 29) AT TIME ZONE '${ZONA}')`;

  if (modo === "contabilidad") {
    const filas = await consultar<{
      id: string;
      nombre: string;
      email: string;
      rol: string;
      ultimo_acceso: Date;
      minutos: number;
      eventos_periodo: number;
    }>(
      `SELECT u.id, u.nombre, u.email::text, ro.nombre AS rol,
              coalesce(u.ultimo_acceso, u.created_at) AS ultimo_acceso,
              greatest(0, (extract(epoch FROM now() - coalesce(u.ultimo_acceso, u.created_at)) / 60))::int AS minutos,
              count(b.id)::int AS eventos_periodo
         FROM public.usuario u
         JOIN public.rol ro ON ro.id = u.rol_id
         LEFT JOIN contabilidad.bitacora b ON b.usuario_id = u.id AND b.ocurrido_en >= ${inicio}
        WHERE u.activo AND ro.nombre IN ('contabilidad', 'owner', 'developer')
        GROUP BY u.id, u.nombre, u.email, ro.nombre, u.ultimo_acceso, u.created_at
        ORDER BY coalesce(u.ultimo_acceso, u.created_at) DESC
        LIMIT 25`,
    );
    return filas.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      email: f.email,
      rol: f.rol,
      ultimoAcceso: f.ultimo_acceso.toISOString(),
      minutos: f.minutos,
      eventosPeriodo: f.eventos_periodo,
    }));
  }

  const filas = await consultar<{
    id: string;
    nombre: string;
    email: string;
    rol: string;
    ultimo_acceso: Date;
    minutos: number;
    eventos_periodo: number;
  }>(
    `WITH e AS (${FUENTE_GENERAL})
     SELECT u.id, u.nombre, u.email::text, ro.nombre AS rol,
            u.ultimo_acceso,
            greatest(0, (extract(epoch FROM now() - u.ultimo_acceso) / 60))::int AS minutos,
            count(e.id)::int AS eventos_periodo
       FROM public.usuario u
       JOIN public.rol ro ON ro.id = u.rol_id
       LEFT JOIN e ON e.usuario_id = u.id AND e.cuando >= ${inicio}
      WHERE u.activo AND u.ultimo_acceso IS NOT NULL
      GROUP BY u.id, u.nombre, u.email, ro.nombre, u.ultimo_acceso
      ORDER BY u.ultimo_acceso DESC
      LIMIT 25`,
    [CLINICAS],
  );
  return filas.map((f) => ({
    id: f.id,
    nombre: f.nombre,
    email: f.email,
    rol: f.rol,
    ultimoAcceso: f.ultimo_acceso.toISOString(),
    minutos: f.minutos,
    eventosPeriodo: f.eventos_periodo,
  }));
}

async function obtenerGraficos(
  modo: ModoRegistroActividad,
  filtro: FiltroRegistroActividad,
): Promise<DatosGraficosActividad> {
  const fuente = modo === "general" ? FUENTE_GENERAL : FUENTE_CONTABILIDAD;
  const baseParams = modo === "general" ? [CLINICAS] : [];
  const { whereSql, params } = construirCondiciones(modo, { ...filtro, pestana: "acciones" }, baseParams.length);
  const allParams = [...baseParams, ...params];
  const diasSerie = filtro.periodo === "hoy" ? 1 : filtro.periodo === "7d" ? 7 : 30;

  const [porDia, porHora, porEntidad, porUsuario] = await Promise.all([
    consultar<{ dia: string; valor: number }>(
      `WITH e AS (${fuente}),
            r AS (
              SELECT generate_series(
                (now() AT TIME ZONE '${ZONA}')::date - (${diasSerie} - 1),
                (now() AT TIME ZONE '${ZONA}')::date,
                '1 day'
              )::date AS d
            )
       SELECT r.d::text AS dia, count(e.id)::int AS valor
         FROM r
         LEFT JOIN e ON (e.cuando AT TIME ZONE '${ZONA}')::date = r.d AND ${whereSql}
        GROUP BY r.d
        ORDER BY r.d`,
      allParams,
    ),
    consultar<{ hora: number; valor: number }>(
      `WITH e AS (${fuente})
       SELECT h AS hora, count(e.id)::int AS valor
         FROM generate_series(0, 23) h
         LEFT JOIN e ON extract(hour FROM e.cuando AT TIME ZONE '${ZONA}')::int = h AND ${whereSql}
        GROUP BY h
        ORDER BY h`,
      allParams,
    ),
    consultar<{ nombre: string; valor: number }>(
      `WITH e AS (${fuente})
       SELECT e.entidad AS nombre, count(*)::int AS valor
         FROM e
        WHERE ${whereSql}
        GROUP BY e.entidad
        ORDER BY valor DESC
        LIMIT 10`,
      allParams,
    ),
    consultar<{ nombre: string; valor: number }>(
      `WITH e AS (${fuente})
       SELECT coalesce(e.actor_nombre, e.actor_email, 'Sistema') AS nombre, count(*)::int AS valor
         FROM e
        WHERE ${whereSql}
        GROUP BY coalesce(e.actor_nombre, e.actor_email, 'Sistema')
        ORDER BY valor DESC
        LIMIT 10`,
      allParams,
    ),
  ]);

  return {
    porDia: porDia.map((d) => ({ etiqueta: d.dia.slice(5), valor: d.valor })),
    porHora: porHora.map((h) => ({ etiqueta: `${String(h.hora).padStart(2, "0")}h`, valor: h.valor })),
    porEntidad,
    porUsuario,
  };
}

export async function consultarRegistroActividad(
  modo: ModoRegistroActividad,
  filtro: FiltroRegistroActividad,
): Promise<RespuestaRegistroActividad> {
  const fuente = modo === "general" ? FUENTE_GENERAL : FUENTE_CONTABILIDAD;
  const baseParams = modo === "general" ? [CLINICAS] : [];
  const { whereSql, params } = construirCondiciones(modo, filtro, baseParams.length);
  const allParams = [...baseParams, ...params];
  const pagina = Math.max(1, Math.trunc(filtro.pagina ?? 1));
  const pLimit = `$${allParams.length + 1}`;
  const pOffset = `$${allParams.length + 2}`;

  const [resumen, filtros, filas, totalRow, conectados, graficos] = await Promise.all([
    obtenerResumen(modo),
    obtenerOpcionesFiltro(modo),
    consultar<FilaCruda>(
      `WITH e AS (${fuente})
       SELECT e.id, e.cuando, e.usuario_id, e.actor_nombre, e.actor_email, e.actor_rol,
              e.accion, e.entidad, e.datos, e.antes, e.despues, e.campos_cambiados, e.motivo,
              e.reservado, e.canal
         FROM e
        WHERE ${whereSql}
        ORDER BY e.cuando DESC
        LIMIT ${pLimit} OFFSET ${pOffset}`,
      [...allParams, POR_PAGINA_REGISTRO, (pagina - 1) * POR_PAGINA_REGISTRO],
    ),
    consultarUna<{ total: number }>(
      `WITH e AS (${fuente})
       SELECT count(*)::int AS total FROM e WHERE ${whereSql}`,
      allParams,
    ),
    filtro.pestana === "accesos" ? obtenerConectados(modo, filtro) : Promise.resolve([]),
    filtro.pestana === "graficos"
      ? obtenerGraficos(modo, filtro)
      : Promise.resolve({ porDia: [], porHora: [], porEntidad: [], porUsuario: [] }),
  ]);

  const total = totalRow?.total ?? 0;

  return {
    resumen,
    eventos: filas.map(formatearFila),
    total,
    totalPaginas: Math.max(1, Math.ceil(total / POR_PAGINA_REGISTRO)),
    pagina,
    conectados,
    graficos,
    filtros,
  };
}

export async function eventosParaExportar(
  modo: ModoRegistroActividad,
  filtro: FiltroRegistroActividad,
  limite = 10_000,
): Promise<EventoRegistroActividad[]> {
  const fuente = modo === "general" ? FUENTE_GENERAL : FUENTE_CONTABILIDAD;
  const baseParams = modo === "general" ? [CLINICAS] : [];
  const { whereSql, params } = construirCondiciones(modo, filtro, baseParams.length);
  const allParams = [...baseParams, ...params];
  const pLimit = `$${allParams.length + 1}`;

  const filas = await consultar<FilaCruda>(
    `WITH e AS (${fuente})
     SELECT e.id, e.cuando, e.usuario_id, e.actor_nombre, e.actor_email, e.actor_rol,
            e.accion, e.entidad, e.datos, e.antes, e.despues, e.campos_cambiados, e.motivo,
            e.reservado, e.canal
       FROM e
      WHERE ${whereSql}
      ORDER BY e.cuando DESC
      LIMIT ${pLimit}`,
    [...allParams, limite],
  );

  return filas.map(formatearFila);
}

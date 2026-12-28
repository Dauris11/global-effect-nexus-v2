import type { PoolClient } from "pg";
import { cache } from "react";

import { obtenerUsuarioActual } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { veDineroPatrocinio } from "@/lib/dinero-patrocinio";
import { usuarioTienePermiso, type UsuarioConPermisos } from "@/lib/rbac";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import { fotoDeEstudiante, fotoDeUsuario } from "@/server/personas/foto";
import {
  accionesPermitidas,
  type AccionSolicitud,
  type DiaSemanaPasaje,
  type EstadoSolicitud,
  type PeriodoPasaje,
  REGLAS,
  TIPOS_SOLICITUD,
} from "@/lib/solicitudes";
import { nombreDistinguible } from "@/server/estudiantes/homonimos";
import { SQL_CANDIDATO_VISIBLE } from "@/server/habitudes/reclutamiento-nucleo";

/**
 * Lectura de solicitudes (migración 0031).
 *
 * Dos preguntas y nada más: "¿qué espera algo de mí?" (la bandeja de quien
 * revisa) y "¿cómo va lo que pedí?" (el solicitante, sea estudiante o
 * personal). No hay un listado general de todas las solicitudes del sistema: lo
 * cerrado se consulta por quien lo pidió o lo resolvió, no por curiosidad.
 *
 * Las acciones posibles se calculan aquí, con `accionesPermitidas`, y viajan con
 * cada fila. La pantalla no decide qué botón pinta: pinta los que el servidor
 * ya calculó con la misma regla que comprobará al recibir el clic.
 */

export type PasoSolicitud = {
  id: string;
  estado_anterior: string | null;
  estado_nuevo: string;
  comentario: string | null;
  usuario: string | null;
  /** URL de la foto de quien dio el paso; `null` → avatar por defecto. */
  usuario_foto: string | null;
  creado: string;
};

/** Datos visibles de la cotización; el archivo se baja por su ruta protegida. */
export type CotizacionSolicitud = {
  nombre: string;
  formato: string;
};

export type FilaSolicitud = {
  id: string;
  folio: number;
  tipo: string;
  estado: string;
  titulo: string;
  detalle: string | null;
  solicitante_id: string | null;
  solicitante: string | null;
  /** URLs ya armadas (no rutas del bucket); `null` → avatar por defecto. */
  solicitante_foto: string | null;
  estudiante_id: string | null;
  estudiante: string | null;
  estudiante_foto: string | null;
  monto: number | null;
  moneda: "DOP" | "USD";
  fecha_requerida: string | null;
  hora_preferida: string | null;
  requiere_direccion: boolean;
  aprobo_primer_nivel: string | null;
  responsable: string | null;
  responsable_foto: string | null;
  respuesta: string | null;
  creada: string;
  resuelta_en: string | null;
  tipo_material_id: string | null;
  tipo_material: string | null;
  proveedor_id: string | null;
  proveedor_catalogo: string | null;
  lugar_pasaje_id: string | null;
  lugar_pasaje: string | null;
  lugar_pasaje_otro: boolean;
  motivo_pasaje: string | null;
  periodo_pasaje: PeriodoPasaje | null;
  dias_pasaje: DiaSemanaPasaje[] | null;
  proposito_otro: string | null;
  proveedor_nombre: string | null;
  proveedor_rnc: string | null;
  pasos: PasoSolicitud[];
  /** Compras (0070) y solicitudes dinámicas con cotización adjunta (0144). */
  cotizacion: CotizacionSolicitud | null;
  /** Lo que quien mira puede hacer ahora mismo. Vacío si nada. */
  acciones: AccionSolicitud[];
};

/**
 * La persona con sus permisos de sesión. Con solo `{ id, rol }` las reglas
 * caían al reparto de fábrica y no a `rol_permiso` + `usuario_permiso`.
 */
type ConPermisos = UsuarioConPermisos & { id: string };

type FilaBase = Omit<FilaSolicitud, "pasos" | "acciones" | "cotizacion"> & {
  cotizacion_nombre: string | null;
  cotizacion_formato: string | null;
};

/**
 * Quién dio el primer visto bueno de lo que está en dirección. Dirección no
 * puede ser la misma persona cuando existe otro director activo que pueda dar
 * el segundo visto bueno; si en la Fundación solo hay un director activo
 * (distinto del solicitante), devuelve NULL para no dejar la solicitud
 * atascada en `pendiente_direccion`.
 */
const APROBO_PRIMER_NIVEL = `(SELECT p.usuario_id
     FROM solicitud_paso p
    WHERE p.solicitud_id = s.id
      AND p.estado_nuevo = 'pendiente_direccion'
      AND EXISTS (
            SELECT 1
              FROM usuario ud
              JOIN permiso pe ON pe.codigo = 'solicitudes.direccion'
             WHERE ud.activo
               AND ud.id IS DISTINCT FROM s.solicitante_id
               AND ud.id IS DISTINCT FROM p.usuario_id
               AND coalesce(
                     (SELECT up.concedido
                        FROM usuario_permiso up
                       WHERE up.usuario_id = ud.id
                         AND up.permiso_id = pe.id),
                     EXISTS (
                       SELECT 1
                         FROM rol_permiso rp
                        WHERE rp.rol_id = ud.rol_id
                          AND rp.permiso_id = pe.id
                     )
                   )
          )
    ORDER BY p.created_at DESC
    LIMIT 1) AS aprobo_primer_nivel`;

const COLUMNAS = `
  s.id,
  s.folio::int AS folio,
  s.tipo,
  s.estado,
  s.titulo,
  s.detalle,
  s.solicitante_id,
  so.nombre AS solicitante,
  ${fotoDeUsuario("so")} AS solicitante_foto,
  s.estudiante_id,
  e.nombre AS estudiante,
  ${fotoDeEstudiante("e")} AS estudiante_foto,
  s.monto::float8 AS monto,
  COALESCE(s.moneda, 'USD') AS moneda,
  to_char(s.fecha_requerida, 'YYYY-MM-DD') AS fecha_requerida,
  s.hora_preferida,
  s.requiere_direccion,
  ${APROBO_PRIMER_NIVEL},
  re.nombre AS responsable,
  ${fotoDeUsuario("re")} AS responsable_foto,
  s.respuesta,
  s.created_at::text AS creada,
  s.resuelta_en::text AS resuelta_en,
  s.tipo_material_id,
  tm.nombre AS tipo_material,
  s.proveedor_id,
  pr.nombre AS proveedor_catalogo,
  s.lugar_pasaje_id,
  lp.nombre AS lugar_pasaje,
  COALESCE(s.lugar_pasaje_otro, FALSE) AS lugar_pasaje_otro,
  s.motivo_pasaje,
  s.periodo_pasaje,
  s.dias_pasaje,
  s.proposito_otro,
  s.proveedor_nombre,
  s.proveedor_rnc,
  ad.nombre AS cotizacion_nombre,
  ad.formato AS cotizacion_formato`;

const ORIGEN = `
  FROM solicitud s
  LEFT JOIN usuario so               ON so.id = s.solicitante_id
  LEFT JOIN usuario re               ON re.id = s.responsable_id
  LEFT JOIN estudiante e             ON e.id  = s.estudiante_id
  LEFT JOIN public.tipo_material tm  ON tm.id = s.tipo_material_id
  LEFT JOIN contabilidad.proveedor pr ON pr.id = s.proveedor_id
  LEFT JOIN public.lugar_pasaje lp   ON lp.id = s.lugar_pasaje_id
  LEFT JOIN solicitud_adjunto ad     ON ad.solicitud_id = s.id`;

/** La línea de tiempo de varias solicitudes en una sola consulta. */
async function conPasos(
  filas: FilaBase[],
  usuario: ConPermisos,
): Promise<FilaSolicitud[]> {
  if (filas.length === 0) return [];

  const pasos = await consultar<PasoSolicitud & { solicitud_id: string }>(
    `SELECT p.id,
            p.solicitud_id,
            p.estado_anterior,
            p.estado_nuevo,
            p.comentario,
            u.nombre AS usuario,
            ${fotoDeUsuario("u")} AS usuario_foto,
            p.created_at::text AS creado
       FROM solicitud_paso p
       LEFT JOIN usuario u ON u.id = p.usuario_id
      WHERE p.solicitud_id = ANY($1::uuid[])
      ORDER BY p.created_at`,
    [filas.map((fila) => fila.id)],
  );

  const conCifras = veDineroPatrocinio(usuario);

  return filas.map(({ cotizacion_nombre, cotizacion_formato, ...fila }) => ({
    ...fila,
    // De cuánto es una beca es dinero de patrocinio: sin verlo, solo sabe la cifra quien la escribió.
    monto: fila.tipo === "beca" && !conCifras && fila.solicitante_id !== usuario.id ? null : fila.monto,
    dias_pasaje: Array.isArray(fila.dias_pasaje) ? fila.dias_pasaje : null,
    solicitante_foto: urlDeAvatar(fila.solicitante_foto),
    estudiante_foto: urlDeAvatar(fila.estudiante_foto),
    responsable_foto: urlDeAvatar(fila.responsable_foto),
    pasos: pasos
      .filter((paso) => paso.solicitud_id === fila.id)
      .map((paso) => ({ ...paso, usuario_foto: urlDeAvatar(paso.usuario_foto) })),
    cotizacion:
      cotizacion_nombre && cotizacion_formato
        ? { nombre: cotizacion_nombre, formato: cotizacion_formato }
        : null,
    acciones: accionesPermitidas(fila, usuario),
  }));
}

/**
 * Lo que espera una decisión de esta persona.
 *
 * El SQL trae las abiertas de los tipos que su rol revisa, más las que están en
 * dirección si es dirección; el filtro fino —que no sea suya, que el estado
 * admita una acción— lo hace `accionesPermitidas`, que es la regla. Así no hay
 * dos versiones de "qué me toca": una en SQL y otra en TypeScript.
 */
export async function solicitudesPorAtender(
  usuario: ConPermisos,
  { incluirAprobadas = true }: { incluirAprobadas?: boolean } = {},
): Promise<FilaSolicitud[]> {
  // El contador del menú y el proveedor de Inicio la piden en la misma petición (hasta 200 filas con sus
  // pasos): se calcula una vez. Memo por clave porque cada llamada trae su propio objeto `usuario`.
  const memo = memoSolicitudes();
  const clave = `${usuario.id}:${usuario.rol}:${incluirAprobadas}`;
  let filas = memo.get(clave);
  if (!filas) {
    filas = calcularSolicitudesPorAtender(usuario, incluirAprobadas);
    memo.set(clave, filas);
  }
  return filas;
}

const memoSolicitudes = cache(() => new Map<string, Promise<FilaSolicitud[]>>());

async function calcularSolicitudesPorAtender(
  usuario: ConPermisos,
  incluirAprobadas: boolean,
): Promise<FilaSolicitud[]> {
  const tipos = TIPOS_SOLICITUD.filter((tipo) =>
    usuarioTienePermiso(usuario, REGLAS[tipo].revisa),
  );
  const dirige = usuarioTienePermiso(usuario, "solicitudes.direccion");

  if (tipos.length === 0 && !dirige) return [];

  const filas = await consultar<FilaBase>(
    `SELECT ${COLUMNAS}
       ${ORIGEN}
      WHERE (s.tipo = ANY($1::text[])
             AND s.estado IN ('solicitado', 'enviada', 'en_revision', 'aprobada'))
         OR ($2 AND s.estado = 'pendiente_direccion')
      ORDER BY s.created_at
      LIMIT 200`,
    [tipos, dirige],
  );

  const completas = await conPasos(filas, usuario);

  // Cancelar no es "atender": es lo único que puede hacer quien la pidió, y lo
  // hace desde "Mis solicitudes". Sin este filtro, lo propio se colaba en la
  // bandeja de quien también revisa ese tipo.
  const conAccion = completas.filter((fila) =>
    fila.acciones.some((accion) => accion !== "cancelar"),
  );

  // La bandeja de la pantalla separa «Por atender» (decidir) de «Por completar»
  // (ejecutar lo ya aprobado); el Inicio sigue pidiendo todo junto (por defecto).
  return incluirAprobadas ? conAccion : conAccion.filter((fila) => fila.estado !== "aprobada");
}

/**
 * Cuántas esperan una DECISIÓN de esta persona: la insignia del menú. Es el mismo número del chip
 * «Por atender» de Solicitudes; las aprobadas por completar tienen su propio chip y no se suman aquí
 * (antes la insignia decía 12 y el chip 7).
 */
export async function cuantasPorAtender(usuario: ConPermisos): Promise<number> {
  return (await solicitudesPorAtender(usuario, { incluirAprobadas: false })).length;
}

/** Lo que pidió esta persona, de lo más reciente a lo más viejo. */
export async function solicitudesDe(usuario: ConPermisos): Promise<FilaSolicitud[]> {
  const filas = await consultar<FilaBase>(
    `SELECT ${COLUMNAS}
       ${ORIGEN}
      WHERE s.solicitante_id = $1
      ORDER BY s.created_at DESC
      LIMIT 100`,
    [usuario.id],
  );

  return conPasos(filas, usuario);
}

/**
 * Lo que ya pasó por las manos de esta persona y está cerrado: el historial
 * de quien revisa. Sin él, una solicitud aprobada desaparece de la bandeja y
 * nadie puede volver a mirar qué se decidió.
 */
export async function resueltasPor(
  usuario: ConPermisos,
  limite = 30,
): Promise<FilaSolicitud[]> {
  const filas = await consultar<FilaBase>(
    `SELECT ${COLUMNAS}
       ${ORIGEN}
      WHERE s.estado IN ('rechazada', 'completada')
        AND EXISTS (SELECT 1 FROM solicitud_paso p
                     WHERE p.solicitud_id = s.id AND p.usuario_id = $1)
        AND s.solicitante_id IS DISTINCT FROM $1
      ORDER BY s.updated_at DESC
      LIMIT $2`,
    [usuario.id, limite],
  );

  return conPasos(filas, usuario);
}

/**
 * Solicitudes del área que esta persona revisa filtradas por un estado
 * concreto (p. ej. para que contabilidad o administración consulten todas las
 * aprobadas, rechazadas, en revisión o completadas de su ámbito).
 */
export async function solicitudesRevisionPorEstado(
  usuario: ConPermisos,
  estado: EstadoSolicitud,
  limite = 100,
): Promise<FilaSolicitud[]> {
  const tipos = TIPOS_SOLICITUD.filter((tipo) =>
    usuarioTienePermiso(usuario, REGLAS[tipo].revisa),
  );
  const dirige = usuarioTienePermiso(usuario, "solicitudes.direccion");

  if (tipos.length === 0 && !dirige) return [];

  const filas = await consultar<FilaBase>(
    `SELECT ${COLUMNAS}
       ${ORIGEN}
      WHERE s.estado = $1
        AND s.solicitante_id IS DISTINCT FROM $4
        AND (s.tipo = ANY($2::text[])
             OR ($3 AND (s.requiere_direccion OR s.estado = 'pendiente_direccion')))
      ORDER BY s.updated_at DESC
      LIMIT $5`,
    [estado, tipos, dirige, usuario.id, limite],
  );

  return conPasos(filas, usuario);
}

/**
 * Conteos para los chips de la bandeja, sin traer las filas.
 *
 * `revision` usa EXACTAMENTE el criterio de `solicitudesRevisionPorEstado` (tipos que
 * el rol revisa, dirección, y nunca lo que pidió la propia persona), agrupado por
 * estado: así el número del chip coincide con las filas que salen al pulsarlo y no
 * se amplía lo que cada rol puede ver. `propias` cuenta lo pedido por la persona.
 */
export async function conteosSolicitudes(usuario: ConPermisos): Promise<{
  revision: Partial<Record<EstadoSolicitud, number>>;
  propias: Partial<Record<EstadoSolicitud, number>>;
}> {
  const tipos = TIPOS_SOLICITUD.filter((tipo) =>
    usuarioTienePermiso(usuario, REGLAS[tipo].revisa),
  );
  const dirige = usuarioTienePermiso(usuario, "solicitudes.direccion");

  const [revision, propias] = await Promise.all([
    tipos.length === 0 && !dirige
      ? Promise.resolve([])
      : consultar<{ estado: EstadoSolicitud; n: number }>(
          `SELECT s.estado, count(*)::int AS n
             FROM solicitud s
            WHERE s.solicitante_id IS DISTINCT FROM $3
              AND (s.tipo = ANY($1::text[])
                   OR ($2 AND (s.requiere_direccion OR s.estado = 'pendiente_direccion')))
            GROUP BY s.estado`,
          [tipos, dirige, usuario.id],
        ),
    consultar<{ estado: EstadoSolicitud; n: number }>(
      `SELECT s.estado, count(*)::int AS n
         FROM solicitud s
        WHERE s.solicitante_id = $1
        GROUP BY s.estado`,
      [usuario.id],
    ),
  ]);

  const aMapa = (filas: { estado: EstadoSolicitud; n: number }[]) =>
    Object.fromEntries(filas.map((f) => [f.estado, f.n])) as Partial<
      Record<EstadoSolicitud, number>
    >;

  return { revision: aMapa(revision), propias: aMapa(propias) };
}

/** Una sola, con lo justo para que la acción decida. */
export async function solicitudParaFlujo(id: string) {
  return consultarUna<{
    id: string;
    folio: number;
    tipo: string;
    estado: string;
    titulo: string;
    solicitante_id: string | null;
    estudiante_id: string | null;
    requiere_direccion: boolean;
    aprobo_primer_nivel: string | null;
  }>(
    `SELECT s.id, s.folio::int AS folio, s.tipo, s.estado, s.titulo,
            s.solicitante_id, s.estudiante_id, s.requiere_direccion, ${APROBO_PRIMER_NIVEL}
       FROM solicitud s
      WHERE s.id = $1`,
    [id],
  );
}

/** La cotización de una solicitud, para decidir si se puede entregar el archivo. */
export async function cotizacionDeSolicitud(solicitudId: string) {
  return consultarUna<{
    ruta: string;
    nombre: string;
    solicitante_id: string | null;
  }>(
    `SELECT a.ruta, a.nombre, s.solicitante_id
       FROM solicitud_adjunto a
       JOIN solicitud s ON s.id = a.solicitud_id
      WHERE a.solicitud_id = $1`,
    [solicitudId],
  );
}

export type EstudianteOpcion = { id: string; nombre: string; estado: string };

/**
 * Estudiantes que se pueden nombrar en una solicitud interna.
 *
 * Con su estado, porque el formulario necesita los dos lados: el alta es para
 * candidatos del embudo y la beca para quien ya estudia.
 *
 * `soloEmbudo` es para quien no tiene `expedientes.leer` —Habitudes—: ese rol
 * solo conoce a sus candidatos, y la lista viaja entera al HTML aunque el
 * formulario la filtre después. Filtrar en el navegador no es control de
 * acceso; el recorte va aquí. «Sus candidatos» es la misma regla de Reclutamiento:
 * cada facilitador los suyos, la dirección todos.
 */
export async function estudiantesParaSolicitud(
  soloEmbudo: boolean,
  quien?: QuienPostula,
): Promise<EstudianteOpcion[]> {
  const persona = soloEmbudo ? (quien ?? (await obtenerUsuarioActual())) : null;

  if (soloEmbudo && !persona) return [];

  return consultar<EstudianteOpcion>(
    `SELECT e.id, ${nombreDistinguible("e")} AS nombre, e.estado::text AS estado
       FROM estudiante e
      WHERE NOT $1
         OR (e.estado IN ('reclutado', 'postulado', 'academia_liderazgo') AND ${SQL_CANDIDATO_VISIBLE})
      ORDER BY e.nombre
      LIMIT 1000`,
    [soloEmbudo, persona ? usuarioTienePermiso(persona, "habitudes.supervisar") : true, persona?.id ?? null, persona?.nombre ?? null],
  );
}

export type QuienPostula = UsuarioConPermisos & { id: string; nombre: string };

/** ¿Puede esta persona nombrar a ese estudiante en una solicitud? La misma regla de la lista de arriba. */
export async function puedeNombrarEstudiante(cliente: PoolClient, estudianteId: string, quien: QuienPostula): Promise<boolean> {
  const { rowCount } = await cliente.query(
    `SELECT 1 FROM estudiante e
      WHERE e.id = $1
        AND ($5::boolean
             OR (e.estado IN ('reclutado', 'postulado', 'academia_liderazgo') AND ${SQL_CANDIDATO_VISIBLE}))`,
    [estudianteId, usuarioTienePermiso(quien, "habitudes.supervisar"), quien.id, quien.nombre, usuarioTienePermiso(quien, "expedientes.leer")],
  );

  return Boolean(rowCount);
}

/** Ficha mínima de un candidato que todavía no existe, a nombre de quien lo trae: cada uno responde por sus fichas. */
export async function crearCandidatoMinimo(cliente: PoolClient, nombre: string, quien: QuienPostula): Promise<string> {
  const { rows } = await cliente.query<{ id: string }>(
    `INSERT INTO estudiante (nombre, estado, reclutado_por)
     VALUES ($1, 'postulado'::estado_estudiante, $2)
     RETURNING id`,
    [nombre, usuarioTienePermiso(quien, "expedientes.leer") ? null : quien.id],
  );
  const id = rows[0].id;

  // Sus tres perfiles vacíos, por la misma razón que en `crearExpediente`. El resto lo completa administración.
  await cliente.query(`INSERT INTO perfil_vivienda (estudiante_id) VALUES ($1)`, [id]);
  await cliente.query(`INSERT INTO perfil_salud (estudiante_id) VALUES ($1)`, [id]);
  await cliente.query(`INSERT INTO perfil_socioeconomico (estudiante_id) VALUES ($1)`, [id]);

  return id;
}

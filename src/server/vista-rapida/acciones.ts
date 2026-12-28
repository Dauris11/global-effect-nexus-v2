"use server";

import { esTipoEntidad, rutaDeEntidad, type TipoEntidad } from "@/lib/acciones/entidades";
import { requerirUsuario, type UsuarioSesion } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { fechaDdMmYyyy } from "@/lib/fechas";
import { usuarioTienePermiso, type Permiso } from "@/lib/rbac";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import { usuariosAsignables } from "@/server/operaciones/consultas";
import { SQL_LICEO_DE_ESTUDIANTE } from "@/server/habitudes/profesores";
import { fotoDeEstudiante, fotoDeUsuario } from "@/server/personas/foto";

/**
 * Vista rápida de una entidad (ronda 4, `EntityLink` / `EntityPeek`): lo esencial para decidir sin salir de la
 * pantalla. UNA acción con una rama por tipo; cada rama exige el MISMO permiso que la página completa de esa
 * entidad, así que no abre nada que la persona no pudiera ver ya. Nunca devuelve el costo por estudiante
 * (regla 13). Devuelve `null` si no hay permiso o no existe: el enlace sigue llevando a la página, que decide.
 */

export type Dato = { etiqueta: string; valor: string };
export type Relacion = { tipo: TipoEntidad; id: string; nombre: string; detalle?: string };

export type VistaRapida = {
  tipo: TipoEntidad;
  id: string;
  nombre: string;
  foto: string | null;
  /** Valor crudo del estado; lo pinta `StatusBadge`. */
  estado: string | null;
  datos: Dato[];
  relaciones: Relacion[];
  href: string;
  /** Contexto que necesitan las acciones del registro (p. ej. el mes del servicio). */
  contexto: Record<string, string | boolean | null>;
};

const PERMISO_DE: Record<TipoEntidad, Permiso | null> = {
  estudiante: "expedientes.leer",
  patrocinador: "patrocinadores.leer",
  activo: "inventario.leer",
  persona: null,
  proyecto: "operaciones.leer",
  solicitud: null,
  liceo: "habitudes.recursos.leer",
};

const UUID = /^[0-9a-f-]{36}$/i;
const MES_RD = `to_char(now() AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM')`;

export async function vistaRapida(tipo: string, id: string): Promise<VistaRapida | null> {
  // `requerirUsuario` y no `obtenerUsuarioActual`: así pasa también por la verificación en dos pasos.
  const usuario = await requerirUsuario();

  if (!esTipoEntidad(tipo) || !UUID.test(id)) return null;

  const permiso = PERMISO_DE[tipo];

  if (permiso && !usuarioTienePermiso(usuario, permiso)) return null;

  switch (tipo) {
    case "estudiante":
      return estudiante(id);
    case "patrocinador":
      return patrocinador(id);
    case "activo":
      return activo(id);
    case "persona":
      return persona(id, usuario);
    case "proyecto":
      return proyecto(id);
    case "solicitud":
      return solicitud(id, usuario);
    case "liceo":
      return liceo(id, usuario);
  }
}

async function estudiante(id: string): Promise<VistaRapida | null> {
  const f = await consultarUna<{
    nombre: string;
    estado: string;
    tipo: string;
    foto: string | null;
    universidad: string | null;
    carrera: string | null;
    patrocinador_id: string | null;
    patrocinador: string | null;
    mes: string;
    servicio: boolean | null;
    reunion: boolean | null;
    servicio_excusado: boolean | null;
    reunion_excusada: boolean | null;
    solicitudes: number;
    tareas: number;
    usuario_id: string | null;
    faltan: string;
  }>(
    `SELECT e.nombre, e.estado::text, e.tipo::text, ${fotoDeEstudiante("e")} AS foto,
            COALESCE(u.siglas, u.nombre, e.universidad) AS universidad, COALESCE(c.nombre, e.programa) AS carrera,
            pb.id AS patrocinador_id, pb.nombre AS patrocinador,
            ${MES_RD} AS mes, rs.hizo_servicio AS servicio, rs.asistio_reunion AS reunion, rs.servicio_excusado,
            -- Antes de celebrarse, o si no la hay, tampoco es algo que falte por registrar.
            (coalesce(rs.reunion_excusada, false) OR public.situacion_reunion_mensual(${MES_RD}) <> 'celebrada') AS reunion_excusada,
            (SELECT count(*)::int FROM solicitud s WHERE s.estudiante_id = e.id
                AND s.estado::text NOT IN ('completada', 'cancelada', 'rechazada', 'entregado')) AS solicitudes,
            (SELECT count(*)::int FROM tarea t WHERE t.entidad_tipo = 'estudiante' AND t.entidad_id = e.id
                AND t.estado::text NOT IN ('completada', 'cancelada')) AS tareas,
            e.usuario_id,
            -- Lo que le falta para entrar «activo» al aprobar su alta (misma regla que al aprobar en solicitudes/acciones).
            concat_ws(',',
              CASE WHEN e.universidad_id IS NULL THEN 'university' END,
              CASE WHEN e.carrera_id IS NULL THEN 'career' END,
              CASE WHEN e.pensum_id IS NULL THEN 'curriculum' END,
              CASE WHEN nullif(e.matricula, '') IS NULL THEN 'enrollmentId' END) AS faltan
       FROM estudiante e
       LEFT JOIN universidad u ON u.id = e.universidad_id
       LEFT JOIN carrera c ON c.id = e.carrera_id
       LEFT JOIN LATERAL (
              SELECT p.id, p.nombre FROM asignacion_beca ab JOIN patrocinador p ON p.id = ab.patrocinador_id
               WHERE ab.estudiante_id = e.id AND ab.estado = 'activo'
               ORDER BY ab.fecha_inicio DESC LIMIT 1) pb ON true
       LEFT JOIN cumplimiento_mensual rs ON rs.estudiante_id = e.id AND rs.mes = ${MES_RD}
      WHERE e.id = $1`,
    [id],
  );

  if (!f) return null;

  const relaciones: Relacion[] = f.patrocinador_id ? [{ tipo: "patrocinador", id: f.patrocinador_id, nombre: f.patrocinador ?? "" }] : [];

  return {
    tipo: "estudiante",
    id,
    nombre: f.nombre,
    foto: urlDeAvatar(f.foto),
    estado: f.estado,
    // El patrocinador es opcional: quien beca es la Fundación (sin patrocinador, la dice a ella).
    datos: [
      { etiqueta: "university", valor: f.universidad ?? "—" },
      { etiqueta: "career", valor: f.carrera ?? "—" },
      { etiqueta: "sponsor", valor: f.patrocinador ?? "@fundacion" },
      { etiqueta: "openRequests", valor: String(f.solicitudes) },
      { etiqueta: "openTasks", valor: String(f.tareas) },
    ],
    relaciones,
    href: rutaDeEntidad("estudiante", id),
    contexto: { mes: f.mes, servicio: Boolean(f.servicio), reunion: Boolean(f.reunion), servicioExcusado: Boolean(f.servicio_excusado), reunionExcusada: Boolean(f.reunion_excusada), becado: f.tipo === "becado", activo: f.estado === "activo", estado: f.estado, conCuenta: Boolean(f.usuario_id), faltan: f.faltan },
  };
}

async function patrocinador(id: string): Promise<VistaRapida | null> {
  const f = await consultarUna<{ nombre: string; estado: string | null; tipo: string | null; email: string | null; pais: string | null }>(
    `SELECT nombre, estado::text, tipo::text, email, pais FROM patrocinador WHERE id = $1`,
    [id],
  );

  if (!f) return null;

  const becados = await consultar<{ id: string; nombre: string; fin: string | null }>(
    `SELECT DISTINCT ON (e.id) e.id, e.nombre, ab.fecha_fin::text AS fin
       FROM asignacion_beca ab JOIN estudiante e ON e.id = ab.estudiante_id
      WHERE ab.patrocinador_id = $1 AND ab.estado = 'activo'
      ORDER BY e.id, ab.fecha_inicio DESC`,
    [id],
  );

  return {
    tipo: "patrocinador",
    id,
    nombre: f.nombre,
    foto: null,
    estado: f.estado,
    datos: [
      { etiqueta: "type", valor: f.tipo ?? "—" },
      { etiqueta: "country", valor: f.pais ?? "—" },
      { etiqueta: "email", valor: f.email ?? "—" },
      { etiqueta: "scholars", valor: String(becados.length) },
    ],
    relaciones: becados.map((b) => ({ tipo: "estudiante" as const, id: b.id, nombre: b.nombre, detalle: b.fin ?? undefined })),
    href: rutaDeEntidad("patrocinador", id),
    contexto: {},
  };
}

async function activo(id: string): Promise<VistaRapida | null> {
  const f = await consultarUna<{ codigo: string; nombre: string; estado: string; ubicacion: string; categoria: string; custodio_id: string | null; custodio: string | null; devolucion: string | null }>(
    `SELECT a.codigo, a.nombre, a.estado, a.ubicacion, a.categoria::text, a.responsable_id AS custodio_id, u.nombre AS custodio,
            a.fecha_devolucion::text AS devolucion
       FROM inventario_activo a LEFT JOIN usuario u ON u.id = a.responsable_id
      WHERE a.id = $1`,
    [id],
  );

  if (!f) return null;

  return {
    tipo: "activo",
    id,
    nombre: `${f.codigo} · ${f.nombre}`,
    foto: null,
    estado: f.estado,
    datos: [
      { etiqueta: "location", valor: f.ubicacion },
      { etiqueta: "custodian", valor: f.custodio ?? "—" },
      ...(f.devolucion ? [{ etiqueta: "returnDate", valor: fechaDdMmYyyy(f.devolucion) }] : []),
    ],
    relaciones: f.custodio_id ? [{ tipo: "persona", id: f.custodio_id, nombre: f.custodio ?? "" }] : [],
    href: rutaDeEntidad("activo", id),
    contexto: { estado: f.estado, custodio: f.custodio_id },
  };
}

async function persona(id: string, quien: UsuarioSesion): Promise<VistaRapida | null> {
  const f = await consultarUna<{ nombre: string; rol: string; activo: boolean; foto: string | null; email: string; tareas: number }>(
    `SELECT u.nombre, r.nombre AS rol, u.activo, ${fotoDeUsuario("u")} AS foto, u.email,
            (SELECT count(*)::int FROM tarea_asignado ta JOIN tarea t ON t.id = ta.tarea_id
              WHERE ta.usuario_id = u.id AND t.estado::text NOT IN ('completada', 'cancelada')) AS tareas
       FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE u.id = $1`,
    [id],
  );

  if (!f) return null;

  // El correo y la carga solo para quien coordina gente; el resto ve nombre, foto y rol.
  const coordina = usuarioTienePermiso(quien, "usuarios.administrar") || usuarioTienePermiso(quien, "operaciones.leer");

  return {
    tipo: "persona",
    id,
    nombre: f.nombre,
    foto: urlDeAvatar(f.foto),
    estado: f.activo ? "activo" : "inactivo",
    datos: [{ etiqueta: "role", valor: `@rol:${f.rol}` }, ...(coordina ? [{ etiqueta: "email", valor: f.email }, { etiqueta: "openTasks", valor: String(f.tareas) }] : [])],
    relaciones: [],
    href: usuarioTienePermiso(quien, "usuarios.administrar") ? rutaDeEntidad("persona", id) : "",
    contexto: { activo: f.activo },
  };
}

async function proyecto(id: string): Promise<VistaRapida | null> {
  const f = await consultarUna<{ nombre: string; estado: string; progreso: number; responsable_id: string | null; responsable: string | null; fin: string | null; tareas: number }>(
    `SELECT p.nombre, p.estado, p.progreso, p.responsable_id, COALESCE(u.nombre, p.responsable) AS responsable, p.fecha_fin::text AS fin,
            (SELECT count(*)::int FROM tarea t WHERE t.proyecto_id = p.id AND t.estado::text NOT IN ('completada', 'cancelada')) AS tareas
       FROM proyecto p LEFT JOIN usuario u ON u.id = p.responsable_id
      WHERE p.id = $1`,
    [id],
  );

  if (!f) return null;

  return {
    tipo: "proyecto",
    id,
    nombre: f.nombre,
    foto: null,
    estado: f.estado,
    datos: [
      { etiqueta: "owner", valor: f.responsable ?? "—" },
      { etiqueta: "progress", valor: `${f.progreso ?? 0} %` },
      { etiqueta: "dueDate", valor: f.fin ?? "—" },
      { etiqueta: "openTasks", valor: String(f.tareas) },
    ],
    relaciones: f.responsable_id ? [{ tipo: "persona", id: f.responsable_id, nombre: f.responsable ?? "" }] : [],
    href: rutaDeEntidad("proyecto", id),
    contexto: {},
  };
}

async function solicitud(id: string, quien: UsuarioSesion): Promise<VistaRapida | null> {
  const f = await consultarUna<{ folio: string | null; titulo: string; tipo: string; estado: string; solicitante_id: string | null; solicitante: string | null; estudiante_id: string | null; estudiante: string | null }>(
    `SELECT s.folio, s.titulo, s.tipo::text, s.estado::text, s.solicitante_id, us.nombre AS solicitante, s.estudiante_id, e.nombre AS estudiante
       FROM solicitud s LEFT JOIN usuario us ON us.id = s.solicitante_id LEFT JOIN estudiante e ON e.id = s.estudiante_id
      WHERE s.id = $1`,
    [id],
  );

  // Quien no gestiona solicitudes solo ve las suyas (igual que la lista).
  if (!f || (!usuarioTienePermiso(quien, "solicitudes.gestionar") && f.solicitante_id !== quien.id)) return null;

  return {
    tipo: "solicitud",
    id,
    nombre: f.folio ? `${f.folio} · ${f.titulo}` : f.titulo,
    foto: null,
    estado: f.estado,
    datos: [{ etiqueta: "requester", valor: f.solicitante ?? "—" }],
    relaciones: [
      ...(f.solicitante_id ? [{ tipo: "persona" as const, id: f.solicitante_id, nombre: f.solicitante ?? "" }] : []),
      ...(f.estudiante_id ? [{ tipo: "estudiante" as const, id: f.estudiante_id, nombre: f.estudiante ?? "" }] : []),
    ],
    href: rutaDeEntidad("solicitud", id),
    contexto: {},
  };
}

async function liceo(id: string, quien: UsuarioSesion): Promise<VistaRapida | null> {
  const f = await consultarUna<{ nombre: string; activo: boolean; municipio: string | null; director: string | null; telefono: string | null; becados: number }>(
    `SELECT l.nombre, l.activo, l.municipio, l.director_nombre AS director, l.telefono,
            (SELECT count(*)::int FROM estudiante e WHERE ${SQL_LICEO_DE_ESTUDIANTE} = l.id) AS becados
       FROM habitudes_liceo l WHERE l.id = $1`,
    [id],
  );

  if (!f) return null;

  return {
    tipo: "liceo",
    id,
    nombre: f.nombre,
    foto: null,
    estado: f.activo ? "activo" : "inactivo",
    datos: [
      { etiqueta: "municipality", valor: f.municipio ?? "—" },
      { etiqueta: "principal", valor: f.director ?? "—" },
      { etiqueta: "phone", valor: f.telefono ?? "—" },
      { etiqueta: "students", valor: String(f.becados) },
    ],
    relaciones: [],
    // La pantalla de liceos es de quien supervisa: a los demás no se les ofrece un enlace que los devuelve a su inicio.
    href: usuarioTienePermiso(quien, "habitudes.supervisar") ? rutaDeEntidad("liceo", id) : "",
    contexto: {},
  };
}

export type OpcionAccion = { id: string; nombre: string };

/**
 * Las listas que piden los formularios de las acciones (patrocinador a asignar, persona a quien asignar una
 * tarea o prestar un activo). Se piden al abrir el panel, no con la página: la mayoría de las vistas nunca
 * abren un formulario. Cada lista exige el permiso de la acción que la usa.
 */
export async function opcionesDeAccion(lista: "patrocinadores" | "personas"): Promise<OpcionAccion[]> {
  const usuario = await requerirUsuario();

  if (lista === "patrocinadores") {
    if (!usuarioTienePermiso(usuario, "patrocinadores.escribir")) return [];

    return consultar<OpcionAccion>(`SELECT id, nombre FROM patrocinador WHERE estado::text <> 'inactivo' ORDER BY nombre`);
  }

  if (!usuarioTienePermiso(usuario, "operaciones.escribir") && !usuarioTienePermiso(usuario, "inventario.escribir")) return [];

  return usuariosAsignables();
}

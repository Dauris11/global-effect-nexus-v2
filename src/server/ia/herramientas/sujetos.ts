import { consultarUna } from "@/lib/db";
import { veDineroPatrocinio } from "@/lib/dinero-patrocinio";
import { usuarioTienePermiso } from "@/lib/rbac";
import { accionesPermitidas, type AccionSolicitud } from "@/lib/solicitudes";
import { notasListas } from "@/server/profesor/notas-listas";
import { solicitudParaFlujo } from "@/server/solicitudes/consultas";

import type { Herramienta } from "./tipos";
import { UUID_RE, frase, texto } from "./util";

/**
 * Sobre quién o sobre qué cae una propuesta, leído de la base por el id que se va a usar al ejecutar. La tarjeta de
 * aprobación enseña ESTO y no un nombre escrito por el modelo: lo que la persona lee es lo que se va a tocar.
 *
 * `null` = no existe o no le toca a esta persona, y entonces no se propone nada.
 */
type Sujeto = NonNullable<Herramienta["sujeto"]>;

const uno = async (sql: string, ids: unknown[], ...otros: unknown[]): Promise<string | null> => {
  if (!ids.every((id) => typeof id === "string" && UUID_RE.test(id))) return null;

  return (await consultarUna<{ s: string }>(sql, [...ids, ...otros]))?.s ?? null;
};

const juntos = (separador: string, ...partes: (string | null)[]) => (partes.includes(null) ? null : partes.filter(Boolean).join(separador));

// Con código y carrera: puede haber dos estudiantes con el mismo nombre.
const estudiante = (id: unknown) =>
  uno(
    `SELECT concat_ws(' · ', e.nombre, nullif(e.matricula, ''), u.siglas, c.nombre) AS s FROM estudiante e
       LEFT JOIN universidad u ON u.id = e.universidad_id LEFT JOIN carrera c ON c.id = e.carrera_id WHERE e.id = $1`,
    [id],
  );
const persona = (id: unknown) => uno("SELECT nombre AS s FROM usuario WHERE id = $1 AND activo", [id]);
const patrocinador = (id: unknown) => uno("SELECT concat_ws(' · ', nombre, nullif(email::text, '')) AS s FROM patrocinador WHERE id = $1", [id]);
const proyecto = (id: unknown) => uno("SELECT nombre AS s FROM proyecto WHERE id = $1", [id]);
const carta = (id: unknown) =>
  uno(
    `SELECT concat_ws(' → ', coalesce(e.nombre, c.remitente::text), p.nombre) AS s FROM correo_patrocinador c
       LEFT JOIN estudiante e ON e.id = c.estudiante_id LEFT JOIN patrocinador p ON p.id = c.patrocinador_id WHERE c.id = $1`,
    [id],
  );

/** El mismo alcance que `cambiarEstadoTareaColaboradorAction`; con `soloSuya`, solo si la tiene asignada. */
const tarea = (id: unknown, usuario: Parameters<Sujeto>[0], soloSuya = false) =>
  uno(
    `SELECT t.titulo AS s FROM tarea t WHERE t.id = $1
        AND ((NOT $4::boolean AND $3::boolean)
             OR EXISTS (SELECT 1 FROM tarea_asignado ta WHERE ta.tarea_id = t.id AND ta.usuario_id = $2))`,
    [id],
    usuario.id,
    usuarioTienePermiso(usuario, "operaciones.escribir"),
    soloSuya,
  );

const PASO_SOLICITUD: Partial<Record<AccionSolicitud, [string, string]>> = {
  tomar: ["Tomar", "Take"],
  aprobar: ["Aprobar", "Approve"],
  aprobar_direccion: ["Dar el visto bueno de dirección a", "Give management approval to"],
  rechazar: ["Rechazar", "Reject"],
  completar: ["Completar", "Complete"],
};
export const ACCIONES_DE_ELLY = Object.keys(PASO_SOLICITUD);
export const pasoSolicitud = (accion: unknown, idioma: "es" | "en") => {
  const [es, en] = PASO_SOLICITUD[accion as AccionSolicitud] ?? ["Mover", "Move"];

  return frase(es, en, idioma);
};

export const deEstudiante: Sujeto = (_u, a) => estudiante(a.estudiante_id);
export const deTarea: Sujeto = (u, a) => tarea(a.tarea_id, u);
export const deMiTarea: Sujeto = (u, a) => tarea(a.tarea_id, u, true);
export const deProyecto: Sujeto = (_u, a) => proyecto(a.proyecto_id);
export const deProyectoOpcional: Sujeto = async (_u, a) => (a.proyecto_id ? proyecto(a.proyecto_id) : "");
export const dePatrocinador: Sujeto = (_u, a) => patrocinador(a.patrocinador_id);
export const deCarta: Sujeto = (_u, a) => carta(a.carta_id);

export const deEvento: Sujeto = (_u, a) => uno("SELECT concat_ws(' · ', titulo, fecha::text, left(hora_inicio::text, 5)) AS s FROM evento WHERE id = $1", [a.evento_id]);

// Quien la suelta puede estar ya de baja: justo entonces hay que pasarla. Quien la recibe, no.
export const deReasignacion: Sujeto = async (u, a) =>
  juntos(" → ", await tarea(a.tarea_id, u), a.de ? await uno("SELECT nombre AS s FROM usuario WHERE id = $1", [a.de]) : u.nombre, await persona(a.a));

export const deTareaDeReunion: Sujeto = async (_u, a) =>
  juntos(" → ", await uno("SELECT titulo AS s FROM reunion WHERE id = $1", [a.reunion_id]), await persona(a.persona_id));

export const deActivo: Sujeto = async (_u, a) =>
  juntos(" → ", await uno("SELECT concat_ws(' · ', codigo, nombre) AS s FROM inventario_activo WHERE id = $1", [a.activo_id]), a.responsable_id ? await persona(a.responsable_id) : "");

/** Solo si la persona puede dar ese paso ahora: es la misma regla que pinta los botones de Solicitudes. */
export const deSolicitud: Sujeto = async (u, a) => {
  if (typeof a.solicitud_id !== "string" || !UUID_RE.test(a.solicitud_id)) return null;
  const s = await solicitudParaFlujo(a.solicitud_id);

  if (!s || !accionesPermitidas(s, u).includes(a.accion as AccionSolicitud)) return null;
  const quien = await uno("SELECT coalesce(e.nombre, u.nombre, '') AS s FROM solicitud x LEFT JOIN estudiante e ON e.id = x.estudiante_id LEFT JOIN usuario u ON u.id = x.solicitante_id WHERE x.id = $1", [s.id]);

  return [`#${s.folio}`, `«${s.titulo}»`, quien, texto(a.comentario, 500) && `«${texto(a.comentario, 500)}»`].filter(Boolean).join(" · ");
};

export const deInvitado: Sujeto = (_u, a) =>
  uno("SELECT concat_ws(' · ', nombre, nullif(matricula, ''), nullif(email::text, '')) AS s FROM estudiante WHERE id = $1", [a.estudiante_id]);

export const deCarrera: Sujeto = async (_u, a) => juntos(" → ", await estudiante(a.estudiante_id), await uno("SELECT nombre AS s FROM carrera WHERE id = $1", [a.carrera_id]));

export const deUniversidad: Sujeto = (_u, a) => uno("SELECT siglas AS s FROM universidad WHERE id = $1", [a.universidad_id]);

// El monto solo si quien aprueba lo ve: a los demás el servidor no se lo guarda, y la tarjeta prometería algo que no pasa.
export const deBeca: Sujeto = async (u, a) => juntos(" ← ", await estudiante(a.estudiante_id), await patrocinador(a.patrocinador_id), veDineroPatrocinio(u) ? texto(a.monto, 20) : "");

export const dePatrocinio: Sujeto = (_u, a) =>
  uno("SELECT concat_ws(' ← ', e.nombre, p.nombre) AS s FROM asignacion_beca b JOIN estudiante e ON e.id = b.estudiante_id JOIN patrocinador p ON p.id = b.patrocinador_id WHERE b.id = $1", [a.beca_id]);

export const deCartaYBecado: Sujeto = async (_u, a) =>
  juntos(" → ", await uno("SELECT concat_ws(' · ', remitente::text, mes) AS s FROM correo_patrocinador WHERE id = $1", [a.carta_id]), await estudiante(a.estudiante_id));

export const deInscripcionComida: Sujeto = (_u, a) => uno("SELECT nombre AS s FROM inscripcion_comida WHERE id = $1", [a.inscripcion_id]);

export const deViaje: Sujeto = (u, a) =>
  uno(
    `SELECT concat_ws(' · ', h.nombre, v.fecha::text, u.nombre) AS s FROM transporte_viaje v JOIN transporte_horario h ON h.id = v.horario_id JOIN usuario u ON u.id = v.chofer_id
      WHERE v.id = $1 AND (v.chofer_id = $2 OR $3::boolean)`,
    [a.viaje_id],
    u.id,
    usuarioTienePermiso(u, "transporte.gestionar"),
  );

export const deCarga: Sujeto = (_u, a) =>
  uno(
    `SELECT concat_ws(' · ', u.siglas, c.anio || '-' || c.ronda, '(' || (SELECT count(*) FROM carga_calificaciones_fila f WHERE f.carga_id = c.id) || ')') AS s
       FROM carga_calificaciones c JOIN universidad u ON u.id = c.universidad_id WHERE c.id = $1`,
    [a.carga_id],
  );

/** De sus clases, o de cualquiera si lleva lo académico: el alcance de `revisarEntrega`. */
export const deEntrega: Sujeto = (u, a) =>
  uno(
    `SELECT concat_ws(' · ', e.nombre, nullif(e.matricula, ''), a.titulo, coalesce(mu.nombre, m3.nombre)) AS s FROM entrega_estudiante d
       JOIN asignacion a ON a.id = d.asignacion_id JOIN estudiante e ON e.id = d.estudiante_id
       LEFT JOIN materia mu ON mu.id = a.materia_id LEFT JOIN materia_360 m3 ON m3.id = a.materia_360_id
      WHERE d.id = $1 AND ($3::boolean OR m3.docente_id = $2)`,
    [a.entrega_id],
    u.id,
    usuarioTienePermiso(u, "academico.escribir"),
  );

export const deNotasFinales: Sujeto = async (u, a) => {
  const suya = await uno(
    `SELECT 'si' AS s WHERE $3::boolean OR EXISTS (SELECT 1 FROM materia_360 WHERE id = $1 AND docente_id = $2)`,
    [a.clase_id],
    u.id,
    usuarioTienePermiso(u, "academico.escribir"),
  );
  if (!suya || typeof a.periodo_id !== "string" || !UUID_RE.test(a.periodo_id)) return null;
  const listas = await notasListas(a.clase_id as string, a.periodo_id);

  return listas && `${listas.clase}: ${listas.notas.map((n) => `${n.nombre} ${n.nota}`).join(", ")}`;
};

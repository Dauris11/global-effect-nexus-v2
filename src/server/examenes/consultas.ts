import type { PoolClient } from "pg";

import { claveDeClase } from "@/lib/clases";
import { enTransaccion } from "@/lib/db";
import {
  barajar,
  configDePlantilla,
  escalarNota,
  estadoDeRespuesta,
  inicioDePagina,
  tamanoDePagina,
  type EstadoDeRespuesta,
  paraEstudiante,
  puedeVerRevision,
  type ClavePregunta,
  type CuentaIntento,
  type Navegacion,
  type Presentacion,
  type Pregunta,
  type PreguntaEstudiante,
  type Respuesta,
  type Revision,
} from "@/lib/examenes";
import { enlaceDeDocumento } from "@/lib/supabase/almacen";
import { INSCRITO_EN_ASIGNACION, VISIBLE_EN_ASIGNACION } from "@/server/compartidos/archivo-entrega";
import { cerrarVencidos, COLUMNAS_PREGUNTA, EXAMEN_DEL_DOCENTE, preguntasDeExamen } from "@/server/examenes/motor";

/**
 * Lecturas de exámenes. Dos mundos que no se mezclan: lo del docente trae la clave; lo del estudiante sale
 * siempre por `paraEstudiante` y solo enseña clave, explicación o puntos cuando la configuración lo permite.
 * Las dos cierran antes los intentos vencidos, para que nadie vea un intento «en curso» que ya acabó.
 */

export type ConfigExamen = {
  abreEn: string | null;
  /** `YYYY-MM-DDTHH:mm` en hora de RD, para el `datetime-local`. */
  abreLocal: string;
  duracionMin: number | null;
  intentosMax: number;
  cuentaIntento: CuentaIntento;
  navegacion: Navegacion;
  presentacion: Presentacion;
  porPagina: number | null;
  revision: Revision;
  mostrarRespuestas: boolean;
  mostrarNota: boolean;
  barajarPreguntas: boolean;
  barajarOpciones: boolean;
};

const CONFIG_POR_DEFECTO: ConfigExamen = {
  abreEn: null,
  abreLocal: "",
  duracionMin: null,
  intentosMax: 1,
  cuentaIntento: "mejor",
  navegacion: "libre",
  presentacion: "una",
  porPagina: null,
  revision: "al_entregar",
  mostrarRespuestas: true,
  mostrarNota: true,
  barajarPreguntas: false,
  barajarOpciones: false,
};

const LOCAL_RD = (col: string) => `to_char(${col} AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD"T"HH24:MI')`;

const COLUMNAS_CONFIG = `
  c.asignacion_id IS NOT NULL AS configurado,
  c.abre_en::text AS abre_en, ${LOCAL_RD("c.abre_en")} AS abre_local, c.duracion_min, c.intentos_max,
  c.cuenta_intento, c.navegacion, c.presentacion, c.por_pagina, c.revision, c.mostrar_respuestas, c.mostrar_nota,
  c.barajar_preguntas, c.barajar_opciones`;

type FilaConfig = {
  configurado: boolean;
  abre_en: string | null;
  abre_local: string | null;
  duracion_min: number | null;
  intentos_max: number | null;
  cuenta_intento: CuentaIntento | null;
  navegacion: Navegacion | null;
  presentacion: Presentacion | null;
  por_pagina: number | null;
  revision: Revision | null;
  mostrar_respuestas: boolean | null;
  mostrar_nota: boolean | null;
  barajar_preguntas: boolean | null;
  barajar_opciones: boolean | null;
};

function leerConfig(f: FilaConfig): ConfigExamen {
  if (!f.configurado) return CONFIG_POR_DEFECTO;
  return {
    abreEn: f.abre_en,
    abreLocal: f.abre_local ?? "",
    duracionMin: f.duracion_min,
    intentosMax: f.intentos_max ?? 1,
    cuentaIntento: f.cuenta_intento ?? "mejor",
    navegacion: f.navegacion ?? "libre",
    presentacion: f.presentacion ?? "una",
    porPagina: f.por_pagina,
    revision: f.revision ?? "al_entregar",
    mostrarRespuestas: f.mostrar_respuestas ?? true,
    mostrarNota: f.mostrar_nota ?? true,
    barajarPreguntas: f.barajar_preguntas ?? false,
    barajarOpciones: f.barajar_opciones ?? false,
  };
}

type FilaAsignacion = FilaConfig & {
  id: string;
  titulo: string;
  descripcion: string | null;
  materia: string;
  materia_id: string | null;
  materia_360_id: string | null;
  puntaje_maximo: number;
  cierra_en: string | null;
  cierra_local: string | null;
};

const COLUMNAS_ASIGNACION = `
  a.id, a.titulo, a.descripcion, a.materia_id, a.materia_360_id, a.puntaje_maximo::float8 AS puntaje_maximo,
  coalesce(m.nombre, m360.nombre, '') AS materia,
  a.fecha_vencimiento::text AS cierra_en, ${LOCAL_RD("a.fecha_vencimiento")} AS cierra_local,
  ${COLUMNAS_CONFIG}`;

const DESDE_ASIGNACION = `
  FROM public.asignacion a
  LEFT JOIN public.materia m ON m.id = a.materia_id
  LEFT JOIN public.materia_360 m360 ON m360.id = a.materia_360_id
  LEFT JOIN public.examen_config c ON c.asignacion_id = a.id`;

const claveDe = (f: FilaAsignacion) =>
  f.materia_360_id ? claveDeClase("g360", f.materia_360_id) : claveDeClase("universidad", f.materia_id ?? "");

// ─── Docente ─────────────────────────────────────────────────────────────────

export type ExamenDocente = {
  id: string;
  titulo: string;
  materia: string;
  claseClave: string;
  puntajeMaximo: number;
  cierraEn: string | null;
  cierraLocal: string;
  /** Hay config guardada: el examen está publicado para los estudiantes. */
  listo: boolean;
  config: ConfigExamen;
  preguntas: Pregunta[];
  /** Con intentos, las preguntas ya no cambian de forma (solo clave, puntos y textos). */
  intentos: number;
  /** Sin publicar, los ajustes vienen de la plantilla que se usó (si hubo una). */
  desdePlantilla: boolean;
};

export async function examenParaDocente(docenteId: string | null, asignacionId: string): Promise<ExamenDocente | null> {
  return enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<FilaAsignacion & { intentos: number; origen: unknown }>(
      `SELECT ${COLUMNAS_ASIGNACION},
              (SELECT count(*) FROM public.examen_intento i WHERE i.asignacion_id = a.id)::int AS intentos,
              (SELECT o.config FROM public.examen_origen o WHERE o.asignacion_id = a.id) AS origen
         ${DESDE_ASIGNACION}
        WHERE a.id = $1 AND a.tipo = 'examen' AND ${EXAMEN_DEL_DOCENTE}`,
      [asignacionId, docenteId],
    );
    const f = rows[0];
    if (!f) return null;
    return {
      id: f.id,
      titulo: f.titulo,
      materia: f.materia,
      claseClave: claveDe(f),
      puntajeMaximo: f.puntaje_maximo,
      cierraEn: f.cierra_en,
      cierraLocal: f.cierra_local ?? "",
      listo: f.configurado,
      // Sin publicar, los ajustes de la plantilla son el punto de partida del formulario (sin fechas).
      config: !f.configurado && f.origen ? { ...leerConfig(f), ...configDePlantilla(f.origen) } : leerConfig(f),
      preguntas: await preguntasDeExamen(cliente, f.id),
      intentos: f.intentos,
      desdePlantilla: !f.configurado && !!f.origen,
    };
  });
}

export type IntentoResumen = {
  id: string;
  estudianteId: string;
  estudiante: string;
  numero: number;
  estado: "en_curso" | "entregado" | "calificado";
  puntos: number | null;
  posibles: number | null;
  pendientes: number;
  entregadoEn: string | null;
};

export async function intentosDelExamen(docenteId: string | null, asignacionId: string): Promise<IntentoResumen[]> {
  return enTransaccion(async (cliente) => {
    await cerrarVencidos(cliente, { asignacionId });
    const { rows } = await cliente.query<{
      id: string; estudiante_id: string; estudiante: string; numero: number; estado: IntentoResumen["estado"];
      puntos: number | null; posibles: number | null; pendientes: number; entregado_en: string | null;
    }>(
      `SELECT i.id, i.estudiante_id, e.nombre AS estudiante, i.numero, i.estado, i.puntos::float8 AS puntos,
              i.puntos_posibles::float8 AS posibles, i.pendientes, i.entregado_en::text
         FROM public.examen_intento i
         JOIN public.asignacion a ON a.id = i.asignacion_id
         JOIN public.estudiante e ON e.id = i.estudiante_id
        WHERE a.id = $1 AND ${EXAMEN_DEL_DOCENTE}
        ORDER BY i.pendientes > 0 DESC, e.nombre, i.numero`,
      [asignacionId, docenteId],
    );
    return rows.map((r) => ({
      id: r.id, estudianteId: r.estudiante_id, estudiante: r.estudiante, numero: r.numero, estado: r.estado,
      puntos: r.puntos, posibles: r.posibles, pendientes: r.pendientes, entregadoEn: r.entregado_en,
    }));
  });
}

export type RespuestaRevisada = {
  respuesta: Respuesta | null;
  archivoNombre: string | null;
  archivoEnlace: string | null;
  puntos: number | null;
  correcta: boolean | null;
  comentario: string | null;
  aMano: boolean;
};

type FilaRespuestaCompleta = {
  pregunta_id: string;
  respuesta: Respuesta | null;
  archivo_url: string | null;
  archivo_nombre: string | null;
  puntos: number | null;
  correcta: boolean | null;
  comentario: string | null;
  revisada_por_id: string | null;
};

async function respuestasDe(cliente: Pick<PoolClient, "query">, intentoId: string) {
  const { rows } = await cliente.query<FilaRespuestaCompleta>(
    `SELECT pregunta_id, respuesta, archivo_url, archivo_nombre, puntos::float8 AS puntos, correcta, comentario,
            revisada_por_id
       FROM public.examen_respuesta WHERE intento_id = $1`,
    [intentoId],
  );
  return new Map(rows.map((r) => [r.pregunta_id, r]));
}

async function revisada(f: FilaRespuestaCompleta | undefined): Promise<RespuestaRevisada> {
  return {
    respuesta: f?.respuesta ?? null,
    archivoNombre: f?.archivo_nombre ?? null,
    archivoEnlace: await enlaceDeDocumento(f?.archivo_url ?? null),
    puntos: f?.puntos ?? null,
    correcta: f?.correcta ?? null,
    comentario: f?.comentario ?? null,
    aMano: !!f?.revisada_por_id,
  };
}

export type IntentoParaDocente = {
  id: string;
  asignacionId: string;
  titulo: string;
  claseClave: string;
  estudiante: string;
  numero: number;
  estado: IntentoResumen["estado"];
  puntos: number | null;
  posibles: number | null;
  pendientes: number;
  preguntas: (Pregunta & { resultado: RespuestaRevisada })[];
};

export async function intentoParaDocente(docenteId: string | null, intentoId: string): Promise<IntentoParaDocente | null> {
  return enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<FilaAsignacion & {
      intento_id: string; estudiante: string; numero: number; estado: IntentoResumen["estado"];
      puntos: number | null; posibles: number | null; pendientes: number; orden: string[];
    }>(
      `SELECT ${COLUMNAS_ASIGNACION}, i.id AS intento_id, e.nombre AS estudiante, i.numero, i.estado,
              i.puntos::float8 AS puntos, i.puntos_posibles::float8 AS posibles, i.pendientes, i.orden_preguntas AS orden
         ${DESDE_ASIGNACION}
         JOIN public.examen_intento i ON i.asignacion_id = a.id
         JOIN public.estudiante e ON e.id = i.estudiante_id
        WHERE i.id = $1 AND ${EXAMEN_DEL_DOCENTE}`,
      [intentoId, docenteId],
    );
    const f = rows[0];
    if (!f) return null;
    const [preguntas, respuestas] = await Promise.all([preguntasDeExamen(cliente, f.id), respuestasDe(cliente, intentoId)]);
    return {
      id: f.intento_id,
      asignacionId: f.id,
      titulo: f.titulo,
      claseClave: claveDe(f),
      estudiante: f.estudiante,
      numero: f.numero,
      estado: f.estado,
      puntos: f.puntos,
      posibles: f.posibles,
      pendientes: f.pendientes,
      preguntas: await Promise.all(
        ordenar(preguntas, f.orden).map(async (p) => ({ ...p, resultado: await revisada(respuestas.get(p.id)) })),
      ),
    };
  });
}

/** El orden en que el estudiante vio las preguntas; las añadidas después (no debería haber) al final. */
function ordenar<T extends { id: string }>(preguntas: T[], orden: string[]): T[] {
  const pos = new Map(orden.map((id, i) => [id, i]));
  return [...preguntas].sort((a, b) => (pos.get(a.id) ?? 1e6) - (pos.get(b.id) ?? 1e6));
}

// ─── Estudiante ──────────────────────────────────────────────────────────────

export type AccesoExamen = "no_listo" | "no_abierto" | "abierto" | "cerrado";

export type IntentoDelEstudiante = {
  id: string;
  numero: number;
  estado: IntentoResumen["estado"];
  /** Solo si el docente deja ver la nota. */
  nota: number | null;
  pendientes: number;
  verRevision: boolean;
};

export type ExamenEstudiante = {
  id: string;
  titulo: string;
  descripcion: string | null;
  materia: string;
  claseClave: string;
  acceso: AccesoExamen;
  abreEn: string | null;
  cierraEn: string | null;
  duracionMin: number | null;
  intentosMax: number;
  cuentaIntento: CuentaIntento;
  navegacion: Navegacion;
  presentacion: Presentacion;
  porPagina: number | null;
  revision: Revision;
  totalPreguntas: number;
  puntajeMaximo: number;
  mostrarNota: boolean;
  intentos: IntentoDelEstudiante[];
  enCurso: string | null;
  puedeEmpezar: boolean;
};

export async function examenParaEstudiante(estudianteId: string, asignacionId: string): Promise<ExamenEstudiante | null> {
  return enTransaccion(async (cliente) => {
    await cerrarVencidos(cliente, { estudianteId, asignacionId });
    // Se ve también con la clase cerrada (para repasar intentos y revisiones), pero entonces ya no se toma.
    const { rows } = await cliente.query<FilaAsignacion & { total: number; ahora: string; abierta: boolean }>(
      `SELECT ${COLUMNAS_ASIGNACION},
              (SELECT count(*) FROM public.examen_pregunta q WHERE q.asignacion_id = a.id)::int AS total,
              now()::text AS ahora,
              ${INSCRITO_EN_ASIGNACION} AS abierta
         ${DESDE_ASIGNACION}
        WHERE a.id = $1 AND a.tipo = 'examen' AND ${VISIBLE_EN_ASIGNACION}`,
      [asignacionId, estudianteId],
    );
    const f = rows[0];
    if (!f) return null;
    const config = leerConfig(f);
    const ahora = new Date(f.ahora);
    const cierra = f.cierra_en ? new Date(f.cierra_en) : null;

    const { rows: intentos } = await cliente.query<{
      id: string; numero: number; estado: IntentoResumen["estado"]; puntos: number | null; posibles: number | null; pendientes: number;
    }>(
      `SELECT id, numero, estado, puntos::float8 AS puntos, puntos_posibles::float8 AS posibles, pendientes
         FROM public.examen_intento WHERE asignacion_id = $1 AND estudiante_id = $2 ORDER BY numero`,
      [asignacionId, estudianteId],
    );

    const acceso: AccesoExamen =
      !f.configurado || f.total === 0
        ? "no_listo"
        : config.abreEn && new Date(config.abreEn) > ahora
          ? "no_abierto"
          : !f.abierta || (cierra && cierra <= ahora)
            ? "cerrado"
            : "abierto";
    const enCurso = intentos.find((i) => i.estado === "en_curso")?.id ?? null;

    return {
      id: f.id,
      titulo: f.titulo,
      descripcion: f.descripcion,
      materia: f.materia,
      claseClave: claveDe(f),
      acceso,
      abreEn: config.abreEn,
      cierraEn: f.cierra_en,
      duracionMin: config.duracionMin,
      intentosMax: config.intentosMax,
      cuentaIntento: config.cuentaIntento,
      navegacion: config.navegacion,
      presentacion: config.presentacion,
      porPagina: config.porPagina,
      revision: config.revision,
      totalPreguntas: f.total,
      puntajeMaximo: f.puntaje_maximo,
      mostrarNota: config.mostrarNota,
      intentos: intentos.map((i) => ({
        id: i.id,
        numero: i.numero,
        estado: i.estado,
        nota:
          config.mostrarNota && i.estado !== "en_curso" && i.puntos !== null
            ? escalarNota(i.puntos, i.posibles ?? 0, f.puntaje_maximo)
            : null,
        pendientes: i.pendientes,
        verRevision: i.estado !== "en_curso" && puedeVerRevision(config.revision, cierra, ahora),
      })),
      enCurso,
      puedeEmpezar: acceso === "abierto" && !enCurso && intentos.length < config.intentosMax,
    };
  });
}

export type IntentoEnCurso = {
  id: string;
  asignacionId: string;
  titulo: string;
  numero: number;
  venceEn: string | null;
  /** Hora del servidor al leer, para corregir el reloj del teléfono. */
  ahora: string;
  navegacion: Navegacion;
  presentacion: Presentacion;
  porPagina: number | null;
  /** Secuencial: no se puede volver antes de esta pregunta (la primera de su pantalla). */
  posicionMinima: number;
  preguntas: PreguntaEstudiante[];
  respuestas: Record<string, { respuesta: Respuesta | null; archivoNombre: string | null }>;
  formatosArchivo: string[];
  limiteMb: number;
};

/** El intento abierto, listo para contestar. `cerrado` si ya terminó (por tiempo o entregado). */
export async function intentoParaEstudiante(
  estudianteId: string,
  intentoId: string,
): Promise<IntentoEnCurso | { cerrado: true; asignacionId: string } | null> {
  return enTransaccion(async (cliente) => {
    await cerrarVencidos(cliente, { estudianteId });
    const { rows } = await cliente.query<{
      id: string; asignacion_id: string; titulo: string; numero: number; estado: string; vence_en: string | null;
      orden: string[]; navegacion: Navegacion | null; presentacion: Presentacion | null; por_pagina: number | null; barajar_opciones: boolean | null; formatos: string[]; limite_mb: number;
      ahora: string;
    }>(
      `SELECT i.id, i.asignacion_id, a.titulo, i.numero, i.estado, i.vence_en::text, i.orden_preguntas AS orden, now()::text AS ahora,
              c.navegacion, c.presentacion, c.por_pagina, c.barajar_opciones, a.formatos_permitidos AS formatos, a.limite_mb
         FROM public.examen_intento i
         JOIN public.asignacion a ON a.id = i.asignacion_id
         LEFT JOIN public.examen_config c ON c.asignacion_id = a.id
        WHERE i.id = $1 AND i.estudiante_id = $2`,
      [intentoId, estudianteId],
    );
    const f = rows[0];
    if (!f) return null;
    if (f.estado !== "en_curso") return { cerrado: true, asignacionId: f.asignacion_id };

    const [preguntas, respuestas] = await Promise.all([preguntasDeExamen(cliente, f.asignacion_id), respuestasDe(cliente, f.id)]);
    const ordenadas = ordenar(preguntas, f.orden);
    const presentacion = f.presentacion ?? "una";
    const masLejos = ordenadas.reduce((max, p, i) => (respuestas.has(p.id) ? i : max), 0);
    const posicionMinima = inicioDePagina(masLejos, tamanoDePagina(presentacion, f.por_pagina, ordenadas.length));

    return {
      id: f.id,
      asignacionId: f.asignacion_id,
      titulo: f.titulo,
      numero: f.numero,
      venceEn: f.vence_en,
      ahora: f.ahora,
      navegacion: f.navegacion ?? "libre",
      presentacion,
      porPagina: f.por_pagina,
      posicionMinima: f.navegacion === "secuencial" ? posicionMinima : 0,
      preguntas: ordenadas.map((p) => opcionesBarajadas(paraEstudiante(p), f.barajar_opciones ? f.id : null)),
      respuestas: Object.fromEntries(
        [...respuestas].map(([id, r]) => [id, { respuesta: r.respuesta, archivoNombre: r.archivo_nombre }]),
      ),
      formatosArchivo: f.formatos,
      limiteMb: f.limite_mb,
    };
  });
}

function opcionesBarajadas<T extends PreguntaEstudiante>(p: T, semilla: string | null): T {
  if (!semilla || !p.datos.opciones) return p;
  return { ...p, datos: { ...p.datos, opciones: barajar(p.datos.opciones, `${semilla}:${p.id}`) } };
}

export type PreguntaRevisada = PreguntaEstudiante & {
  resultado: Omit<RespuestaRevisada, "archivoEnlace" | "aMano"> & {
    /** Se calcula aquí aunque los puntos vayan ocultos: «Parcial» no revela cuánto. */
    estado: EstadoDeRespuesta;
  };
  /** Solo con «mostrar respuestas». */
  clave: ClavePregunta | null;
  explicacion: string | null;
};

export type RevisionEstudiante = {
  intentoId: string;
  asignacionId: string;
  titulo: string;
  numero: number;
  nota: number | null;
  puntajeMaximo: number;
  pendientes: number;
  /** null = el docente no deja ver la revisión (todavía o nunca). */
  preguntas: PreguntaRevisada[] | null;
};

/** El resultado de un intento entregado, con lo que el docente decidió enseñar y nada más. */
export async function revisionParaEstudiante(estudianteId: string, intentoId: string): Promise<RevisionEstudiante | null> {
  return enTransaccion(async (cliente) => {
    await cerrarVencidos(cliente, { estudianteId });
    const { rows } = await cliente.query<FilaAsignacion & {
      intento_id: string; numero: number; estado: string; puntos: number | null; posibles: number | null;
      pendientes: number; orden: string[]; ahora: string;
    }>(
      `SELECT ${COLUMNAS_ASIGNACION}, i.id AS intento_id, i.numero, i.estado, i.puntos::float8 AS puntos,
              i.puntos_posibles::float8 AS posibles, i.pendientes, i.orden_preguntas AS orden, now()::text AS ahora
         ${DESDE_ASIGNACION}
         JOIN public.examen_intento i ON i.asignacion_id = a.id
        WHERE i.id = $1 AND i.estudiante_id = $2 AND i.estado <> 'en_curso'`,
      [intentoId, estudianteId],
    );
    const f = rows[0];
    if (!f) return null;
    const config = leerConfig(f);
    const verRevision = puedeVerRevision(config.revision, f.cierra_en ? new Date(f.cierra_en) : null, new Date(f.ahora));
    const nota = config.mostrarNota && f.puntos !== null ? escalarNota(f.puntos, f.posibles ?? 0, f.puntaje_maximo) : null;

    let preguntas: PreguntaRevisada[] | null = null;
    if (verRevision) {
      const [todas, respuestas] = await Promise.all([preguntasDeExamen(cliente, f.id), respuestasDe(cliente, f.intento_id)]);
      preguntas = ordenar(todas, f.orden).map((p) => {
        const r = respuestas.get(p.id);
        return {
          ...paraEstudiante(p),
          resultado: {
            respuesta: r?.respuesta ?? null,
            archivoNombre: r?.archivo_nombre ?? null,
            puntos: config.mostrarNota ? (r?.puntos ?? null) : null,
            estado: estadoDeRespuesta(r?.puntos ?? null, p.puntos, r?.correcta ?? null),
            correcta: r?.correcta ?? null,
            comentario: r?.comentario ?? null,
          },
          clave: config.mostrarRespuestas ? p.clave : null,
          explicacion: config.mostrarRespuestas ? p.explicacion : null,
        };
      });
    }

    return {
      intentoId: f.intento_id,
      asignacionId: f.id,
      titulo: f.titulo,
      numero: f.numero,
      nota,
      puntajeMaximo: f.puntaje_maximo,
      pendientes: f.pendientes,
      preguntas,
    };
  });
}

/**
 * Si la tarea es un examen con preguntas de este docente, a dónde se revisa. «Calificar» y el aviso de
 * Inicio apuntan a «por calificar», que no puede mostrar sus respuestas: la página redirige aquí.
 */
export async function rutaDeExamenConPreguntas(docenteId: string | null, asignacionId: string): Promise<string | null> {
  return enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<FilaAsignacion>(
      `SELECT ${COLUMNAS_ASIGNACION} ${DESDE_ASIGNACION}
        WHERE a.id = $1 AND a.tipo = 'examen' AND ${EXAMEN_DEL_DOCENTE}
          AND EXISTS (SELECT 1 FROM public.examen_pregunta q WHERE q.asignacion_id = a.id)`,
      [asignacionId, docenteId],
    );
    return rows[0] ? `/portal/profesor/clases/${claveDe(rows[0])}/examen/${rows[0].id}` : null;
  });
}

/** Para la tarjeta del aula: cuántas preguntas tiene cada examen (0 = flujo viejo de entrega). */
export const PREGUNTAS_DEL_EXAMEN = `(SELECT count(*) FROM public.examen_pregunta q WHERE q.asignacion_id = a.id)::int`;

export { COLUMNAS_PREGUNTA };

// ─── Plantillas ──────────────────────────────────────────────────────────────

export type PlantillaResumen = { id: string; titulo: string; preguntas: number; puntos: number; actualizada: string };

/** Las plantillas de esta persona, la más reciente primero. Son suyas aunque tenga permiso sobre todas las clases. */
export async function plantillasDelUsuario(usuarioId: string): Promise<PlantillaResumen[]> {
  return enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<PlantillaResumen>(
      `SELECT p.id, p.titulo, jsonb_array_length(p.preguntas) AS preguntas,
              coalesce((SELECT sum((q->>'puntos')::numeric) FROM jsonb_array_elements(p.preguntas) q), 0)::float8 AS puntos,
              p.updated_at::text AS actualizada
         FROM public.examen_plantilla p
        WHERE p.usuario_id = $1
        ORDER BY p.updated_at DESC
        LIMIT 200`,
      [usuarioId],
    );
    return rows;
  });
}

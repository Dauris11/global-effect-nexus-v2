"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import { registrar } from "@/lib/auditoria";
import { requerirRol, requerirUsuario } from "@/lib/auth";
import { enTransaccion } from "@/lib/db";
import {
  barajar,
  esPorPagina,
  esTipoPregunta,
  inicioDePagina,
  MAXIMO_INTENTOS,
  MAXIMO_OPCIONES,
  MAXIMO_PREGUNTAS,
  NAVEGACIONES,
  PRESENTACIONES,
  parsearFrase,
  REVISIONES,
  tamanoDePagina,
  CUENTA_INTENTO,
  validarPregunta,
  type ClavePregunta,
  type DatosPregunta,
  type ErrorPregunta,
  type Pregunta,
  type Presentacion,
  type Respuesta,
  type TipoPregunta,
} from "@/lib/examenes";
import { subirEntrega } from "@/lib/supabase/almacen";
import { formatosDeGrupos } from "@/lib/tareas-entrega";
import { INSCRITO_EN_ASIGNACION, revisarArchivoEntrega } from "@/server/compartidos/archivo-entrega";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { leerArchivo } from "@/server/subidas/leer";
import {
  cerrarIntento,
  cerrarVencidos,
  docenteDe,
  EXAMEN_DEL_DOCENTE,
  GRACIA_SEGUNDOS,
  preguntasDeExamen,
  reajustarPlazos,
  recalificarExamen,
  trasCalificarAMano,
} from "@/server/examenes/motor";

/**
 * Acciones de exámenes. Docente: armar preguntas, configurar y calificar a mano, siempre sobre exámenes de
 * SUS clases (`EXAMEN_DEL_DOCENTE` en el WHERE). Estudiante: empezar, contestar y entregar sus intentos,
 * con el estudiante sacado de la sesión. Ninguna respuesta del estudiante devuelve si acertó: eso solo se
 * ve en la revisión, y solo si el docente la habilita.
 */

export type ErrorExamen =
  | ErrorPregunta
  | "no_permitido"
  | "no_encontrado"
  | "invalido"
  | "con_intentos"
  | "sin_preguntas"
  | "sin_cierre"
  | "por_pagina"
  | "demasiadas"
  | "no_abierto"
  | "cerrado"
  | "sin_intentos"
  | "vencido"
  | "atras"
  | "formato_no_admitido"
  | "zip_ejecutable"
  | "muy_grande"
  | "error";

export type ResultadoExamen = { ok: true; id?: string; sigue?: true } | { ok: false; error: ErrorExamen };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_OPCION = /^[a-z0-9]{1,12}$/i;
const FECHA_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

const falla = (error: ErrorExamen): ResultadoExamen => ({ ok: false, error });

function refrescar() {
  revalidatePath("/[locale]/portal/profesor/clases", "layout");
  revalidatePath("/[locale]/portal/estudiante", "layout");
}

// ─── Docente ─────────────────────────────────────────────────────────────────

/** Lo que manda el constructor. Se reconstruye campo a campo: nada del cliente se guarda tal cual. */
export type PreguntaEntrada = {
  id?: string;
  tipo: TipoPregunta;
  enunciado: string;
  puntos: number;
  opciones?: { id: string; texto: string }[];
  correctas?: string[];
  valor?: boolean;
  aceptadas?: string[];
  /** llenar_frase: «La capital es [Santo Domingo|SD].» */
  frase?: string;
  numero?: number | null;
  tolerancia?: number | null;
  formatos?: string[];
  /** respuesta_escrita: la respuesta que espera el docente (opcional). */
  modelo?: string;
  explicacion?: string;
};

const textos = (lista: unknown, max: number, largo: number) =>
  (Array.isArray(lista) ? lista : []).map((t) => String(t ?? "").trim().slice(0, largo)).filter(Boolean).slice(0, max);

function armarPregunta(e: PreguntaEntrada): Omit<Pregunta, "id"> | null {
  if (!esTipoPregunta(e.tipo)) return null;
  const datos: DatosPregunta = {};
  const clave: ClavePregunta = {};

  switch (e.tipo) {
    case "verdadero_falso":
      if (typeof e.valor === "boolean") clave.valor = e.valor;
      break;
    case "seleccion_unica":
    case "seleccion_multiple": {
      const opciones = (Array.isArray(e.opciones) ? e.opciones : []).slice(0, MAXIMO_OPCIONES).map((o) => ({
        id: String(o?.id ?? ""),
        texto: String(o?.texto ?? "").trim().slice(0, 500),
      }));
      if (opciones.some((o) => !ID_OPCION.test(o.id)) || new Set(opciones.map((o) => o.id)).size !== opciones.length) return null;
      datos.opciones = opciones;
      clave.correctas = textos(e.correctas, MAXIMO_OPCIONES, 12).filter((c) => opciones.some((o) => o.id === c));
      break;
    }
    case "completar":
      clave.aceptadas = textos(e.aceptadas, 10, 200);
      break;
    case "llenar_frase": {
      const frase = parsearFrase(String(e.frase ?? "").slice(0, 2000));
      if (frase) {
        datos.partes = frase.partes;
        clave.huecos = frase.huecos.slice(0, 20).map((h) => h.slice(0, 10).map((a) => a.slice(0, 200)));
        datos.partes = datos.partes.slice(0, clave.huecos.length + 1);
      }
      break;
    }
    case "ejercicio":
      if (typeof e.numero === "number" && Number.isFinite(e.numero)) {
        clave.numero = e.numero;
        clave.tolerancia = typeof e.tolerancia === "number" && Number.isFinite(e.tolerancia) ? Math.abs(e.tolerancia) : 0;
      }
      break;
    case "respuesta_escrita": {
      const modelo = String(e.modelo ?? "").trim().slice(0, 5000);
      if (modelo) clave.modelo = modelo;
      break;
    }
    case "archivo":
      datos.formatos = formatosDeGrupos(textos(e.formatos, 4, 10));
      break;
  }

  return {
    tipo: e.tipo,
    enunciado: String(e.enunciado ?? "").trim().slice(0, 5000),
    puntos: Math.round(Number(e.puntos) * 100) / 100,
    datos,
    clave,
    explicacion: String(e.explicacion ?? "").trim().slice(0, 2000) || null,
  };
}

/** Bloquea el examen del docente para la transacción y dice si ya hay intentos. */
async function examenDelDocente(
  cliente: Parameters<Parameters<typeof enTransaccion>[0]>[0],
  docenteId: string | null,
  asignacionId: string,
) {
  const { rows } = await cliente.query<{ id: string; intentos: number; preguntas: number }>(
    `SELECT a.id,
            (SELECT count(*) FROM public.examen_intento i WHERE i.asignacion_id = a.id)::int AS intentos,
            (SELECT count(*) FROM public.examen_pregunta q WHERE q.asignacion_id = a.id)::int AS preguntas
       FROM public.asignacion a
      WHERE a.id = $1 AND a.tipo = 'examen' AND ${EXAMEN_DEL_DOCENTE}
      FOR UPDATE OF a`,
    [asignacionId, docenteId],
  );
  return rows[0] ?? null;
}

export async function guardarPreguntaExamen(asignacionId: string, entrada: PreguntaEntrada): Promise<ResultadoExamen> {
  const usuario = await requerirUsuario();
  const docenteId = docenteDe(usuario);
  if (docenteId === false) return falla("no_permitido");
  if (!UUID.test(asignacionId) || (entrada.id !== undefined && !UUID.test(entrada.id))) return falla("invalido");

  const pregunta = armarPregunta(entrada);
  if (!pregunta) return falla("invalido");
  const error = validarPregunta(pregunta);
  if (error) return falla(error);

  try {
    return await enTransaccion(async (cliente) => {
      const examen = await examenDelDocente(cliente, docenteId, asignacionId);
      if (!examen) return falla("no_encontrado");

      if (!entrada.id) {
        // Con intentos ya hechos, una pregunta nueva dejaría notas calculadas sobre otro examen.
        if (examen.intentos > 0) return falla("con_intentos");
        if (examen.preguntas >= MAXIMO_PREGUNTAS) return falla("demasiadas");
        const { rows } = await cliente.query<{ id: string }>(
          `INSERT INTO public.examen_pregunta (asignacion_id, orden, tipo, enunciado, puntos, datos, clave, explicacion)
           VALUES ($1, (SELECT coalesce(max(orden), 0) + 1 FROM public.examen_pregunta WHERE asignacion_id = $1),
                   $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [asignacionId, pregunta.tipo, pregunta.enunciado, pregunta.puntos, pregunta.datos, pregunta.clave, pregunta.explicacion],
        );
        return { ok: true, id: rows[0].id } as const;
      }

      const { rows: previas } = await cliente.query<{ tipo: string; datos: DatosPregunta }>(
        `SELECT tipo, datos FROM public.examen_pregunta WHERE id = $1 AND asignacion_id = $2`,
        [entrada.id, asignacionId],
      );
      const previa = previas[0];
      if (!previa) return falla("no_encontrado");
      // Con intentos se puede corregir la clave, los puntos y los textos, no la forma: las respuestas ya
      // guardadas apuntan a esas opciones y a esos huecos.
      if (examen.intentos > 0 && (previa.tipo !== pregunta.tipo || !mismaForma(previa.datos, pregunta.datos))) {
        return falla("con_intentos");
      }

      await cliente.query(
        `UPDATE public.examen_pregunta
            SET tipo = $3, enunciado = $4, puntos = $5, datos = $6, clave = $7, explicacion = $8
          WHERE id = $1 AND asignacion_id = $2`,
        [entrada.id, asignacionId, pregunta.tipo, pregunta.enunciado, pregunta.puntos, pregunta.datos, pregunta.clave, pregunta.explicacion],
      );
      if (examen.intentos > 0) await recalificarExamen(cliente, asignacionId);
      return { ok: true, id: entrada.id } as const;
    });
  } catch (e) {
    console.error("[examenes] no se pudo guardar la pregunta", e);
    return falla("error");
  } finally {
    refrescar();
  }
}

/** Mismas opciones (ids) y mismos huecos: el texto puede cambiar, la estructura no. */
function mismaForma(a: DatosPregunta, b: DatosPregunta): boolean {
  const ids = (d: DatosPregunta) => (d.opciones ?? []).map((o) => o.id).join(",");
  return ids(a) === ids(b) && (a.partes?.length ?? 0) === (b.partes?.length ?? 0);
}

export async function borrarPreguntaExamen(asignacionId: string, preguntaId: string): Promise<ResultadoExamen> {
  const usuario = await requerirUsuario();
  const docenteId = docenteDe(usuario);
  if (docenteId === false) return falla("no_permitido");
  if (!UUID.test(asignacionId) || !UUID.test(preguntaId)) return falla("invalido");

  const r = await enTransaccion(async (cliente) => {
    const examen = await examenDelDocente(cliente, docenteId, asignacionId);
    if (!examen) return falla("no_encontrado");
    if (examen.intentos > 0) return falla("con_intentos");
    await cliente.query(`DELETE FROM public.examen_pregunta WHERE id = $1 AND asignacion_id = $2`, [preguntaId, asignacionId]);
    return { ok: true } as const;
  });
  refrescar();
  return r;
}

export async function moverPreguntaExamen(asignacionId: string, preguntaId: string, hacia: "arriba" | "abajo"): Promise<ResultadoExamen> {
  const usuario = await requerirUsuario();
  const docenteId = docenteDe(usuario);
  if (docenteId === false) return falla("no_permitido");
  if (!UUID.test(asignacionId) || !UUID.test(preguntaId)) return falla("invalido");

  const r = await enTransaccion(async (cliente) => {
    const examen = await examenDelDocente(cliente, docenteId, asignacionId);
    if (!examen) return falla("no_encontrado");
    const ids = (await preguntasDeExamen(cliente, asignacionId)).map((p) => p.id);
    const i = ids.indexOf(preguntaId);
    const j = hacia === "arriba" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return { ok: true } as const;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await cliente.query(
      `UPDATE public.examen_pregunta q SET orden = o.n
         FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, n)
        WHERE q.id = o.id AND q.asignacion_id = $1`,
      [asignacionId, ids],
    );
    return { ok: true } as const;
  });
  refrescar();
  return r;
}

/**
 * Guarda cómo se toma el examen. La primera vez lo publica: desde ese momento los estudiantes pueden
 * entrar y se les avisa. Por eso exige al menos una pregunta.
 */
export async function guardarConfigExamen(asignacionId: string, datos: FormData): Promise<ResultadoExamen> {
  const usuario = await requerirUsuario();
  const docenteId = docenteDe(usuario);
  if (docenteId === false) return falla("no_permitido");
  if (!UUID.test(asignacionId)) return falla("invalido");

  const abre = String(datos.get("abre") ?? "").trim();
  const cierra = String(datos.get("cierra") ?? "").trim();
  const duracion = String(datos.get("duracion") ?? "").trim();
  const intentosMax = Number(datos.get("intentos_max") || 1);
  const cuenta = String(datos.get("cuenta_intento") ?? "mejor");
  const navegacion = String(datos.get("navegacion") ?? "libre");
  const pedida = String(datos.get("presentacion") ?? "una");
  // Con «solo hacia adelante» no hay «todas en una página»: se ven de a una aunque llegue otra cosa.
  const presentacion = navegacion === "secuencial" && pedida === "todas" ? "una" : pedida;
  const porPagina = presentacion === "varias" ? Number(datos.get("por_pagina")) : null;
  const revision = String(datos.get("revision") ?? "al_entregar");
  const si = (campo: string) => datos.get(campo) === "on" || datos.get(campo) === "true";

  if ((abre && !FECHA_LOCAL.test(abre)) || (cierra && !FECHA_LOCAL.test(cierra))) return falla("invalido");
  if (duracion && !(Number.isInteger(Number(duracion)) && Number(duracion) >= 1 && Number(duracion) <= 600)) return falla("invalido");
  if (!(Number.isInteger(intentosMax) && intentosMax >= 1 && intentosMax <= MAXIMO_INTENTOS)) return falla("invalido");
  if (!(CUENTA_INTENTO as readonly string[]).includes(cuenta)) return falla("invalido");
  if (!(NAVEGACIONES as readonly string[]).includes(navegacion)) return falla("invalido");
  if (!(PRESENTACIONES as readonly string[]).includes(presentacion)) return falla("invalido");
  if (porPagina !== null && !esPorPagina(porPagina)) return falla("por_pagina");
  if (!(REVISIONES as readonly string[]).includes(revision)) return falla("invalido");
  // «Al cerrar» sin fecha de cierre sería «nunca» sin decirlo.
  if (revision === "al_cerrar" && !cierra) return falla("sin_cierre");
  if (abre && cierra && abre >= cierra) return falla("invalido");

  try {
    const r = await enTransaccion(async (cliente) => {
      const examen = await examenDelDocente(cliente, docenteId, asignacionId);
      if (!examen) return { r: falla("no_encontrado"), nuevo: false };
      if (examen.preguntas === 0) return { r: falla("sin_preguntas"), nuevo: false };

      await cerrarVencidos(cliente, { asignacionId });
      await cliente.query(
        `UPDATE public.asignacion
            SET fecha_vencimiento = NULLIF($2, '')::timestamp AT TIME ZONE 'America/Santo_Domingo'
          WHERE id = $1`,
        [asignacionId, cierra],
      );
      const { rows } = await cliente.query<{ nuevo: boolean }>(
        `INSERT INTO public.examen_config (
           asignacion_id, abre_en, duracion_min, intentos_max, cuenta_intento, navegacion, revision,
           mostrar_respuestas, mostrar_nota, barajar_preguntas, barajar_opciones, presentacion, por_pagina
         ) VALUES ($1, NULLIF($2, '')::timestamp AT TIME ZONE 'America/Santo_Domingo', NULLIF($3, '')::int,
                   $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT (asignacion_id) DO UPDATE SET
           abre_en = EXCLUDED.abre_en, duracion_min = EXCLUDED.duracion_min, intentos_max = EXCLUDED.intentos_max,
           cuenta_intento = EXCLUDED.cuenta_intento, navegacion = EXCLUDED.navegacion, revision = EXCLUDED.revision,
           mostrar_respuestas = EXCLUDED.mostrar_respuestas, mostrar_nota = EXCLUDED.mostrar_nota,
           barajar_preguntas = EXCLUDED.barajar_preguntas, barajar_opciones = EXCLUDED.barajar_opciones,
           presentacion = EXCLUDED.presentacion, por_pagina = EXCLUDED.por_pagina
         RETURNING (xmax = 0) AS nuevo`,
        [asignacionId, abre, duracion, intentosMax, cuenta, navegacion, revision,
         si("mostrar_respuestas"), si("mostrar_nota"), si("barajar_preguntas"), si("barajar_opciones"), presentacion, porPagina],
      );
      await reajustarPlazos(cliente, asignacionId);
      // Cambiar «el mejor» por «el último» cambia la nota de quien ya lo tomó.
      if (examen.intentos > 0) await recalificarExamen(cliente, asignacionId);
      return { r: { ok: true } as ResultadoExamen, nuevo: rows[0]?.nuevo ?? false };
    });

    if (r.nuevo) await avisarExamenListo(asignacionId, usuario.id);
    if (r.r.ok) {
      await registrar({ usuarioId: usuario.id, accion: "examen.configurado", entidad: "asignacion", entidadId: asignacionId, datos: { publicado: r.nuevo } });
    }
    refrescar();
    return r.r;
  } catch (e) {
    console.error("[examenes] no se pudo guardar la configuración", e);
    return falla("error");
  }
}

async function avisarExamenListo(asignacionId: string, autorId: string) {
  await enTransaccion(async (cliente) => {
    await cliente.query(
      `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
       SELECT DISTINCT u.id, coalesce(m.nombre, m360.nombre, '') || ' · ' || a.titulo, a.titulo, 'tarea',
              '/portal/estudiante/examenes/' || a.id
         FROM public.asignacion a
         LEFT JOIN public.materia m ON m.id = a.materia_id
         LEFT JOIN public.materia_360 m360 ON m360.id = a.materia_360_id
         JOIN public.estudiante e ON
              EXISTS (SELECT 1 FROM public.inscripcion i WHERE i.materia_id = a.materia_id AND i.estudiante_id = e.id AND i.estado = 'activa')
           OR EXISTS (SELECT 1 FROM public.inscripcion_360 t WHERE t.materia_id = a.materia_360_id AND t.estudiante_id = e.id
                        AND t.estado IN ('prematriculada', 'cursando') AND (a.periodo_id IS NULL OR a.periodo_id = t.periodo_id))
         JOIN public.usuario u ON u.id = e.usuario_id
        WHERE a.id = $1 AND u.activo AND u.id <> $2`,
      [asignacionId, autorId],
    );
  });
}

/** Nota a mano de una pregunta (archivo, ejercicio abierto) o corrección de una automática. */
export async function calificarRespuestaExamen(
  intentoId: string,
  preguntaId: string,
  puntos: number,
  comentario: string,
): Promise<ResultadoExamen> {
  const usuario = await requerirUsuario();
  const docenteId = docenteDe(usuario);
  if (docenteId === false) return falla("no_permitido");
  if (!UUID.test(intentoId) || !UUID.test(preguntaId) || !Number.isFinite(puntos) || puntos < 0) return falla("invalido");

  // La campana guarda el texto ya armado, en el idioma de la Fundación.
  const aviso = (await getTranslations({ locale: "es", namespace: "examenes.revision" }))("finalReady");
  const r = await enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<{ maximo: number }>(
      `SELECT q.puntos::float8 AS maximo
         FROM public.examen_intento i
         JOIN public.asignacion a ON a.id = i.asignacion_id
         JOIN public.examen_pregunta q ON q.asignacion_id = a.id AND q.id = $3
        WHERE i.id = $1 AND i.estado <> 'en_curso' AND ${EXAMEN_DEL_DOCENTE}
        FOR UPDATE OF i`,
      [intentoId, docenteId, preguntaId],
    );
    const fila = rows[0];
    if (!fila) return falla("no_encontrado");
    if (puntos > fila.maximo) return falla("puntos");

    await cliente.query(
      `INSERT INTO public.examen_respuesta (intento_id, pregunta_id, puntos, correcta, comentario, revisada_por_id)
       VALUES ($1, $2, $3, $3 >= $4, NULLIF($5, ''), $6)
       ON CONFLICT (intento_id, pregunta_id) DO UPDATE SET
         puntos = EXCLUDED.puntos, correcta = EXCLUDED.correcta, comentario = EXCLUDED.comentario,
         revisada_por_id = EXCLUDED.revisada_por_id, updated_at = now()`,
      [intentoId, preguntaId, Math.round(puntos * 100) / 100, fila.maximo, comentario.trim().slice(0, 2000), usuario.id],
    );
    await trasCalificarAMano(cliente, intentoId, aviso);
    return { ok: true } as const;
  });
  if (r.ok) {
    await registrar({ usuarioId: usuario.id, accion: "examen.calificado_a_mano", entidad: "examen_intento", entidadId: intentoId, datos: { preguntaId, puntos } });
  }
  refrescar();
  return r;
}

// ─── Estudiante ──────────────────────────────────────────────────────────────

async function estudianteDeSesion(): Promise<string | null> {
  const usuario = await requerirRol(["estudiante"]);
  return (await estudianteDeUsuario(usuario.id)).id ?? null;
}

export async function iniciarIntentoExamen(asignacionId: string): Promise<ResultadoExamen> {
  const estudianteId = await estudianteDeSesion();
  if (!estudianteId || !UUID.test(asignacionId)) return falla("no_encontrado");

  try {
    return await enTransaccion(async (cliente) => {
      // Dos pestañas que pulsan «Empezar» a la vez: la segunda espera aquí y encuentra el intento abierto.
      await cliente.query(`SELECT pg_advisory_xact_lock(hashtext($1 || ':' || $2))`, [asignacionId, estudianteId]);

      const { rows } = await cliente.query<{
        abierto: boolean; cerrado: boolean; intentos_max: number; hechos: number; en_curso: string | null;
        barajar: boolean; preguntas: string[]; vence: string | null;
      }>(
        `SELECT (c.abre_en IS NULL OR c.abre_en <= now()) AS abierto,
                (a.fecha_vencimiento IS NOT NULL AND a.fecha_vencimiento <= now()) AS cerrado,
                c.intentos_max, c.barajar_preguntas AS barajar,
                (SELECT count(*) FROM public.examen_intento i WHERE i.asignacion_id = a.id AND i.estudiante_id = $2)::int AS hechos,
                (SELECT i.id FROM public.examen_intento i
                  WHERE i.asignacion_id = a.id AND i.estudiante_id = $2 AND i.estado = 'en_curso') AS en_curso,
                ARRAY(SELECT q.id FROM public.examen_pregunta q WHERE q.asignacion_id = a.id ORDER BY q.orden, q.created_at)::text[] AS preguntas,
                -- El reloj lo pone la base: el del teléfono del estudiante no cuenta.
                (CASE WHEN c.duracion_min IS NULL THEN a.fecha_vencimiento
                      ELSE least(now() + make_interval(mins => c.duracion_min), a.fecha_vencimiento) END)::text AS vence
           FROM public.asignacion a
           JOIN public.examen_config c ON c.asignacion_id = a.id
          WHERE a.id = $1 AND a.tipo = 'examen' AND ${INSCRITO_EN_ASIGNACION}`,
        [asignacionId, estudianteId],
      );
      const f = rows[0];
      if (!f || f.preguntas.length === 0) return falla("no_encontrado");
      if (f.en_curso) {
        // Uno abierto pero vencido se cierra y se sigue como si no existiera.
        const vencido = await cliente.query(
          `SELECT 1 FROM public.examen_intento WHERE id = $1 AND vence_en IS NOT NULL AND vence_en + make_interval(secs => $2) < now()`,
          [f.en_curso, GRACIA_SEGUNDOS],
        );
        if (vencido.rowCount === 0) return { ok: true, id: f.en_curso } as const;
        await cerrarIntento(cliente, f.en_curso);
      }
      if (!f.abierto) return falla("no_abierto");
      if (f.cerrado) return falla("cerrado");
      if (f.hechos >= f.intentos_max) return falla("sin_intentos");

      const id = randomUUID();
      const orden = f.barajar ? barajar(f.preguntas, id) : f.preguntas;
      await cliente.query(
        `INSERT INTO public.examen_intento (id, asignacion_id, estudiante_id, numero, orden_preguntas, vence_en)
         VALUES ($1, $2, $3, $4, $5::uuid[], $6::timestamptz)`,
        [id, asignacionId, estudianteId, f.hechos + 1, orden, f.vence],
      );
      return { ok: true, id } as const;
    });
  } catch (e) {
    console.error("[examenes] no se pudo empezar el intento", e);
    return falla("error");
  }
}

type IntentoAbierto = {
  id: string;
  asignacion_id: string;
  navegacion: string | null;
  presentacion: Presentacion | null;
  por_pagina: number | null;
  orden: string[];
  vencido: boolean;
  formatos: string[];
  limite_mb: number;
};

/** El intento abierto de este estudiante, bloqueado. Si se le acabó el tiempo, lo cierra y avisa. */
async function intentoAbierto(
  cliente: Parameters<Parameters<typeof enTransaccion>[0]>[0],
  intentoId: string,
  estudianteId: string,
): Promise<IntentoAbierto | ErrorExamen> {
  const { rows } = await cliente.query<IntentoAbierto>(
    `SELECT i.id, i.asignacion_id, c.navegacion, c.presentacion, c.por_pagina, i.orden_preguntas::text[] AS orden,
            (i.vence_en IS NOT NULL AND i.vence_en + make_interval(secs => $3) < now()) AS vencido,
            a.formatos_permitidos AS formatos, a.limite_mb
       FROM public.examen_intento i
       JOIN public.asignacion a ON a.id = i.asignacion_id
       LEFT JOIN public.examen_config c ON c.asignacion_id = a.id
      WHERE i.id = $1 AND i.estudiante_id = $2 AND i.estado = 'en_curso'
      FOR UPDATE OF i`,
    [intentoId, estudianteId, GRACIA_SEGUNDOS],
  );
  const f = rows[0];
  if (!f) return "cerrado";
  if (f.vencido) {
    await cerrarIntento(cliente, f.id);
    return "vencido";
  }
  return f;
}

/** En «solo hacia adelante», no se guarda en una pantalla anterior a la última a la que se llegó. */
async function puedeTocar(
  cliente: Parameters<Parameters<typeof enTransaccion>[0]>[0],
  intento: IntentoAbierto,
  preguntaId: string,
): Promise<boolean> {
  const posicion = intento.orden.indexOf(preguntaId);
  if (posicion < 0) return false;
  if (intento.navegacion !== "secuencial") return true;
  const { rows } = await cliente.query<{ pregunta_id: string }>(
    `SELECT pregunta_id FROM public.examen_respuesta WHERE intento_id = $1`,
    [intento.id],
  );
  const masLejos = rows.reduce((max, r) => Math.max(max, intento.orden.indexOf(r.pregunta_id)), -1);
  return posicion >= inicioDePagina(masLejos, tamanoDePagina(intento.presentacion ?? "una", intento.por_pagina, intento.orden.length));
}

/** Limpia la respuesta según el tipo: solo lo que ese tipo admite, con topes. null = en blanco. */
function respuestaLimpia(tipo: TipoPregunta, datos: DatosPregunta, r: Respuesta | null): Respuesta | null {
  if (!r) return null;
  switch (tipo) {
    case "verdadero_falso":
      return typeof r.valor === "boolean" ? { valor: r.valor } : null;
    case "seleccion_unica":
    case "seleccion_multiple": {
      const ids = new Set((datos.opciones ?? []).map((o) => o.id));
      const elegidas = [...new Set((Array.isArray(r.elegidas) ? r.elegidas : []).map(String))].filter((e) => ids.has(e));
      const tope = tipo === "seleccion_unica" ? elegidas.slice(0, 1) : elegidas;
      return tope.length ? { elegidas: tope } : null;
    }
    case "completar": {
      const texto = String(r.texto ?? "").slice(0, 500);
      return texto.trim() ? { texto } : null;
    }
    case "llenar_frase": {
      const n = Math.max(0, (datos.partes?.length ?? 1) - 1);
      const huecos = Array.from({ length: n }, (_, i) => String(r.huecos?.[i] ?? "").slice(0, 200));
      return huecos.some((h) => h.trim()) ? { huecos } : null;
    }
    case "respuesta_escrita": {
      const texto = String(r.texto ?? "").slice(0, 10000);
      return texto.trim() ? { texto } : null;
    }
    case "ejercicio": {
      const texto = String(r.texto ?? "").slice(0, 5000);
      return texto.trim() ? { texto } : null;
    }
    default:
      return null;
  }
}

/** Deja la marca de que se llegó a una pregunta sin tocar lo que ya tuviera. */
async function marcarVista(cliente: Parameters<Parameters<typeof enTransaccion>[0]>[0], intentoId: string, preguntaId: string) {
  await cliente.query(
    `INSERT INTO public.examen_respuesta (intento_id, pregunta_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [intentoId, preguntaId],
  );
}

/** Guarda una respuesta mientras se contesta. Devuelve solo si se guardó, nunca si está bien. */
export async function guardarRespuestaExamen(
  intentoId: string,
  preguntaId: string,
  respuesta: Respuesta | null,
  /** «Solo hacia adelante»: la pregunta a la que se pasa. Se marca para que recargar no devuelva a esta. */
  avanzaA?: string,
): Promise<ResultadoExamen> {
  const estudianteId = await estudianteDeSesion();
  if (!estudianteId || !UUID.test(intentoId) || !UUID.test(preguntaId)) return falla("no_encontrado");
  if (avanzaA !== undefined && !UUID.test(avanzaA)) return falla("invalido");

  try {
    return await enTransaccion(async (cliente) => {
      const intento = await intentoAbierto(cliente, intentoId, estudianteId);
      if (typeof intento === "string") return falla(intento);
      if (!(await puedeTocar(cliente, intento, preguntaId))) return falla("atras");

      const { rows } = await cliente.query<{ tipo: TipoPregunta; datos: DatosPregunta }>(
        `SELECT tipo, datos FROM public.examen_pregunta WHERE id = $1 AND asignacion_id = $2`,
        [preguntaId, intento.asignacion_id],
      );
      if (!rows[0]) return falla("invalido");
      if (avanzaA && intento.orden.indexOf(avanzaA) > intento.orden.indexOf(preguntaId)) {
        await marcarVista(cliente, intentoId, avanzaA);
      }
      // Una pregunta de archivo se contesta con `subirArchivoExamen`; aquí solo deja la marca de que se pasó
      // por ella (en «solo hacia adelante» eso fija hasta dónde se llegó) sin tocar el archivo.
      if (rows[0].tipo === "archivo") {
        await marcarVista(cliente, intentoId, preguntaId);
        return { ok: true } as const;
      }

      await cliente.query(
        `INSERT INTO public.examen_respuesta (intento_id, pregunta_id, respuesta)
         VALUES ($1, $2, $3)
         ON CONFLICT (intento_id, pregunta_id) DO UPDATE SET respuesta = EXCLUDED.respuesta, updated_at = now()`,
        [intentoId, preguntaId, respuestaLimpia(rows[0].tipo, rows[0].datos, respuesta)],
      );
      return { ok: true } as const;
    });
  } catch (e) {
    console.error("[examenes] no se pudo guardar la respuesta", e);
    return falla("error");
  }
}

/** Archivo de una pregunta práctica: misma revisión que una entrega (formato, tamaño, ZIP sin programas). */
export async function subirArchivoExamen(datos: FormData): Promise<ResultadoExamen> {
  // La misma puerta que `estudianteDeSesion`, pero aquí hace falta el `usuario.id`: es el dueño de la subida.
  const usuario = await requerirRol(["estudiante"]);
  const estudianteId = (await estudianteDeUsuario(usuario.id)).id ?? null;
  const intentoId = String(datos.get("intento") ?? "");
  const preguntaId = String(datos.get("pregunta") ?? "");
  if (!estudianteId || !UUID.test(intentoId) || !UUID.test(preguntaId)) return falla("no_encontrado");
  // Subida directa (`CampoArchivo`) o `File` de los de antes: `leerArchivo` acepta los dos.
  const leido = await leerArchivo(datos, "archivo", usuario.id);
  if (leido.invalido) return falla("error");
  const archivo = leido.archivo;
  if (!archivo) return falla("invalido");

  try {
    const r = await enTransaccion(async (cliente) => {
      const intento = await intentoAbierto(cliente, intentoId, estudianteId);
      if (typeof intento === "string") return falla(intento);
      if (!(await puedeTocar(cliente, intento, preguntaId))) return falla("atras");

      const { rows } = await cliente.query<{ datos: DatosPregunta }>(
        `SELECT datos FROM public.examen_pregunta WHERE id = $1 AND asignacion_id = $2 AND tipo = 'archivo'`,
        [preguntaId, intento.asignacion_id],
      );
      if (!rows[0]) return falla("invalido");

      const formatos = rows[0].datos.formatos?.length ? rows[0].datos.formatos : intento.formatos;
      const revisado = await revisarArchivoEntrega(archivo, formatos, intento.limite_mb);
      if (!revisado.ok) return falla(revisado.motivo);

      // Ruta con ids de la base, nunca con el nombre que eligió el estudiante.
      const subida = await subirEntrega(`examenes/${intento.asignacion_id}/${intentoId}/${preguntaId}.${revisado.extension}`, archivo, revisado.tipo);
      if (!subida.ok) return falla("error");

      await cliente.query(
        `INSERT INTO public.examen_respuesta (intento_id, pregunta_id, archivo_url, archivo_nombre)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (intento_id, pregunta_id) DO UPDATE SET
           archivo_url = EXCLUDED.archivo_url, archivo_nombre = EXCLUDED.archivo_nombre, updated_at = now()`,
        [intentoId, preguntaId, subida.ruta, revisado.nombre],
      );
      return { ok: true } as const;
    });
    // Fuera de la transacción: solo si la respuesta quedó guardada sobra la copia temporal.
    if (r.ok) await leido.soltar();
    return r;
  } catch (e) {
    console.error("[examenes] no se pudo subir el archivo", e);
    return falla("error");
  }
}

/**
 * `porTiempo`: no la pide el estudiante sino el reloj de su pantalla al llegar a cero. Si el docente alargó el plazo, esa
 * pantalla aún no lo sabe: no se entrega y se le dice que siga.
 */
export async function entregarIntentoExamen(intentoId: string, porTiempo = false): Promise<ResultadoExamen> {
  const estudianteId = await estudianteDeSesion();
  if (!estudianteId || !UUID.test(intentoId)) return falla("no_encontrado");

  try {
    const r = await enTransaccion(async (cliente) => {
      const intento = await intentoAbierto(cliente, intentoId, estudianteId);
      // Si ya se cerró por tiempo, para el estudiante es lo mismo: está entregado.
      if (intento === "vencido") return { ok: true, id: intentoId } as const;
      if (typeof intento === "string") return falla(intento);
      // Cinco segundos de margen: el reloj de la pantalla redondea y puede adelantarse un poco.
      const { rows } = await cliente.query<{ sigue: boolean }>("SELECT coalesce(vence_en > now() + interval '5 seconds', true) AS sigue FROM public.examen_intento WHERE id = $1", [intentoId]);
      if (porTiempo === true && rows[0].sigue) return { ok: true, id: intentoId, sigue: true } as const;
      await cerrarIntento(cliente, intentoId);
      return { ok: true, id: intentoId } as const;
    });
    refrescar();
    return r;
  } catch (e) {
    console.error("[examenes] no se pudo entregar el intento", e);
    return falla("error");
  }
}

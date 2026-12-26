"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { enTransaccion } from "@/lib/db";
import { configDePlantilla, MAXIMO_PREGUNTAS, preguntasDePlantilla, type ConfigPlantilla } from "@/lib/examenes";
import { docenteDe, EXAMEN_DEL_DOCENTE, preguntasDeExamen } from "@/server/examenes/motor";

/**
 * Plantillas de examen. Una plantilla es una COPIA (preguntas con su clave y ajustes sin fechas) que pertenece
 * a quien la guardó: solo esa persona la lista, la usa o la borra, aunque tenga permiso sobre todas las clases.
 * Guardar se puede siempre (lo normal es guardarla después de que la clase lo tomó); usarla, solo en un
 * examen sin intentos, y nunca lo publica: deja los ajustes como punto de partida y el docente publica.
 */

export type ErrorPlantilla = "no_permitido" | "no_encontrado" | "invalido" | "sin_preguntas" | "con_intentos" | "demasiadas" | "error";
export type ResultadoPlantilla = { ok: true; id?: string; n?: number } | { ok: false; error: ErrorPlantilla };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const falla = (error: ErrorPlantilla): ResultadoPlantilla => ({ ok: false, error });

function refrescar() {
  revalidatePath("/[locale]/portal/profesor/clases", "layout");
}

export async function guardarPlantillaExamen(asignacionId: string, tituloEntrada: string): Promise<ResultadoPlantilla> {
  const usuario = await requerirUsuario();
  const docenteId = docenteDe(usuario);
  if (docenteId === false) return falla("no_permitido");
  const titulo = String(tituloEntrada ?? "").trim().slice(0, 160);
  if (!UUID.test(asignacionId) || !titulo) return falla("invalido");

  try {
    const r = await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query<{
        duracion_min: number | null; intentos_max: number | null; cuenta_intento: string | null; navegacion: string | null;
        presentacion: string | null; por_pagina: number | null; revision: string | null; mostrar_respuestas: boolean | null; mostrar_nota: boolean | null;
        barajar_preguntas: boolean | null; barajar_opciones: boolean | null; origen: unknown;
      }>(
        `SELECT c.duracion_min, c.intentos_max, c.cuenta_intento, c.navegacion, c.presentacion, c.por_pagina, c.revision,
                c.mostrar_respuestas, c.mostrar_nota, c.barajar_preguntas, c.barajar_opciones,
                (SELECT o.config FROM public.examen_origen o WHERE o.asignacion_id = a.id) AS origen
           FROM public.asignacion a
           LEFT JOIN public.examen_config c ON c.asignacion_id = a.id
          WHERE a.id = $1 AND a.tipo = 'examen' AND ${EXAMEN_DEL_DOCENTE}`,
        [asignacionId, docenteId],
      );
      const f = rows[0];
      if (!f) return falla("no_encontrado");
      const preguntas = await preguntasDeExamen(cliente, asignacionId);
      if (preguntas.length === 0) return falla("sin_preguntas");

      // Sin publicar todavía, los ajustes que valen son los que trajo otra plantilla (o los de fábrica).
      const config: ConfigPlantilla = f.intentos_max === null
        ? configDePlantilla(f.origen)
        : configDePlantilla({
            duracionMin: f.duracion_min, intentosMax: f.intentos_max, cuentaIntento: f.cuenta_intento,
            navegacion: f.navegacion, presentacion: f.presentacion, porPagina: f.por_pagina, revision: f.revision,
            mostrarRespuestas: f.mostrar_respuestas, mostrarNota: f.mostrar_nota,
            barajarPreguntas: f.barajar_preguntas, barajarOpciones: f.barajar_opciones,
          });
      const copia = preguntas.map(({ tipo, enunciado, puntos, datos, clave, explicacion }) => ({ tipo, enunciado, puntos, datos, clave, explicacion }));

      const { rows: creada } = await cliente.query<{ id: string }>(
        `INSERT INTO public.examen_plantilla (usuario_id, titulo, config, preguntas) VALUES ($1, $2, $3, $4::jsonb) RETURNING id`,
        [usuario.id, titulo, config, JSON.stringify(copia)],
      );
      return { ok: true, id: creada[0].id, n: copia.length } as const;
    });
    if (r.ok) {
      await registrar({ usuarioId: usuario.id, accion: "examen.plantilla_guardada", entidad: "examen_plantilla", entidadId: r.id, datos: { asignacionId, preguntas: r.n } });
      refrescar();
    }
    return r;
  } catch (e) {
    console.error("[examenes] no se pudo guardar la plantilla", e);
    return falla("error");
  }
}

/** Copia las preguntas de la plantilla al final del examen y deja sus ajustes listos para publicar. */
export async function usarPlantillaExamen(asignacionId: string, plantillaId: string): Promise<ResultadoPlantilla> {
  const usuario = await requerirUsuario();
  const docenteId = docenteDe(usuario);
  if (docenteId === false) return falla("no_permitido");
  if (!UUID.test(asignacionId) || !UUID.test(plantillaId)) return falla("invalido");

  try {
    const r = await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query<{ intentos: number; preguntas: number; publicado: boolean }>(
        `SELECT (SELECT count(*) FROM public.examen_intento i WHERE i.asignacion_id = a.id)::int AS intentos,
                (SELECT count(*) FROM public.examen_pregunta q WHERE q.asignacion_id = a.id)::int AS preguntas,
                EXISTS (SELECT 1 FROM public.examen_config c WHERE c.asignacion_id = a.id) AS publicado
           FROM public.asignacion a
          WHERE a.id = $1 AND a.tipo = 'examen' AND ${EXAMEN_DEL_DOCENTE}
          FOR UPDATE OF a`,
        [asignacionId, docenteId],
      );
      const examen = rows[0];
      if (!examen) return falla("no_encontrado");
      // Con intentos hechos, preguntas nuevas dejarían notas calculadas sobre otro examen.
      if (examen.intentos > 0) return falla("con_intentos");

      const { rows: plantillas } = await cliente.query<{ config: unknown; preguntas: unknown }>(
        `SELECT config, preguntas FROM public.examen_plantilla WHERE id = $1 AND usuario_id = $2`,
        [plantillaId, usuario.id],
      );
      const plantilla = plantillas[0];
      if (!plantilla) return falla("no_encontrado");
      const preguntas = preguntasDePlantilla(plantilla.preguntas);
      if (preguntas.length === 0) return falla("sin_preguntas");
      if (examen.preguntas + preguntas.length > MAXIMO_PREGUNTAS) return falla("demasiadas");

      for (const p of preguntas) {
        await cliente.query(
          `INSERT INTO public.examen_pregunta (asignacion_id, orden, tipo, enunciado, puntos, datos, clave, explicacion)
           VALUES ($1, (SELECT coalesce(max(orden), 0) + 1 FROM public.examen_pregunta WHERE asignacion_id = $1),
                   $2, $3, $4, $5, $6, $7)`,
          [asignacionId, p.tipo, p.enunciado, p.puntos, p.datos, p.clave, p.explicacion],
        );
      }
      // Publicado ya, sus ajustes son los que el docente eligió para esta clase: no se pisan.
      if (!examen.publicado) {
        await cliente.query(
          `INSERT INTO public.examen_origen (asignacion_id, plantilla_id, config) VALUES ($1, $2, $3)
           ON CONFLICT (asignacion_id) DO UPDATE SET plantilla_id = EXCLUDED.plantilla_id, config = EXCLUDED.config`,
          [asignacionId, plantillaId, configDePlantilla(plantilla.config)],
        );
      }
      return { ok: true, n: preguntas.length } as const;
    });
    if (r.ok) {
      await registrar({ usuarioId: usuario.id, accion: "examen.plantilla_usada", entidad: "asignacion", entidadId: asignacionId, datos: { plantillaId, preguntas: r.n } });
      refrescar();
    }
    return r;
  } catch (e) {
    console.error("[examenes] no se pudo usar la plantilla", e);
    return falla("error");
  }
}

export async function borrarPlantillaExamen(plantillaId: string): Promise<ResultadoPlantilla> {
  const usuario = await requerirUsuario();
  if (docenteDe(usuario) === false) return falla("no_permitido");
  if (!UUID.test(plantillaId)) return falla("invalido");
  try {
    const r = await enTransaccion(async (cliente) => {
      const { rowCount } = await cliente.query(`DELETE FROM public.examen_plantilla WHERE id = $1 AND usuario_id = $2`, [plantillaId, usuario.id]);
      return rowCount ? ({ ok: true } as const) : falla("no_encontrado");
    });
    if (r.ok) {
      await registrar({ usuarioId: usuario.id, accion: "examen.plantilla_borrada", entidad: "examen_plantilla", entidadId: plantillaId });
      refrescar();
    }
    return r;
  } catch (e) {
    console.error("[examenes] no se pudo borrar la plantilla", e);
    return falla("error");
  }
}

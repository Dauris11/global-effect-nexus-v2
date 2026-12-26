"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { claveDeClase } from "@/lib/clases";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { usuarioTienePermiso } from "@/lib/rbac";
import { notificarUsuario } from "@/server/compartidos/notificaciones";
import { nombreDistinguible } from "@/server/estudiantes/homonimos";

/**
 * Inscripción en lote de Global Effect 360 desde la materia (`academico.escribir`).
 *
 * Antes la Fundación inscribía de uno en uno desde cada expediente y sin mirar el cupo. Aquí se marcan
 * varios becados y se inscriben de una vez en un período y una tanda, con las mismas reglas que la
 * prematrícula del estudiante: una materia por tanda, una aprobada no se repite y el cupo de la materia
 * es el del período (`cupo_maximo`). La materia se bloquea (`FOR UPDATE`) para que una prematrícula a la
 * vez no se lleve el último cupo. Si no caben todos, entran por el orden de la lista y el resto se
 * devuelve por nombre: nunca se pasa del cupo en silencio.
 */

export type Inscrito360 = { id: string; nombre: string; estado: string; ronda: number };

export type Candidato360 = {
  id: string;
  nombre: string;
  /** Ya tiene otra materia de 360 en esa tanda del período. */
  tanda1: boolean;
  tanda2: boolean;
};

export type DatosInscripcion360 = {
  cupo: number;
  ocupado: number;
  inscritos: Inscrito360[];
  candidatos: Candidato360[];
};

export type ResultadoLote360 = {
  estado: "ok" | "no_permitido" | "invalida" | "error";
  inscritos?: number;
  sinCupo?: string[];
  conflicto?: string[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAXIMO_LOTE = 200;

async function puerta() {
  const usuario = await requerirUsuario();

  return usuarioTienePermiso(usuario, "academico.escribir") ? usuario : null;
}

/** Quién está en la materia ese período, cuánto cupo queda y a quién se puede inscribir. */
export async function cargarInscritos360(materiaId: string, periodoId: string): Promise<DatosInscripcion360 | null> {
  if (!(await puerta()) || !UUID.test(materiaId) || !UUID.test(periodoId)) return null;

  const [materia, inscritos, candidatos] = await Promise.all([
    consultarUna<{ cupo: number }>(`SELECT coalesce(cupo_maximo, 30)::int AS cupo FROM materia_360 WHERE id = $1`, [
      materiaId,
    ]),
    consultar<Inscrito360>(
      `SELECT i.id, ${nombreDistinguible("e")} AS nombre, i.estado, i.ronda
         FROM inscripcion_360 i
         JOIN estudiante e ON e.id = i.estudiante_id
        WHERE i.materia_id = $1 AND i.periodo_id = $2
        ORDER BY (i.estado = 'retirada'), e.nombre`,
      [materiaId, periodoId],
    ),
    // Becados activos que no están en la materia ese período ni la tienen aprobada.
    consultar<Candidato360>(
      `SELECT e.id, ${nombreDistinguible("e")} AS nombre,
              EXISTS (SELECT 1 FROM inscripcion_360 o WHERE o.estudiante_id = e.id AND o.periodo_id = $2
                         AND o.ronda = 1 AND o.estado <> 'retirada') AS tanda1,
              EXISTS (SELECT 1 FROM inscripcion_360 o WHERE o.estudiante_id = e.id AND o.periodo_id = $2
                         AND o.ronda = 2 AND o.estado <> 'retirada') AS tanda2
         FROM estudiante e
        WHERE e.estado = 'activo'
          AND NOT EXISTS (SELECT 1 FROM inscripcion_360 i WHERE i.estudiante_id = e.id AND i.materia_id = $1
                             AND ((i.periodo_id = $2 AND i.estado <> 'retirada') OR i.estado = 'aprobada'))
        ORDER BY e.nombre`,
      [materiaId, periodoId],
    ),
  ]);

  if (!materia) return null;

  return {
    cupo: materia.cupo,
    ocupado: inscritos.filter((i) => i.estado === "prematriculada" || i.estado === "cursando").length,
    inscritos,
    candidatos,
  };
}

export async function inscribirLote360(
  materiaId: string,
  periodoId: string,
  ronda: number,
  estudianteIds: string[],
): Promise<ResultadoLote360> {
  const usuario = await puerta();

  if (!usuario) return { estado: "no_permitido" };

  const ids = [...new Set(estudianteIds)];

  if (
    !UUID.test(materiaId) ||
    !UUID.test(periodoId) ||
    (ronda !== 1 && ronda !== 2) ||
    ids.length === 0 ||
    ids.length > MAXIMO_LOTE ||
    !ids.every((id) => UUID.test(id))
  ) {
    return { estado: "invalida" };
  }

  try {
    const r = await enTransaccion(async (cliente) => {
      const { rows: materias } = await cliente.query<{ nombre: string; cupo: number; empezo: boolean }>(
        `SELECT m.nombre, coalesce(m.cupo_maximo, 30)::int AS cupo,
                coalesce(p.fecha_inicio <= ${SQL_HOY_RD}, false) AS empezo
           FROM materia_360 m, periodo p
          WHERE m.id = $1 AND m.activa AND p.id = $2
            FOR UPDATE OF m`,
        [materiaId, periodoId],
      );
      const materia = materias[0];

      if (!materia) return null;

      const { rows: ocupacion } = await cliente.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM inscripcion_360
          WHERE materia_id = $1 AND periodo_id = $2 AND estado IN ('prematriculada', 'cursando')`,
        [materiaId, periodoId],
      );
      let libres = materia.cupo - ocupacion[0].n;

      // El orden de la lista es el de quien la armó: si no caben todos, entran los primeros.
      const { rows: estudiantes } = await cliente.query<{ id: string; nombre: string; usuario_id: string | null; bloqueo: boolean }>(
        `SELECT e.id, e.nombre, e.usuario_id,
                EXISTS (SELECT 1 FROM inscripcion_360 o WHERE o.estudiante_id = e.id AND o.estado <> 'retirada'
                          AND ((o.periodo_id = $2 AND (o.ronda = $3 OR o.materia_id = $4)) OR (o.materia_id = $4 AND o.estado = 'aprobada'))
                       ) AS bloqueo
           FROM unnest($1::uuid[]) WITH ORDINALITY AS l(id, n)
           JOIN estudiante e ON e.id = l.id AND e.estado = 'activo'
          ORDER BY l.n`,
        [ids, periodoId, ronda, materiaId],
      );

      const estado = materia.empezo ? "cursando" : "prematriculada";
      const hechos: { id: string; usuarioId: string | null }[] = [];
      const sinCupo: string[] = [];
      const conflicto: string[] = [];

      for (const e of estudiantes) {
        if (e.bloqueo) {
          conflicto.push(e.nombre);
          continue;
        }
        if (libres <= 0) {
          sinCupo.push(e.nombre);
          continue;
        }

        // Una fila `retirada` de esta materia y período se reaprovecha, como en la prematrícula.
        const { rows } = await cliente.query<{ id: string }>(
          `INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, ronda, estado)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (estudiante_id, materia_id, periodo_id)
           DO UPDATE SET estado = EXCLUDED.estado, ronda = EXCLUDED.ronda, nota = NULL,
                         decidida_por = NULL, decidida_en = NULL, updated_at = now()
                   WHERE inscripcion_360.estado = 'retirada'
           RETURNING id`,
          [e.id, materiaId, periodoId, ronda, estado],
        );

        if (rows[0]) {
          libres -= 1;
          hechos.push({ id: e.id, usuarioId: e.usuario_id });
        } else {
          conflicto.push(e.nombre);
        }
      }

      return { materia: materia.nombre, hechos, sinCupo, conflicto };
    });

    if (!r) return { estado: "invalida" };

    if (r.hechos.length > 0) {
      await registrar({
        usuarioId: usuario.id,
        accion: "360.inscripcion_lote",
        entidad: "materia_360",
        entidadId: materiaId,
        datos: { periodoId, ronda, estudiantes: r.hechos.map((h) => h.id), sinCupo: r.sinCupo.length },
      });
      await avisar(r.hechos, materiaId, r.materia);
    }

    revalidatePath("/[locale]/academico/global-effect-360/prematricula", "page");
    revalidatePath("/[locale]/academico/global-effect-360", "page");
    revalidatePath("/[locale]/portal/estudiante/clases", "page");

    return { estado: "ok", inscritos: r.hechos.length, sinCupo: r.sinCupo, conflicto: r.conflicto };
  } catch (error) {
    console.error("[360] no se pudo inscribir en lote", error);
    return { estado: "error" };
  }
}

/** A cada estudiante, en su idioma. Un fallo aquí no deshace la inscripción. */
async function avisar(hechos: { usuarioId: string | null }[], materiaId: string, materia: string) {
  const usuarios = hechos.map((h) => h.usuarioId).filter((u): u is string => Boolean(u));

  if (usuarios.length === 0) return;

  try {
    const destinos = await consultar<{ id: string; idioma: string }>(
      `SELECT id, idioma FROM usuario WHERE id = ANY($1::uuid[]) AND activo`,
      [usuarios],
    );
    const textos = {
      es: await getTranslations({ locale: "es", namespace: "academic.avisoEstudiante" }),
      en: await getTranslations({ locale: "en", namespace: "academic.avisoEstudiante" }),
    };

    for (const d of destinos) {
      const t = textos[d.idioma === "en" ? "en" : "es"];

      await notificarUsuario({
        usuarioId: d.id,
        titulo: t("inscrito.titulo"),
        mensaje: t("inscrito.mensaje", { materia }),
        enlace: `/portal/estudiante/clases/${claveDeClase("g360", materiaId)}`,
      });
    }
  } catch (error) {
    console.error("[360] no se pudo avisar a los inscritos", error);
  }
}

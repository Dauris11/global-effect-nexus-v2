"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { claveDeClase } from "@/lib/clases";
import { consultar, consultarUna } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { notificarUsuario } from "@/server/compartidos/notificaciones";
import { topeCreditosDelEstudiante } from "@/server/universidades/reglas";
import { nombreDistinguible } from "@/server/estudiantes/homonimos";

/**
 * Inscripciones de una materia universitaria hechas por la Fundación (`academico.escribir`).
 *
 * El estudiante se inscribe solo desde su prematrícula y solo con la ventana abierta; coordinación necesita
 * además inscribir fuera de la ventana (quien llegó tarde, quien se equivocó), retirar y reactivar. Aquí no se
 * BORRA nada: retirar deja la fila en `retirada`, que es historial; una inscripción ya calificada (aprobada o
 * reprobada) no se toca desde aquí, porque su nota es del docente. El tope de créditos de la universidad se
 * respeta igual que en la prematrícula: es un parámetro editable en la ficha de la universidad, no una
 * sugerencia, y si hay que pasarlo se sube el tope.
 */

export type InscritoMateria = {
  id: string;
  estudianteId: string;
  nombre: string;
  estado: string;
  notaFinal: number | null;
};

export type CandidatoMateria = { id: string; nombre: string };

export type EstadoInscripcionAdmin = {
  estado: "ok" | "no_permitido" | "invalida" | "sin_periodo" | "tope_creditos" | "calificada" | "error";
  tope?: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function puerta() {
  const usuario = await requerirUsuario();

  return usuarioTienePermiso(usuario, "academico.escribir") ? usuario : null;
}

/** Quién está en la materia y a quién se puede inscribir (becados activos que aún no están en ella). */
export async function cargarInscritosMateria(
  materiaId: string,
): Promise<{ inscritos: InscritoMateria[]; candidatos: CandidatoMateria[] } | null> {
  if (!(await puerta()) || !UUID.test(materiaId)) return null;

  const [inscritos, candidatos] = await Promise.all([
    consultar<InscritoMateria>(
      `SELECT i.id, e.id AS "estudianteId", ${nombreDistinguible("e")} AS nombre, i.estado, i.nota_final::float AS "notaFinal"
         FROM inscripcion i
         JOIN materia m ON m.id = i.materia_id AND m.periodo_id = i.periodo_id
         JOIN estudiante e ON e.id = i.estudiante_id
        WHERE i.materia_id = $1
        ORDER BY (i.estado = 'retirada'), e.nombre`,
      [materiaId],
    ),
    consultar<CandidatoMateria>(
      `SELECT e.id, ${nombreDistinguible("e")} AS nombre
         FROM estudiante e
        WHERE e.estado = 'activo'
          AND NOT EXISTS (
            SELECT 1 FROM inscripcion i JOIN materia m ON m.id = i.materia_id AND m.periodo_id = i.periodo_id
             WHERE i.materia_id = $1 AND i.estudiante_id = e.id)
        ORDER BY e.nombre`,
      [materiaId],
    ),
  ]);

  return { inscritos, candidatos };
}

/** ¿Cabe la materia en el tope de créditos del estudiante para el período de la materia? */
async function cabeEnTope(estudianteId: string, materiaId: string): Promise<{ cabe: boolean; tope: number }> {
  const { tope } = await topeCreditosDelEstudiante(estudianteId);
  const fila = await consultarUna<{ cabe: boolean }>(
    `SELECT (SELECT coalesce(sum(coalesce(m2.creditos, 0)), 0)
               FROM inscripcion i2 JOIN materia m2 ON m2.id = i2.materia_id
              WHERE i2.estudiante_id = $1 AND i2.periodo_id = m.periodo_id AND i2.estado = 'activa'
                AND i2.materia_id <> m.id)
            + coalesce(m.creditos, 0) <= $3 AS cabe
       FROM materia m WHERE m.id = $2`,
    [estudianteId, materiaId, tope],
  );

  return { cabe: Boolean(fila?.cabe), tope };
}

/** Inscribe a un becado en la materia (en su período), o reactiva su inscripción retirada. */
export async function inscribirEnMateriaAdmin(materiaId: string, estudianteId: string): Promise<EstadoInscripcionAdmin> {
  const usuario = await puerta();

  if (!usuario) return { estado: "no_permitido" };
  if (!UUID.test(materiaId) || !UUID.test(estudianteId)) return { estado: "invalida" };

  const materia = await consultarUna<{ periodo_id: string | null; nombre: string }>(
    `SELECT periodo_id, nombre FROM materia WHERE id = $1`,
    [materiaId],
  );

  if (!materia) return { estado: "invalida" };
  if (!materia.periodo_id) return { estado: "sin_periodo" };

  const { cabe, tope } = await cabeEnTope(estudianteId, materiaId);

  if (!cabe) return { estado: "tope_creditos", tope };

  try {
    // Solo becados activos; si ya estaba y se había retirado, vuelve a `activa` (la fila es la misma persona
    // en la misma materia y período: la restricción UNIQUE no deja otra).
    const fila = await consultarUna<{ id: string }>(
      `INSERT INTO inscripcion (estudiante_id, materia_id, periodo_id)
       SELECT e.id, $2, $3 FROM estudiante e WHERE e.id = $1 AND e.estado = 'activo'
       ON CONFLICT (estudiante_id, materia_id, periodo_id)
          DO UPDATE SET estado = 'activa', updated_at = now() WHERE inscripcion.estado = 'retirada'
       RETURNING id`,
      [estudianteId, materiaId, materia.periodo_id],
    );

    if (!fila) return { estado: "invalida" };

    await registrar({
      usuarioId: usuario.id,
      accion: "matricula.inscrita_por_admin",
      entidad: "inscripcion",
      entidadId: fila.id,
      datos: { materia: materiaId, estudiante: estudianteId },
    });
    await avisarEstudiante(estudianteId, materiaId, materia.nombre, "inscrito");
  } catch (error) {
    console.error("[academico] no se pudo inscribir", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

/** Retira (o reactiva) una inscripción que aún no tiene nota final. */
export async function cambiarInscripcionAdmin(
  inscripcionId: string,
  nuevo: "retirada" | "activa",
): Promise<EstadoInscripcionAdmin> {
  const usuario = await puerta();

  if (!usuario) return { estado: "no_permitido" };
  if (!UUID.test(inscripcionId) || (nuevo !== "retirada" && nuevo !== "activa")) return { estado: "invalida" };

  const actual = await consultarUna<{ estado: string; estudiante_id: string; materia_id: string; nombre: string }>(
    `SELECT i.estado, i.estudiante_id, i.materia_id, m.nombre
       FROM inscripcion i JOIN materia m ON m.id = i.materia_id WHERE i.id = $1`,
    [inscripcionId],
  );

  if (!actual) return { estado: "invalida" };
  if (actual.estado !== "activa" && actual.estado !== "retirada") return { estado: "calificada" };
  if (actual.estado === nuevo) return { estado: "ok" };

  if (nuevo === "activa") {
    const { cabe, tope } = await cabeEnTope(actual.estudiante_id, actual.materia_id);

    if (!cabe) return { estado: "tope_creditos", tope };
  }

  try {
    // La condición sobre el estado vuelve a ir en el UPDATE: entre la lectura y aquí el docente pudo cerrar la nota.
    const fila = await consultarUna<{ id: string }>(
      `UPDATE inscripcion SET estado = $2, updated_at = now()
        WHERE id = $1 AND estado IN ('activa', 'retirada') RETURNING id`,
      [inscripcionId, nuevo],
    );

    if (!fila) return { estado: "calificada" };

    await registrar({
      usuarioId: usuario.id,
      accion: nuevo === "retirada" ? "matricula.retirada_por_admin" : "matricula.reactivada_por_admin",
      entidad: "inscripcion",
      entidadId: inscripcionId,
      datos: { materia: actual.materia_id, estudiante: actual.estudiante_id },
    });
    await avisarEstudiante(actual.estudiante_id, actual.materia_id, actual.nombre, nuevo === "retirada" ? "retirado" : "inscrito");
  } catch (error) {
    console.error("[academico] no se pudo cambiar la inscripción", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

/** Al estudiante, en su idioma: lo inscribieron o lo retiraron. Un fallo aquí no deshace la inscripción. */
async function avisarEstudiante(estudianteId: string, materiaId: string, materia: string, que: "inscrito" | "retirado") {
  try {
    const destino = await consultarUna<{ usuario_id: string; idioma: string }>(
      `SELECT u.id AS usuario_id, u.idioma FROM estudiante e JOIN usuario u ON u.id = e.usuario_id
        WHERE e.id = $1 AND u.activo`,
      [estudianteId],
    );

    if (!destino) return;

    const t = await getTranslations({ locale: destino.idioma === "en" ? "en" : "es", namespace: "academic.avisoEstudiante" });

    await notificarUsuario({
      usuarioId: destino.usuario_id,
      titulo: t(`${que}.titulo`),
      mensaje: t(`${que}.mensaje`, { materia }),
      enlace: que === "inscrito" ? `/portal/estudiante/clases/${claveDeClase("universidad", materiaId)}` : "/portal/estudiante/clases",
    });
  } catch (error) {
    console.error("[academico] no se pudo avisar al estudiante", error);
  }
}

function refrescar() {
  revalidatePath("/[locale]/academico/global-effect-360/materias", "page");
  revalidatePath("/[locale]/portal/estudiante/clases", "page");
  revalidatePath("/[locale]/portal/estudiante/prematricula", "page");
  revalidatePath("/[locale]/portal/profesor", "layout");
}

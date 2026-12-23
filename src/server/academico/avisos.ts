import { getTranslations } from "next-intl/server";

import { claveDeClase } from "@/lib/clases";
import { consultar, consultarUna } from "@/lib/db";
import { estudiantesEnRiesgo } from "@/server/academico/riesgo";
import { notificarUsuario } from "@/server/compartidos/notificaciones";
import { textoIndice } from "@/lib/indice-academico";

export type RiesgoAcademico = { estudianteId: string; nombre: string; tipo: "periodo" | "acumulado"; indice: number; umbral: number };

/**
 * Avisar a administración cuando un estudiante cae en riesgo académico: llega a la
 * campana de cada administrativo (admin y owner) con un enlace al expediente, sin
 * que nadie tenga que abrir ficha por ficha.
 *
 * No se repite: si ese administrativo ya recibió el mismo aviso del mismo estudiante en
 * los últimos 7 días, no se vuelve a mandar (subir las notas de varios cuatrimestres
 * seguidos llenaría la campana). Un fallo aquí nunca debe impedir guardar las notas.
 */
export async function avisarRiesgoAcademico(riesgos: readonly RiesgoAcademico[]): Promise<void> {
  if (riesgos.length === 0) return;

  try {
    const admins = await consultar<{ id: string }>(
      `SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo AND r.nombre IN ('admin', 'owner')`,
    );

    for (const r of riesgos) {
      const enlace = `/estudiantes/expedientes/${r.estudianteId}`;
      const titulo = r.tipo === "periodo" ? "Índice del período por debajo del mínimo" : "Índice acumulado por debajo del mínimo";
      const mensaje = `${r.nombre}: índice ${textoIndice(r.indice)}, el mínimo es ${textoIndice(r.umbral)}. Conviene hablar con el estudiante.`;

      for (const a of admins) {
        const ya = await consultar(
          `SELECT 1 FROM notificacion WHERE usuario_id = $1 AND enlace = $2 AND titulo = $3 AND created_at > now() - interval '7 days' LIMIT 1`,
          [a.id, enlace, titulo],
        );

        if (ya.length === 0) await notificarUsuario({ usuarioId: a.id, titulo, mensaje, tipo: "alerta", enlace });
      }
    }
  } catch (error) {
    console.error("[academico] no se pudo avisar del riesgo académico", error);
  }
}

/**
 * Avisa de quienes, de estos estudiantes, hoy están en riesgo según la misma regla de la
 * vista «Estudiantes en riesgo». Se usa tras cualquier cambio de notas (subir un gradua,
 * por ejemplo) sin repetir los umbrales de cada universidad.
 */
export async function avisarRiesgoDeEstudiantes(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;

  try {
    const lista = await estudiantesEnRiesgo(ids);
    const riesgos: RiesgoAcademico[] = lista.flatMap((f) => [
      ...(f.motivos.includes("acumulado") && f.indice !== null ? [{ estudianteId: f.id, nombre: f.nombre, tipo: "acumulado" as const, indice: f.indice, umbral: f.umbralAcumulado }] : []),
      ...(f.motivos.includes("periodo") && f.indicePeriodo !== null ? [{ estudianteId: f.id, nombre: f.nombre, tipo: "periodo" as const, indice: f.indicePeriodo, umbral: f.umbralPeriodo }] : []),
    ]);

    await avisarRiesgoAcademico(riesgos);
  } catch (error) {
    console.error("[academico] no se pudo revisar el riesgo", error);
  }
}

/**
 * Avisa al docente que le asignaron una materia universitaria, en su idioma y con el enlace a la clase. Solo
 * cuando la materia CAMBIA de manos (asignar al mismo otra vez no vuelve a avisar). Como el aviso de riesgo,
 * un fallo aquí nunca impide guardar la materia.
 */
export async function avisarDocenteAsignado(materiaId: string, docenteId: string, nombreMateria: string): Promise<void> {
  try {
    const docente = await consultarUna<{ idioma: string }>(`SELECT idioma FROM usuario WHERE id = $1 AND activo`, [docenteId]);

    if (!docente) return;

    const t = await getTranslations({ locale: docente.idioma === "en" ? "en" : "es", namespace: "academic.avisoDocente" });

    await notificarUsuario({
      usuarioId: docenteId,
      titulo: t("titulo"),
      mensaje: t("mensaje", { materia: nombreMateria }),
      enlace: `/portal/profesor/clases/${claveDeClase("universidad", materiaId)}`,
    });
  } catch (error) {
    console.error("[academico] no se pudo avisar al docente asignado", error);
  }
}

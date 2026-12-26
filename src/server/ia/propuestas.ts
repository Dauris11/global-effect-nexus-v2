import type { UsuarioSesion } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { diaEnRD, fechaCorta } from "@/lib/fechas";
import { esRequisito, mensajeDeRequisito, sinRequisito } from "@/server/bienestar/recordar-requisitos";
import { buscarHerramienta, puedeUsarHerramienta } from "@/server/ia/herramientas";
import { SQL_VIGENTE } from "@/server/ia/turno-diario";

/** Lo que Elly dejó listo esta mañana y sigue en pie, con palabras de la base y no del momento en que se guardó. */
export type PropuestaElly = { id: string; tipo: "tarea" | "mensaje"; titulo: string; detalle: string };

export async function propuestasDeElly(usuario: UsuarioSesion, idioma: "es" | "en"): Promise<PropuestaElly[]> {
  const filas = await consultar<{ id: string; herramienta: string; argumentos: Record<string, string>; tarea: string | null; quien: string | null }>(
    `SELECT a.id, a.herramienta, a.argumentos, t.titulo AS tarea,
            (SELECT string_agg(u.nombre, ', ' ORDER BY u.nombre) FROM tarea_asignado ta JOIN usuario u ON u.id = ta.usuario_id
              WHERE ta.tarea_id = t.id AND ta.usuario_id <> a.usuario_id) AS quien
       FROM ai_accion a
       LEFT JOIN tarea t ON a.herramienta = 'reprogramar_tarea' AND t.id::text = a.argumentos->>'tarea_id'
      WHERE a.usuario_id = $2 AND ${SQL_VIGENTE}
      ORDER BY a.argumentos->>'nueva_fecha' NULLS FIRST, a.created_at LIMIT 20`,
    [diaEnRD(), usuario.id],
  );
  const en = idioma === "en";

  const propuestas = await Promise.all(
    filas.map(async (f): Promise<PropuestaElly | null> => {
      const herramienta = buscarHerramienta(f.herramienta);
      if (!herramienta || !puedeUsarHerramienta(usuario, herramienta, "acciones")) return null;

      const { que, mes, nueva_fecha, fecha_vista } = f.argumentos;
      if (f.herramienta === "recordar_requisito_mes" && esRequisito(que)) {
        const n = (await sinRequisito(que, mes)).length;
        if (n === 0) return null;
        return { id: f.id, tipo: "mensaje", titulo: en ? `Write to ${n} scholarship ${n === 1 ? "student" : "students"}` : `Escribir a ${n} ${n === 1 ? "becado" : "becados"}`, detalle: `«${mensajeDeRequisito(que, mes, idioma).mensaje}»` };
      }

      const vencio = `${en ? "Was due" : "Venció el"} ${fechaCorta(fecha_vista, idioma)}`;
      return { id: f.id, tipo: "tarea", titulo: en ? `Move “${f.tarea}” to ${fechaCorta(nueva_fecha, idioma)}` : `Mover «${f.tarea}» al ${fechaCorta(nueva_fecha, idioma)}`, detalle: [vencio, f.quien].filter(Boolean).join(" · ") };
    }),
  );

  return propuestas.filter((p) => p !== null);
}

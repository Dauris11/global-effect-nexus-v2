import { consultar } from "@/lib/db";
import type { PrioridadTarea } from "@/lib/prioridades/types";

import { diaComoFecha, type ItemCrudo, type Proveedor } from "../tipos";

export type FilaTarea = {
  id: string;
  titulo: string;
  prioridad: string | null;
  /** Una tarea que repartí puede no tener fecha: sigue en espera. */
  limite: string | null;
  creada: string;
  proyecto_id: string | null;
  proyecto: string | null;
  usuario_id: string;
  asignado: string;
  delegada: boolean;
};

const PRIORIDADES: readonly PrioridadTarea[] = ["urgente", "alta", "media", "baja"];

/**
 * Las tres formas en que una tarea me toca: es mía (vencida, de hoy o de los próximos 30 días), la repartí yo y la tiene
 * otra persona, o —solo dirección— es de otro y lleva más de 3 días de atraso. Exportada para probarla dentro de una
 * transacción que se deshace.
 */
export const SQL_TAREAS = `
  SELECT t.id, t.titulo, t.prioridad, t.fecha_limite::text AS limite, t.created_at::text AS creada, t.proyecto_id,
         p.nombre AS proyecto, ta.usuario_id, u.nombre AS asignado, d.delegada
    FROM tarea t
    JOIN tarea_asignado ta ON ta.tarea_id = t.id
    JOIN usuario u ON u.id = ta.usuario_id
    LEFT JOIN proyecto p ON p.id = t.proyecto_id
   -- Si también la tengo yo no espero a nadie: es trabajo mío. Sin autor guardado no se sabe quién la repartió.
   CROSS JOIN LATERAL (
     SELECT coalesce(ta.asignado_por = $1, false)
            AND NOT EXISTS (SELECT 1 FROM tarea_asignado mia WHERE mia.tarea_id = t.id AND mia.usuario_id = $1) AS delegada
   ) d
   WHERE t.estado NOT IN ('completada', 'cancelada')
     AND (
           (ta.usuario_id = $1 AND t.fecha_limite <= $3::date + 30)
        OR ($2 AND t.fecha_limite < $3::date - 3)
        OR d.delegada
         )
   ORDER BY t.fecha_limite NULLS LAST, u.nombre
   LIMIT 300`;

export const proveedorTareas: Proveedor = {
  nombre: "tareas",
  tipos: ["tarea_vencida", "tarea_hoy", "tarea_semana"],
  async getItems({ userId, rol, hoy }) {
    return itemsDeTareas(await consultar<FilaTarea>(SQL_TAREAS, [userId, rol === "owner", hoy]), userId, hoy);
  },
};

/** Una tarea con varias personas asignadas sale una sola vez: mía si la tengo, en espera si la repartí, y si no, de otro. */
export function itemsDeTareas(filas: readonly FilaTarea[], userId: string, hoy: string): ItemCrudo[] {
  const porTarea = new Map<string, FilaTarea[]>();
  for (const f of filas) porTarea.set(f.id, [...(porTarea.get(f.id) ?? []), f]);

  return [...porTarea.values()].map((suyas): ItemCrudo => {
    const delegadas = suyas.filter((f) => f.delegada);
    const f = suyas.find((x) => x.usuario_id === userId) ?? delegadas[0] ?? suyas[0];
    const tipo = f.limite && f.limite < hoy ? "tarea_vencida" : f.limite === hoy ? "tarea_hoy" : "tarea_semana";
    const comun = {
      id: `${tipo}:${f.id}`,
      tipo,
      modulo: "tareas",
      contextoGrupo: f.proyecto ?? undefined,
      venceEn: f.limite ? diaComoFecha(f.limite) : undefined,
      creadoEn: new Date(f.creada),
      prioridadTarea: PRIORIDADES.find((p) => p === f.prioridad),
    } as const;

    if (delegadas.length > 0) {
      return {
        ...comun,
        titulo: `Esperar «${f.titulo}»`,
        contexto: f.proyecto ?? "Tarea",
        href: f.proyecto_id ? `/proyectos/tablero/${f.proyecto_id}` : "/proyectos/mis-tareas?vista=asignadas",
        esperandoA: delegadas.map((d) => d.asignado).join(", "),
        // Con varias personas no se dice cuál: «Reasignar» necesita saber a quién se le quita, y elegir la primera sería adivinar.
        responsableId: delegadas.length === 1 ? f.usuario_id : undefined,
        accion: { label: "Abrir", kind: "link" },
      };
    }

    return {
      ...comun,
      titulo: `Terminar «${f.titulo}»`,
      contexto: [f.proyecto ?? "Tarea", f.usuario_id === userId ? null : f.asignado].filter(Boolean).join(" · "),
      href: "/proyectos/mis-tareas",
      responsableId: f.usuario_id,
      accion: { label: "Marcar hecha", kind: "inline", action: "tarea:hecha" },
      accionSecundaria: { label: "Posponer", action: "posponer" },
    };
  });
}

import { getTranslations } from "next-intl/server";

import { consultar } from "@/lib/db";

/**
 * A quién se le puede imputar un gasto: quien sigue en el programa. A un egresado o retirado es raro y se hace desde su
 * expediente. El nombre lleva la situación, que es lo que contabilidad necesita para no cargarle un gasto a un suspendido.
 */
export async function estudiantesImputables(locale: string): Promise<{ id: string; nombre: string }[]> {
  const [t, filas] = await Promise.all([
    getTranslations({ locale, namespace: "estados" }),
    consultar<{ id: string; nombre: string; estado: "activo" | "standby_tecnico" | "academia_liderazgo" | "suspendido" }>(
      `SELECT id, nombre, estado::text AS estado FROM public.estudiante
        WHERE estado::text IN ('activo', 'standby_tecnico', 'academia_liderazgo', 'suspendido')
        ORDER BY nombre`,
    ),
  ]);

  return filas.map((f) => ({ id: f.id, nombre: `${f.nombre} · ${t(f.estado)}` }));
}

import type { PoolClient } from "pg";

import type { EstadoActivo } from "@/lib/inventario";

export type OperacionActivo = "prestar" | "devolver" | "mantenimiento" | "baja" | "custodio";

const ESTADO_TRAS: Record<Exclude<OperacionActivo, "custodio">, EstadoActivo> = {
  prestar: "prestado",
  devolver: "operativo",
  mantenimiento: "mantenimiento",
  baja: "baja",
};

/**
 * Cambia el estado, el custodio y la fecha de vuelta de un activo, con su línea en la bitácora. Aparte de la acción para
 * probarla contra la base sin dejar rastro (`scripts/probar-devolucion-activo-bd.ts`). `false` si el activo no existe.
 */
export async function aplicarOperacion(
  cliente: Pick<PoolClient, "query">,
  datos: { id: string; operacion: OperacionActivo; responsable: string | null; devolucion: string | null; nota: string | null; por: string },
): Promise<boolean> {
  const { id, operacion } = datos;
  const { rows } = await cliente.query<{ estado: EstadoActivo; responsable_id: string | null; ubicacion: string; devolucion: string | null }>(
    `SELECT estado, responsable_id, ubicacion, fecha_devolucion::text AS devolucion FROM public.inventario_activo WHERE id = $1 FOR UPDATE`,
    [id],
  );
  const antes = rows[0];

  if (!antes) return false;

  const estadoNuevo = operacion === "custodio" ? antes.estado : ESTADO_TRAS[operacion];
  const responsableNuevo = operacion === "prestar" || operacion === "custodio" ? datos.responsable : antes.responsable_id;
  // Cambiar de custodio no mueve la fecha; devolver o dar de baja la borra, para que el próximo préstamo no la herede.
  const devolucion = operacion === "custodio" ? antes.devolucion : operacion === "prestar" || operacion === "mantenimiento" ? datos.devolucion : null;

  await cliente.query(`UPDATE public.inventario_activo SET estado = $2, responsable_id = $3, fecha_devolucion = $4::date WHERE id = $1`, [
    id,
    estadoNuevo,
    responsableNuevo,
    devolucion,
  ]);
  await cliente.query(
    `INSERT INTO public.inventario_historial (
       activo_id, usuario_id, accion, ubicacion_anterior, ubicacion_nueva,
       responsable_anterior_id, responsable_nuevo_id, estado_anterior, estado_nuevo, notas
     ) VALUES ($1, $2, $3, $4, $4, $5, $6, $7, $8, $9)`,
    [
      id,
      datos.por,
      operacion === "custodio" ? "cambio_custodio" : operacion === "mantenimiento" ? "mantenimiento" : "cambio_estado",
      antes.ubicacion,
      antes.responsable_id,
      responsableNuevo,
      antes.estado,
      estadoNuevo,
      datos.nota,
    ],
  );

  return true;
}

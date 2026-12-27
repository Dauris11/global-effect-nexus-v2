import type { PoolClient } from "pg";

import type { LineaNormalizada } from "@/lib/contabilidad/asientos";
import { fijarAccion } from "@/server/contabilidad/bitacora";

/** Asiento manual, con las líneas ya validadas y dentro de una transacción. Queda sin procesar: pasarlo a los libros es de otra persona. */

async function cuentasAdmitidas(cliente: PoolClient, lineas: LineaNormalizada[]): Promise<boolean> {
  const ids = [...new Set(lineas.map((l) => l.cuenta_id))];
  const { rows } = await cliente.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM contabilidad.cuenta_contable
      WHERE id = ANY($1::uuid[]) AND admite_movimiento AND activa`,
    [ids],
  );
  return rows[0]?.n === ids.length;
}

/** `null` si alguna cuenta ya no admite movimientos. */
export async function crearAsientoManual(cliente: PoolClient, fecha: string, concepto: string, lineas: LineaNormalizada[]): Promise<string | null> {
  if (!(await cuentasAdmitidas(cliente, lineas))) return null;
  await fijarAccion(cliente, "crear");
  const { rows } = await cliente.query<{ id: string }>(
    `SELECT contabilidad.crear_asiento($1, $2, 'manual', NULL, NULL, $3::jsonb) AS id`,
    [fecha, concepto, JSON.stringify(lineas)],
  );
  return rows[0].id;
}

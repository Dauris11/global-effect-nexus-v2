import type { PoolClient } from "pg";

import { llevaCuenta, pideMotivo, type EstadoEstudiante } from "@/lib/expedientes";
import { desactivarCuentaDelEstudiante, recuperarCuentaDelEstudiante } from "@/server/expedientes/cuenta-estudiante";
import { conservarEntradaAcademia } from "@/server/expedientes/entrada-academia";
import { aplicarSalida, type Salida } from "@/server/expedientes/salida";

type Cliente = PoolClient;

export type CambioDeSituacion = {
  estudianteId: string;
  nuevo: EstadoEstudiante;
  /** Quién lo hace: queda en el historial. */
  porId: string;
  motivo?: string | null;
  /** Desde cuándo (AAAA-MM-DD, hora de RD). */
  fecha: string;
};

export type FaltaParaCambiar = "no_encontrado" | "invalido" | "motivo_requerido" | "faltan_datos_universidad";

export type ResultadoSituacion =
  | { ok: true; anterior: EstadoEstudiante; salida: Salida | null; cuentaSuspendida: boolean }
  | { ok: false; falta: FaltaParaCambiar };

/**
 * El ÚNICO sitio que cambia la situación de un estudiante (28 dic 2026). Por aquí pasan la ficha, el botón de cambiar
 * situación, el tablero, el lote, las solicitudes de alta, Habitudes y Elly: antes cada puerta tenía su copia y a alguna le
 * faltaba el motivo, el historial o la cuenta. Las reglas:
 *
 *   · Salir de la Fundación o volver a una etapa anterior pide motivo. Saltarse etapas hacia delante, no: la beca directa
 *     por excepción es válida.
 *   · Para ser activo hacen falta universidad, carrera, plan y matrícula.
 *   · La cuenta del portal sigue a la situación, y la entrada a la Academia no se pierde.
 *   · Al salir se liberan sus clases y se mira qué pasa con su patrocinio (`salida.ts`).
 *
 * Va dentro de la transacción de quien llama, que después anuncia la salida (`anunciarSalida`). Si algo falta, no escribe nada.
 */
export async function cambiarSituacion(cliente: Cliente, c: CambioDeSituacion): Promise<ResultadoSituacion> {
  const { rows } = await cliente.query<{ estado: EstadoEstudiante; completo: boolean }>(
    `SELECT estado::text AS estado,
            (universidad_id IS NOT NULL AND carrera_id IS NOT NULL AND pensum_id IS NOT NULL AND nullif(trim(matricula), '') IS NOT NULL) AS completo
       FROM estudiante WHERE id = $1 FOR UPDATE`,
    [c.estudianteId],
  );
  const actual = rows[0];
  const motivo = c.motivo?.trim().slice(0, 500) || null;

  if (!actual) return { ok: false, falta: "no_encontrado" };
  if (actual.estado === c.nuevo) return { ok: false, falta: "invalido" };
  if (pideMotivo(actual.estado, c.nuevo) && !motivo) return { ok: false, falta: "motivo_requerido" };
  if (c.nuevo === "activo" && !actual.completo) return { ok: false, falta: "faltan_datos_universidad" };

  if (!llevaCuenta(c.nuevo)) await desactivarCuentaDelEstudiante(cliente, c.estudianteId);
  if (actual.estado === "academia_liderazgo") await conservarEntradaAcademia(cliente, c.estudianteId, c.fecha);

  await cliente.query(
    `UPDATE estudiante SET estado = $2::estado_estudiante, usuario_id = CASE WHEN $3 THEN usuario_id ELSE NULL END WHERE id = $1`,
    [c.estudianteId, c.nuevo, llevaCuenta(c.nuevo)],
  );

  const cuentaSuspendida = llevaCuenta(c.nuevo) ? (await recuperarCuentaDelEstudiante(cliente, c.estudianteId)).suspendida : false;

  await cliente.query(
    `INSERT INTO estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, usuario_id, motivo, fecha_efectiva)
     VALUES ($1, $2::estado_estudiante, $3::estado_estudiante, $4, $5, $6::date)`,
    [c.estudianteId, actual.estado, c.nuevo, c.porId, motivo, c.fecha],
  );

  return { ok: true, anterior: actual.estado, salida: await aplicarSalida(cliente, c.estudianteId, actual.estado, c.nuevo, c.fecha), cuentaSuspendida };
}

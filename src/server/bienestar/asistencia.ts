import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { consultar, consultarUna } from "@/lib/db";

/**
 * Lista de la reunión mensual (0225). La pantalla del salón muestra un QR que cambia cada 30 segundos; el estudiante
 * lo abre con la cámara, entra con su cuenta y queda marcado él, no otro. El código vale cinco minutos, lo justo para
 * que quien tenga que iniciar sesión no lo pierda, y deja de valer al cerrar la lista.
 */

const PASO_MS = 30_000;
const PASOS_VALIDOS = 10;
/** Una lista olvidada abierta no sigue aceptando marcas al día siguiente. */
const VIGENCIA = "interval '12 hours'";

type Lista = { mes: string; secreto: string };

const codigoDe = (lista: Lista, paso: number) => createHmac("sha256", lista.secreto).update(`${lista.mes}:${paso}`).digest("base64url").slice(0, 22);

async function listaAbierta(mes: string): Promise<Lista | null> {
  return consultarUna<Lista>(`SELECT mes, secreto FROM asistencia_reunion WHERE mes = $1 AND cerrada_en IS NULL AND abierta_en > now() - ${VIGENCIA}`, [mes]);
}

export async function abrirLista(mes: string, usuarioId: string): Promise<void> {
  // Reabrir cambia el secreto: una foto del QR de antes no revive.
  await consultar(
    `INSERT INTO asistencia_reunion (mes, secreto, abierta_por) VALUES ($1, $2, $3)
     ON CONFLICT (mes) DO UPDATE SET secreto = EXCLUDED.secreto, abierta_por = EXCLUDED.abierta_por, abierta_en = now(), cerrada_en = NULL`,
    [mes, randomBytes(32).toString("base64url"), usuarioId],
  );
}

export async function cerrarLista(mes: string): Promise<void> {
  await consultar(`UPDATE asistencia_reunion SET cerrada_en = now() WHERE mes = $1 AND cerrada_en IS NULL`, [mes]);
}

/** El código que toca ahora, o `null` si la lista está cerrada. */
export async function codigoActual(mes: string, ahora = Date.now()): Promise<string | null> {
  const lista = await listaAbierta(mes);

  return lista ? codigoDe(lista, Math.floor(ahora / PASO_MS)) : null;
}

export async function codigoValido(mes: string, codigo: string, ahora = Date.now()): Promise<boolean> {
  const lista = await listaAbierta(mes);

  if (!lista) return false;
  const paso = Math.floor(ahora / PASO_MS);
  const dado = Buffer.from(codigo);

  return Array.from({ length: PASOS_VALIDOS + 1 }, (_, i) => Buffer.from(codigoDe(lista, paso - i))).some((c) => c.length === dado.length && timingSafeEqual(c, dado));
}

export type ResultadoAsistencia = "ok" | "ya" | "codigo" | "sin_expediente";

/** Marca al estudiante de la sesión. El servicio del mes no se toca: son dos marcas distintas. */
export async function marcarPorCodigo(estudianteId: string | null, mes: string, codigo: string, ahora = Date.now()): Promise<ResultadoAsistencia> {
  if (!estudianteId) return "sin_expediente";
  if (!(await codigoValido(mes, codigo, ahora))) return "codigo";

  const previa = await consultarUna<{ asistio: boolean }>(`SELECT asistio_reunion AS asistio FROM registro_servicio WHERE estudiante_id = $1 AND mes = $2`, [estudianteId, mes]);

  if (previa?.asistio) return "ya";
  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO registro_servicio (estudiante_id, mes, asistio_reunion, reunion_via, reunion_marcada_en)
     SELECT id, $2, TRUE, 'qr', now() FROM estudiante WHERE id = $1 AND estado = 'activo' AND tipo = 'becado'
     ON CONFLICT (estudiante_id, mes) DO UPDATE SET asistio_reunion = TRUE, reunion_via = 'qr', reunion_marcada_en = now()
     RETURNING id`,
    [estudianteId, mes],
  );

  return fila ? "ok" : "sin_expediente";
}

/** Quiénes ya están marcados: la pantalla del salón lo refresca mientras van llegando. */
export async function presentesDelMes(mes: string): Promise<string[]> {
  const filas = await consultar<{ id: string }>(`SELECT estudiante_id AS id FROM registro_servicio WHERE mes = $1 AND asistio_reunion`, [mes]);

  return filas.map((f) => f.id);
}

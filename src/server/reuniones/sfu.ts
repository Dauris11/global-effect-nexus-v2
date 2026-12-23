import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * El servidor de video (SFU) de Cloudflare: cada persona sube su video UNA vez y él lo reparte. Con navegador a
 * navegador, en una clase de 25 cada uno tendría que subirlo 24 veces.
 *
 * Cloudflare no sabe de reuniones ni de personas: con la clave de la aplicación se puede tocar cualquier sesión. Por
 * eso el navegador nunca la ve y toda petición pasa por `/api/reuniones/[id]/sfu`. Los permisos van en pases firmados
 * (HMAC) y no en la base: al entrar una persona, todas las demás piden su video a la vez, y con 40 dentro eso serían
 * cientos de consultas en un segundo.
 *
 *   · `dueno`: esta persona puede publicar, recibir y cerrar en SU sesión. No sale de su navegador.
 *   · `segunda`: vale un minuto y abre la otra sesión de quien acaba de entrar (una sube, otra recibe) sin repetir las
 *     consultas. Solo se da tras mirar la base: si no, quien ya no está convocado podría renovarse la entrada sin fin.
 *   · `ver`:   el video de esa sesión se puede pedir desde ESTA reunión. Se comparte por Presence con la sala.
 */
const API = "https://rtc.live.cloudflare.com/v1/apps";
const VIGENCIA_MS = { dueno: 6 * 60 * 60 * 1000, ver: 6 * 60 * 60 * 1000, segunda: 60 * 1000 };

type UsoPase = keyof typeof VIGENCIA_MS;

const claves = () => ({ id: process.env.SFU_APP_ID?.trim() ?? "", secreto: process.env.SFU_APP_SECRET?.trim() ?? "" });

export const sfuConfigurado = () => Boolean(claves().id && claves().secreto);

const firma = (texto: string) => createHmac("sha256", `sala-sfu:${claves().secreto}`).update(texto).digest("base64url");

export function firmarPase(uso: UsoPase, reunionId: string, sesion: string): string {
  const caduca = Date.now() + VIGENCIA_MS[uso];

  return `${caduca}.${firma(`${uso}|${reunionId}|${sesion}|${caduca}`)}`;
}

export function paseValido(pase: unknown, uso: UsoPase, reunionId: string, sesion: unknown): sesion is string {
  if (typeof pase !== "string" || typeof sesion !== "string" || !/^[\w-]{8,128}$/.test(sesion)) return false;
  const [caduca, dada = ""] = pase.split(".");

  if (!(Number(caduca) > Date.now())) return false;
  const esperada = Buffer.from(firma(`${uso}|${reunionId}|${sesion}|${caduca}`));
  const recibida = Buffer.from(dada);

  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}

export type RespuestaSfu = { estado: number; datos: Record<string, unknown> };

export async function llamarSfu(metodo: "POST" | "PUT", ruta: string, cuerpo?: unknown): Promise<RespuestaSfu> {
  const { id, secreto } = claves();

  try {
    const r = await fetch(`${API}/${id}/${ruta}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${secreto}`, ...(cuerpo !== undefined && { "Content-Type": "application/json" }) },
      ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });

    return { estado: r.status, datos: ((await r.json().catch(() => ({}))) ?? {}) as Record<string, unknown> };
  } catch (error) {
    console.error("[sfu] sin respuesta", error instanceof Error ? error.message : error);

    return { estado: 502, datos: { errorCode: "sin_respuesta" } };
  }
}

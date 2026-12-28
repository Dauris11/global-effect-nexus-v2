import { randomUUID } from "node:crypto";

import sharp from "sharp";

import { limpiarEnv } from "@/lib/correos-plantillas";
import { consultarUna } from "@/lib/db";
import { borrarDocumento, leerDocumentoGuardado, subirOriginal } from "@/lib/supabase/almacen";

/**
 * Las fotos que un becado adjunta a su carta. Se guardan en privado y salen solo las que aprueba una persona.
 *
 * Lo que llega lo mandó un desconocido: el tipo se mira en los bytes y no en el nombre, y la imagen se vuelve a escribir
 * entera, con lo que se van la ubicación y los demás datos que guarda un teléfono.
 */

export type FotoCarta = { id: string; ruta: string; aprobada: boolean };

const MAXIMO_FOTOS = 6;
const MAXIMO_BYTES = 12 * 1024 * 1024;
/** El aviso de Resend tiene 60 s y ya gastó parte en traducir. */
const TIEMPO_TOTAL_MS = 25_000;
const FORMATOS = new Set(["jpeg", "png", "webp"]);
const CARPETA = "cartas/";

/** El enlace de descarga viene en la respuesta de Resend; aun así, solo se sigue si es suyo. */
function esDeResend(enlace: string): boolean {
  try {
    const { protocol, hostname } = new URL(enlace);

    return protocol === "https:" && /(^|\.)resend\.(com|app)$/.test(hostname);
  } catch {
    return false;
  }
}

/** Corta al pasar el tope: el tamaño que declara quien envía no es de fiar. */
async function leerHastaTope(respuesta: Response): Promise<Buffer | null> {
  const partes: Uint8Array[] = [];
  let total = 0;

  if (!respuesta.ok || !respuesta.body) return null;

  for await (const parte of respuesta.body as unknown as AsyncIterable<Uint8Array>) {
    total += parte.length;
    if (total > MAXIMO_BYTES) return null;
    partes.push(parte);
  }

  return Buffer.concat(partes);
}

async function guardarUna(cartaId: string, enlace: string, senal: AbortSignal): Promise<FotoCarta | null> {
  try {
    if (!esDeResend(enlace)) return null;

    // Sin la clave de Resend: el enlace ya va firmado.
    const bytes = await leerHastaTope(await fetch(enlace, { redirect: "error", cache: "no-store", signal: senal }));

    if (!bytes) return null;

    const imagen = sharp(bytes, { limitInputPixels: 60_000_000 });

    if (!FORMATOS.has((await imagen.metadata()).format ?? "")) return null;

    const jpeg = await imagen
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "white" })
      .jpeg({ quality: 82 })
      .toBuffer();
    const id = randomUUID();
    const subida = await subirOriginal(`${CARPETA}${cartaId}/${id}.jpg`, new File([new Uint8Array(jpeg)], `${id}.jpg`, { type: "image/jpeg" }));

    return subida.ok ? { id, ruta: subida.ruta, aprobada: false } : null;
  } catch (error) {
    console.warn("[correos] adjunto que no se pudo guardar:", error instanceof Error ? error.message : error);

    return null;
  }
}

/**
 * Trae las fotos de una carta retenida que aún no las tiene. Nunca lanza: una foto que falla no puede tumbar la carta, y
 * «Volver a revisar» lo intenta de nuevo, porque cada listado de Resend da enlaces frescos.
 */
export async function guardarFotosDeCarta(cartaId: string): Promise<void> {
  try {
    const carta = await consultarUna<{ correo: string | null }>(
      `SELECT resend_email_id AS correo FROM correo_patrocinador
        WHERE id = $1 AND estado = 'retenido' AND 'adjuntos' = ANY (motivos) AND fotos = '[]'::jsonb`,
      [cartaId],
    );
    const clave = limpiarEnv(process.env.RESEND_API_KEY);

    if (!carta) return;

    let enlaces: string[] = [];
    let incompleto = true;

    if (carta.correo && clave) {
      try {
        const lista = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(carta.correo)}/attachments?limit=20`, {
          headers: { Authorization: `Bearer ${clave}` },
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        });

        if (!lista.ok) throw new Error(`Resend ${lista.status}`);

        const { data, has_more } = (await lista.json()) as { data?: { download_url?: string }[]; has_more?: boolean };
        const todos = (data ?? []).map((a) => a.download_url).filter((x): x is string => typeof x === "string");

        enlaces = todos.slice(0, MAXIMO_FOTOS);
        incompleto = Boolean(has_more) || todos.length === 0 || todos.length > enlaces.length;
      } catch (error) {
        console.warn("[correos] no se pudieron pedir los adjuntos:", error instanceof Error ? error.message : error);
      }
    }

    const senal = AbortSignal.timeout(TIEMPO_TOTAL_MS);
    const fotos: FotoCarta[] = [];

    // De una en una: seis fotos de teléfono abiertas a la vez no caben en la memoria de la función.
    for (const enlace of enlaces) {
      const foto = await guardarUna(cartaId, enlace, senal);

      if (foto) fotos.push(foto);
    }

    incompleto ||= fotos.length < enlaces.length;

    // Si mientras tanto alguien la resolvió u otra revisión guardó las suyas, estas sobran.
    const guardadas = await consultarUna(
      `UPDATE correo_patrocinador
          SET fotos = $2::jsonb,
              motivos = array_remove(motivos, 'adjuntos_sin_abrir') || CASE WHEN $3::boolean THEN ARRAY['adjuntos_sin_abrir'] ELSE '{}'::text[] END
        WHERE id = $1 AND estado = 'retenido' AND fotos = '[]'::jsonb RETURNING id`,
      [cartaId, JSON.stringify(fotos), incompleto],
    ).catch(() => null);

    if (!guardadas) await Promise.all(fotos.map((f) => borrarDocumento(f.ruta)));
  } catch (error) {
    console.error("[correos] fotos de la carta", error);
  }
}

/** En la cola van las rutas; aquí se cambian por los archivos. Lanza si falta una: la carta no sale sin su foto. */
export async function adjuntosParaEnviar(adjuntos: readonly unknown[]): Promise<unknown[]> {
  return Promise.all(
    adjuntos.map(async (a) => {
      const { ruta, filename } = (a ?? {}) as { ruta?: unknown; filename?: unknown };

      if (typeof ruta !== "string") return a;
      if (!ruta.startsWith(CARPETA)) throw new Error("adjunto_no_valido");

      const archivo = await leerDocumentoGuardado(ruta);

      if (!archivo) throw new Error("adjunto_no_disponible");

      return { filename, content: Buffer.from(await archivo.arrayBuffer()).toString("base64"), content_type: "image/jpeg" };
    }),
  );
}

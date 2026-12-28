import { createHmac, timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { registrar } from "@/lib/auditoria";
import { autenticacionRecibida, direccionDe } from "@/lib/correos-patrocinador";
import { limpiarEnv } from "@/lib/correos-plantillas";
import { ipDeCabeceras, permitirFrecuencia } from "@/lib/frecuencia";
import { recibirCorreo, registrarEstadoEntregaResend } from "@/server/correos/procesar";
import { parametros } from "@/server/parametros/consultas";

/**
 * Correo entrante de Resend: el estudiante escribe a la dirección de cartas y
 * Resend avisa aquí con el evento `email.received`.
 *
 * El aviso trae solo metadatos (no el cuerpo ni las cabeceras), así que se pide
 * el correo completo a la API de recepción y se entrega a `recibirCorreo`, el
 * mismo recorrido que usa `/api/correo/entrante`.
 *
 * Es pública (no hay sesión), así que la protege la firma Svix del webhook:
 * HMAC-SHA256 de `id.fecha.cuerpo` con el secreto `whsec_…`, comparada en
 * tiempo constante y con una ventana de 5 minutos contra repeticiones.
 *
 * Si algo falla se responde 500 para que Resend reintente: `recibirCorreo` es
 * idempotente por `message_id`, así que un reintento no duplica la carta.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAXIMO_BYTES = 256 * 1024;
const VENTANA_SEGUNDOS = 5 * 60;

function firmaValida(secreto: string, id: string, marca: string, cuerpo: string, cabecera: string) {
  const segundos = Number(marca);

  if (!Number.isFinite(segundos) || Math.abs(Date.now() / 1000 - segundos) > VENTANA_SEGUNDOS) {
    return false;
  }

  const clave = Buffer.from(secreto.replace(/^whsec_/, ""), "base64");
  const esperada = createHmac("sha256", clave).update(`${id}.${marca}.${cuerpo}`).digest();

  // La cabecera trae una o más firmas "v1,<base64>" separadas por espacio.
  return cabecera.split(" ").some((parte) => {
    const [version, firma] = parte.split(",");

    if (version !== "v1" || !firma) return false;

    const recibida = Buffer.from(firma, "base64");

    return recibida.length === esperada.length && timingSafeEqual(recibida, esperada);
  });
}

type CorreoRecibido = {
  text?: string | null;
  html?: string | null;
  subject?: string | null;
  from?: string | null;
  to?: string[] | string | null;
  message_id?: string | null;
  created_at?: string | null;
  headers?: Record<string, unknown> | Array<{ name?: string; value?: string }> | null;
  attachments?: unknown[] | null;
};

/**
 * Extrae el buzón receptor (`to`) dando preferencia al configurado en
 * `correos.buzon_recepcion`; si no coincide ninguno, devuelve el primero.
 */
function resolverBuzonDestino(
  destinos: Array<string[] | string | null | undefined>,
  buzonConfigurado: string,
): string | null {
  const normalizados: string[] = [];

  for (const entrada of destinos) {
    const lista = Array.isArray(entrada) ? entrada : entrada ? [entrada] : [];
    for (const crudo of lista) {
      if (typeof crudo !== "string") continue;
      const limpio = direccionDe(crudo) ?? crudo.trim().toLowerCase();
      if (limpio && !normalizados.includes(limpio)) normalizados.push(limpio);
    }
  }

  if (normalizados.length === 0) return null;

  const esperado = buzonConfigurado.trim().toLowerCase();

  return normalizados.find((d) => d === esperado) ?? normalizados[0] ?? null;
}

/** Las cabeceras llegan como objeto o como lista según la versión de la API. */
function cabecerasDe(headers: CorreoRecibido["headers"], nombre: string): string[] {
  if (!headers) return [];

  const valores: unknown[] = Array.isArray(headers)
    ? headers.filter((h) => h.name?.toLowerCase() === nombre).map((h) => h.value)
    : Object.keys(headers).filter((k) => k.toLowerCase() === nombre).flatMap((k) => headers[k]);

  return valores.filter((v): v is string => typeof v === "string");
}

export async function POST(peticion: Request) {
  const secreto = limpiarEnv(process.env.RESEND_WEBHOOK_SECRET);
  const clave = limpiarEnv(process.env.RESEND_API_KEY);

  if (!secreto || !clave) return NextResponse.json({ error: "no_configurado" }, { status: 503 });

  if (!(await permitirFrecuencia(`correo-resend:${ipDeCabeceras(peticion.headers)}`, 120, 60_000))) {
    return NextResponse.json({ error: "demasiadas_peticiones" }, { status: 429 });
  }

  const crudo = await peticion.text();

  if (crudo.length > MAXIMO_BYTES) return NextResponse.json({ error: "demasiado_grande" }, { status: 413 });

  const id = peticion.headers.get("svix-id") ?? "";
  const marca = peticion.headers.get("svix-timestamp") ?? "";
  const firma = peticion.headers.get("svix-signature") ?? "";

  if (!id || !marca || !firma || !firmaValida(secreto, id, marca, crudo, firma)) {
    return NextResponse.json({ error: "no_autorizado" }, { status: 401 });
  }

  let evento: {
    type?: string;
    created_at?: string;
    data?: {
      email_id?: string;
      created_at?: string;
      to?: string[] | string;
      bounce?: { message?: string; type?: string; subType?: string };
    };
  };

  try {
    evento = JSON.parse(crudo);
  } catch {
    return NextResponse.json({ error: "invalido" }, { status: 400 });
  }

  const emailId = evento.data?.email_id;

  if (evento.type === "email.delivered" || evento.type === "email.bounced") {
    if (!emailId) return NextResponse.json({ error: "invalido" }, { status: 400 });

    const fecha = new Date(evento.data?.created_at ?? evento.created_at ?? "");
    const detalleRebote =
      evento.type === "email.bounced"
        ? [evento.data?.bounce?.type, evento.data?.bounce?.subType, evento.data?.bounce?.message]
            .filter(Boolean)
            .join(" · ") || "Rebotado"
        : null;

    await registrarEstadoEntregaResend({
      resendId: emailId,
      estado: evento.type === "email.delivered" ? "entregado" : "rebotado",
      detalle: detalleRebote,
      fecha: Number.isNaN(fecha.getTime()) ? new Date() : fecha,
    });

    if (evento.type === "email.bounced") {
      await registrar({
        usuarioId: null,
        accion: "correo.rebote",
        entidad: "correo_patrocinador",
        datos: {
          resendId: emailId,
          destinatario: Array.isArray(evento.data?.to) ? evento.data?.to.join(", ") : evento.data?.to ?? null,
          error: detalleRebote ?? "Rebotado",
        },
      });
    }

    return NextResponse.json({ ok: true, evento: evento.type });
  }

  // Otros eventos del mismo webhook no son cartas entrantes: se confirman y se ignoran.
  if (evento.type !== "email.received") return NextResponse.json({ ok: true, ignorado: true });

  if (!emailId) return NextResponse.json({ error: "invalido" }, { status: 400 });

  try {
    const [respuesta, ajustes] = await Promise.all([
      fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`, {
        headers: { Authorization: `Bearer ${clave}` },
        cache: "no-store",
      }),
      parametros(),
    ]);

    if (!respuesta.ok) {
      const textoErr = (await respuesta.text().catch(() => "")).slice(0, 300);
      throw new Error(`Resend receiving ${respuesta.status}${textoErr ? `: ${textoErr}` : ""}`);
    }

    const correo = (await respuesta.json()) as CorreoRecibido;
    const remitente = correo.from?.trim();

    if (!remitente) return NextResponse.json({ error: "invalido" }, { status: 400 });

    const recibido = new Date(correo.created_at ?? evento.data?.created_at ?? "");
    const adjuntos = Array.isArray(correo.attachments) ? correo.attachments.length : 0;
    const buzonDestino = resolverBuzonDestino(
      [correo.to, evento.data?.to],
      ajustes["correos.buzon_recepcion"],
    );

    const estado = await recibirCorreo({
      // El Message-ID del remitente es estable entre reintentos; el id de Resend
      // se guarda aparte y además sirve de respaldo si el correo no trae Message-ID.
      messageId: (correo.message_id ?? cabecerasDe(correo.headers, "message-id")[0] ?? `resend:${emailId}`).slice(0, 300),
      resendEmailId: emailId,
      remitente: remitente.slice(0, 320),
      buzonDestino,
      asunto: correo.subject?.slice(0, 300) ?? null,
      texto: correo.text?.slice(0, MAXIMO_BYTES) ?? null,
      html: correo.html?.slice(0, MAXIMO_BYTES) ?? null,
      // Sin fecha válida se usa la de llegada: nunca se confía en una futura.
      recibidoEn: Number.isNaN(recibido.getTime()) || recibido.getTime() > Date.now() ? new Date() : recibido,
      // Sin la cabecera del servidor que recibe, la carta queda «desconocida» y se retiene: es la salida segura.
      autenticacion: autenticacionRecibida(cabecerasDe(correo.headers, "authentication-results"), limpiarEnv(process.env.CORREO_AUTHSERV_ID)),
      adjuntos,
    });

    return NextResponse.json({ ok: true, recibido: estado !== "repetido" && estado !== "propio" });
  } catch (error) {
    console.error("[api/correo/resend] Error:", error);
    await registrar({
      usuarioId: null,
      accion: "correo.recepcion_error",
      entidad: "correo_patrocinador",
      datos: {
        resendId: emailId,
        error: String(error instanceof Error ? error.message : error).slice(0, 400),
      },
    });

    return NextResponse.json({ error: "error_servidor" }, { status: 500 });
  }
}

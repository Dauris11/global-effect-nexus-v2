import { registrar } from "@/lib/auditoria";
import { limpiarEnv, origenDelSitio, remitenteDelPortal, urlLogoCorreo } from "@/lib/correos-plantillas";
import { consultar, consultarUna } from "@/lib/db";
import { parametros } from "@/server/parametros/consultas";

import { adjuntosParaEnviar } from "./fotos";

/**
 * Envío de lo que hay en `correo_cola` usando la API de Resend por `fetch`.
 *
 * Sin `RESEND_API_KEY` deja los correos pendientes en cola sin fallar, para
 * no bloquear acciones del negocio en entornos locales sin clave.
 *
 * Cada fila se reclama con `FOR UPDATE SKIP LOCKED` y se envía con
 * `Idempotency-Key = id`: si dos procesos coinciden, Resend no entrega dos
 * veces el mismo correo.
 */

const MAXIMO_INTENTOS = 5;
/** Correos que llevan un código, un enlace de entrada o una clave: enviados, su cuerpo ya no hace falta y no se conserva. */
const TIPOS_DE_ACCESO = ["segundo_paso", "recuperacion", "reinicio_acceso", "bienvenida"];

export type ResultadoCola = { enviados: number; fallidos: number; sinClave: boolean };

/**
 * Los atrasados, para la tarea de cada minuto. Lo recién encolado lo manda en el acto quien lo encoló: si la tarea también lo
 * tomara mientras sale, llegaría dos veces. Va de uno en uno y para a los 40 s, antes de que empiece la siguiente vuelta; y se
 * detiene al primer fallo, para no gastar los cinco intentos de un correo en unos segundos.
 */
export async function vaciarAtrasados(): Promise<ResultadoCola> {
  const fin = Date.now() + 40_000;
  let enviados = 0;

  for (;;) {
    const r = await vaciarColaCorreo(1, true);

    enviados += r.enviados;
    if (!r.enviados || Date.now() > fin) return { ...r, enviados };
  }
}

export async function vaciarColaCorreo(limite = 20, soloAtrasados = false): Promise<ResultadoCola> {
  const clave = limpiarEnv(process.env.RESEND_API_KEY);
  const desde = remitenteDelPortal();

  if (!clave || clave.includes("[")) {
    return { enviados: 0, fallidos: 0, sinClave: true };
  }

  const responder = (await parametros())["contacto.correo"];
  const baseUrl = origenDelSitio();
  const logoUrl = urlLogoCorreo(baseUrl);

  const filas = await consultar<{
    id: string;
    destinatario: string;
    copia: string[] | null;
    asunto: string;
    tipo: string | null;
    cuerpo_html: string;
    cuerpo_texto: string | null;
    adjuntos: unknown;
    intentos: number;
    clave_idempotencia: string | null;
  }>(
    `UPDATE correo_cola
        SET intentos = intentos + 1
      WHERE id IN (SELECT id FROM correo_cola
                    WHERE estado = 'pendiente' AND intentos < $1
                      -- Cada intento espera más que el anterior (2, 17, 62, 137 y 242 min): una caída de Resend no los agota.
                      AND (NOT $3::boolean OR created_at < now() - interval '1 minute' * (2 + 15 * intentos * intentos))
                    ORDER BY created_at
                    LIMIT $2
                      FOR UPDATE SKIP LOCKED)
      RETURNING id, destinatario, copia, asunto, tipo, cuerpo_html, cuerpo_texto, adjuntos, intentos, clave_idempotencia`,
    [MAXIMO_INTENTOS, limite, soloAtrasados],
  );

  let enviados = 0;
  let fallidos = 0;

  for (const fila of filas) {
    const html = fila.cuerpo_html
      .replaceAll("__APP_URL__", baseUrl)
      .replaceAll("__LOGO_URL__", logoUrl);
    const texto = fila.cuerpo_texto
      ? fila.cuerpo_texto.replaceAll("__APP_URL__", baseUrl).replaceAll("__LOGO_URL__", logoUrl)
      : null;
    const adjuntos = Array.isArray(fila.adjuntos) && fila.adjuntos.length > 0 ? fila.adjuntos : null;

    try {
      const archivos = adjuntos && (await adjuntosParaEnviar(adjuntos));
      const respuesta = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${clave}`,
          "Content-Type": "application/json",
          "Idempotency-Key": fila.clave_idempotencia || `${fila.id}:${fila.intentos}`,
        },
        body: JSON.stringify({
          from: desde,
          to: [fila.destinatario],
          ...(fila.copia?.length ? { cc: fila.copia } : {}),
          reply_to: responder,
          subject: fila.asunto,
          html,
          ...(texto ? { text: texto } : {}),
          ...(archivos ? { attachments: archivos } : {}),
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (respuesta.ok) {
        const datos = (await respuesta.json().catch(() => null)) as { id?: string } | null;
        const resendId = typeof datos?.id === "string" && datos.id.trim() ? datos.id.trim() : null;

        await consultarUna(
          `UPDATE correo_cola
              SET estado = 'enviado',
                  enviado_en = now(),
                  ultimo_error = NULL,
                  resend_id = COALESCE($2, resend_id),
                  cuerpo_html = CASE WHEN tipo = ANY($3::text[]) THEN '' ELSE cuerpo_html END,
                  cuerpo_texto = CASE WHEN tipo = ANY($3::text[]) THEN NULL ELSE cuerpo_texto END
            WHERE id = $1 RETURNING id`,
          [fila.id, resendId, TIPOS_DE_ACCESO],
        );
        enviados++;
        continue;
      }

      throw new Error(`Resend ${respuesta.status}: ${(await respuesta.text()).slice(0, 300)}`);
    } catch (error) {
      fallidos++;
      const msgError = String(error instanceof Error ? error.message : error).slice(0, 500);
      await consultarUna(
        `UPDATE correo_cola
            SET ultimo_error = $2,
                estado = CASE WHEN intentos >= $3 THEN 'fallido' ELSE estado END
          WHERE id = $1 RETURNING id`,
        [fila.id, msgError, MAXIMO_INTENTOS],
      ).catch(() => {});
      await registrar({
        usuarioId: null,
        accion: "correo.envio_error",
        entidad: "correo_cola",
        entidadId: fila.id,
        datos: {
          destinatario: fila.destinatario,
          tipo: fila.tipo ?? "general",
          intentos: fila.intentos,
          error: msgError,
        },
      });
    }
  }

  return { enviados, fallidos, sinClave: false };
}

import { registrar } from "@/lib/auditoria";
import { limpiarEnv, origenDelSitio, urlLogoCorreo } from "@/lib/correos-plantillas";
import { consultar, consultarUna } from "@/lib/db";
import { parametros } from "@/server/parametros/consultas";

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
const REMITENTE_RESPALDO = "Portal GlobalEffect <onboarding@resend.dev>";

export type ResultadoCola = { enviados: number; fallidos: number; sinClave: boolean };

export async function vaciarColaCorreo(limite = 20): Promise<ResultadoCola> {
  const clave = limpiarEnv(process.env.RESEND_API_KEY);
  const desde = limpiarEnv(process.env.RESEND_FROM) || REMITENTE_RESPALDO;

  if (!clave || clave.includes("[")) {
    return { enviados: 0, fallidos: 0, sinClave: true };
  }

  const responder = (await parametros())["contacto.correo"];
  const baseUrl = origenDelSitio();
  const logoUrl = urlLogoCorreo(baseUrl);

  const filas = await consultar<{
    id: string;
    destinatario: string;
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
                    ORDER BY created_at
                    LIMIT $2
                      FOR UPDATE SKIP LOCKED)
      RETURNING id, destinatario, asunto, tipo, cuerpo_html, cuerpo_texto, adjuntos, intentos, clave_idempotencia`,
    [MAXIMO_INTENTOS, limite],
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
          reply_to: responder,
          subject: fila.asunto,
          html,
          ...(texto ? { text: texto } : {}),
          ...(adjuntos ? { attachments: adjuntos } : {}),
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
                  resend_id = COALESCE($2, resend_id)
            WHERE id = $1 RETURNING id`,
          [fila.id, resendId],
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

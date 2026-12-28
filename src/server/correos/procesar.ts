import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import {
  armarCartaParaPatrocinador,
  cuerpoDeCarta,
  direccionDe,
  mesYATiempo,
  revisarTraduccion,
  type ModoEnvio,
  type MotivoCorreo,
} from "@/lib/correos-patrocinador";
import { remitenteDelPortal } from "@/lib/correos-plantillas";
import { parametros } from "@/server/parametros/consultas";

import { clasificarCarta } from "./clasificador";
import { vaciarColaCorreo } from "./cola";
import { guardarFotosDeCarta, type FotoCarta } from "./fotos";

/**
 * Recorrido de una carta, de que llega al buzón a que se entrega.
 *
 * El código decide; el modelo solo clasifica y traduce. Reglas que no cambian:
 *   · La carta se GUARDA antes de procesarla (los proveedores reintentan y un
 *     fallo a medias no debe perderla).
 *   · El estudiante se identifica por la dirección del remitente, que se puede
 *     falsificar: sin SPF/DKIM/DMARC en `pass`, la carta se retiene.
 *   · El destinatario sale SIEMPRE de la base (asignación activa → correo del
 *     patrocinador), nunca de la carta.
 *   · Toda carta con patrocinador termina en `retenido` y espera a una persona. Los motivos le dicen qué mirar.
 */

export type MensajeEntrante = {
  messageId: string;
  remitente: string;
  buzonDestino?: string | null;
  resendEmailId?: string | null;
  asunto: string | null;
  texto: string | null;
  html: string | null;
  recibidoEn: Date;
  autenticacion: "pass" | "fail" | "desconocida";
  adjuntos: number;
};

export type EstadoRecepcion =
  | "sin_identificar"
  | "sin_patrocinador"
  | "retenido"
  | "reenviado"
  | "duplicado"
  | "repetido"
  | "propio";

type FilaCarta = {
  id: string;
  estudiante_id: string;
  mes: string;
  texto_original: string;
  autenticacion: "pass" | "fail" | "desconocida";
  estudiante: string;
  adjuntos: number;
  /** Ya se guardaron unas fotos y otras no se pudieron abrir. */
  sin_abrir: boolean;
};

export async function recibirCorreo(mensaje: MensajeEntrante): Promise<EstadoRecepcion> {
  // Una carta enviada a la Fundación con copia puede volver por este mismo buzón: no es una carta nueva.
  if (direccionDe(mensaje.remitente) === direccionDe(remitenteDelPortal())) return "propio";

  const diaLimite = Number((await parametros())["correos.dia_limite"]);
  const { mes, aTiempo } = mesYATiempo(mensaje.recibidoEn, diaLimite);
  const cuerpo = cuerpoDeCarta(mensaje.texto, mensaje.html) || "(sin texto)";

  const nueva = await consultarUna<{ id: string }>(
    `INSERT INTO correo_patrocinador
       (message_id, remitente, buzon_destino, resend_email_id, asunto, mes, a_tiempo,
        recibido_en, texto_original, autenticacion, estado, motivos)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'sin_identificar',
             CASE WHEN $11::int > 0 THEN ARRAY['adjuntos'] ELSE '{}' END)
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [
      mensaje.messageId,
      mensaje.remitente,
      mensaje.buzonDestino?.slice(0, 320) ?? null,
      mensaje.resendEmailId?.slice(0, 200) ?? null,
      mensaje.asunto?.slice(0, 300) ?? null,
      mes,
      aTiempo,
      mensaje.recibidoEn,
      cuerpo,
      mensaje.autenticacion,
      mensaje.adjuntos,
    ],
  );

  if (!nueva) return "repetido";

  const direccion = direccionDe(mensaje.remitente);

  if (!direccion) return "sin_identificar";

  // También con el correo con el que entra al portal: muchos escriben desde ese.
  const estudiantes = await consultar<{ id: string }>(
    `SELECT e.id FROM estudiante e LEFT JOIN usuario u ON u.id = e.usuario_id
      WHERE (e.email = $1::citext OR u.email = $1::citext) AND e.estado = 'activo' AND e.tipo = 'becado'`,
    [direccion],
  );

  // Ninguno o varios: lo resuelve una persona, no se adivina.
  if (estudiantes.length !== 1) return "sin_identificar";

  await consultar(`UPDATE correo_patrocinador SET estudiante_id = $2 WHERE id = $1`, [
    nueva.id,
    estudiantes[0].id,
  ]);

  return continuarCarta(nueva.id);
}

/**
 * Del estudiante ya conocido a la decisión: patrocinador, duplicado, revisión
 * del modelo, comprobaciones propias y, si procede, reenvío. También sirve para
 * reprocesar una carta que quedó retenida por falta de clave.
 */
export async function continuarCarta(id: string): Promise<EstadoRecepcion> {
  const fila = await consultarUna<FilaCarta>(
    `SELECT c.id, c.estudiante_id, c.mes, c.texto_original, c.autenticacion,
            e.nombre AS estudiante,
            ('adjuntos' = ANY (c.motivos))::int AS adjuntos,
            ('adjuntos_sin_abrir' = ANY (c.motivos) AND c.fotos <> '[]'::jsonb) AS sin_abrir
       FROM correo_patrocinador c
       JOIN estudiante e ON e.id = c.estudiante_id
      WHERE c.id = $1 AND c.estado IN ('sin_identificar', 'sin_patrocinador', 'retenido')`,
    [id],
  );

  if (!fila) return "sin_identificar";

  const asignacion = await consultarUna<{
    asignacion_id: string;
    patrocinador_id: string;
    idioma: "es" | "en";
    email: string;
  }>(
    `SELECT a.id AS asignacion_id, p.id AS patrocinador_id, p.idioma, p.email::text AS email
       FROM asignacion_beca a
       JOIN patrocinador p ON p.id = a.patrocinador_id
      WHERE a.estudiante_id = $1 AND a.estado = 'activo'
        AND p.estado = 'activo' AND p.email IS NOT NULL
      ORDER BY a.fecha_inicio DESC
      LIMIT 1`,
    [fila.estudiante_id],
  );

  if (!asignacion) {
    await consultar(`UPDATE correo_patrocinador SET estado = 'sin_patrocinador' WHERE id = $1`, [id]);

    return "sin_patrocinador";
  }

  const previa = await consultarUna<{ id: string }>(
    `SELECT id FROM correo_patrocinador
      WHERE estudiante_id = $1 AND mes = $2 AND id <> $3
        AND estado IN ('retenido', 'reenviado')`,
    [fila.estudiante_id, fila.mes, id],
  );

  if (previa) {
    await consultar(`UPDATE correo_patrocinador SET estado = 'duplicado' WHERE id = $1`, [id]);

    return "duplicado";
  }

  const veredicto = await clasificarCarta(fila.texto_original, asignacion.idioma);

  const motivos = new Set<MotivoCorreo>(veredicto?.motivos ?? []);

  if (!veredicto) motivos.add("clasificador_no_disponible");
  if (fila.autenticacion !== "pass") motivos.add("remitente_no_verificado");
  if (fila.adjuntos > 0) motivos.add("adjuntos");
  if (fila.sin_abrir) motivos.add("adjuntos_sin_abrir");
  if (veredicto) revisarTraduccion(veredicto.traduccion).forEach((m) => motivos.add(m));

  try {
    await consultar(
      `UPDATE correo_patrocinador
          SET asignacion_id = $2, patrocinador_id = $3, patrocinador_correo = $4,
              traduccion = $5, veredicto = $6, motivos = $7, estado = 'retenido'
        WHERE id = $1`,
      [
        id,
        asignacion.asignacion_id,
        asignacion.patrocinador_id,
        asignacion.email,
        veredicto?.traduccion ?? null,
        veredicto?.veredicto ?? null,
        [...motivos],
      ],
    );
  } catch (error) {
    // La base garantiza una sola carta válida por estudiante y mes.
    if ((error as { code?: string }).code === "23505") {
      await consultar(`UPDATE correo_patrocinador SET estado = 'duplicado' WHERE id = $1`, [id]);

      return "duplicado";
    }

    throw error;
  }

  // Con la carta ya guardada: si una foto falla, la carta espera igual y «Volver a revisar» lo intenta otra vez.
  if (fila.adjuntos > 0) await guardarFotosDeCarta(id);

  return "retenido";
}

/**
 * Entrega la carta retenida a su patrocinador. Siempre la aprueba una persona (decisión de la Fundación, 27 dic 2026): el
 * reenvío automático que había se quitó, y sale solo la traducción, nunca el texto original.
 *
 * En modo «copia» va al correo de la Fundación con el patrocinador en copia. Las dos direcciones salen de la base, y el
 * correo del estudiante no aparece en ninguno de los dos. De las fotos salen solo las que se marcaron.
 */
export async function reenviarCarta(
  id: string,
  revisorId: string,
  { traduccion: traduccionEditada, modo = "directo", fotos: elegidas = [] }: { traduccion?: string | null; modo?: ModoEnvio; fotos?: readonly string[] } = {},
): Promise<boolean> {
  const fundacion = modo === "copia" ? direccionDe((await parametros())["contacto.correo"]) : null;

  // Sin el correo de la Fundación no se cambia de modo en silencio: la persona eligió otra cosa.
  if (modo === "copia" && !fundacion) return false;

  const hecho = await enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<{
      traduccion: string | null;
      estudiante: string;
      correo: string | null;
      idioma: "es" | "en";
      fotos: FotoCarta[];
    }>(
      `SELECT c.traduccion, c.fotos, e.nombre AS estudiante, p.email::text AS correo, p.idioma
         FROM correo_patrocinador c
         JOIN estudiante e ON e.id = c.estudiante_id
         JOIN patrocinador p ON p.id = c.patrocinador_id
        WHERE c.id = $1 AND c.estado = 'retenido'
          FOR UPDATE OF c`,
      [id],
    );

    const carta = rows[0];
    const editada = traduccionEditada?.trim();
    const traduccionFinal = editada || carta?.traduccion || "";

    if (!carta || !traduccionFinal || !carta.correo) return false;

    // Lo marcado tiene que ser de ESTA carta y seguir ahí; si no, se revisa otra vez en vez de enviar menos.
    const fotos = carta.fotos.map((f) => ({ ...f, aprobada: elegidas.includes(f.id) }));
    const salen = fotos.filter((f) => f.aprobada);

    if (salen.length !== new Set(elegidas).size) return false;

    const correo = armarCartaParaPatrocinador({
      idioma: carta.idioma,
      estudiante: carta.estudiante,
      traduccion: traduccionFinal,
    });

    // El correo se encola EN LA MISMA transacción que marca la carta como
    // reenviada: si algo falla a medias no queda un correo en cola de una carta
    // que sigue retenida (y que saldría dos veces).
    const cola = await cliente.query<{ id: string }>(
      `INSERT INTO correo_cola (destinatario, asunto, cuerpo_html, cuerpo_texto, tipo, clave_idempotencia, copia, adjuntos)
       VALUES ($1, $2, $3, $4, 'patrocinador', $5, $6, $7::jsonb)
       RETURNING id`,
      [
        fundacion ?? carta.correo,
        correo.asunto,
        correo.html,
        correo.texto,
        `carta:${id}`,
        fundacion ? [carta.correo] : null,
        salen.length ? JSON.stringify(salen.map((f, i) => ({ ruta: f.ruta, filename: `foto-${i + 1}.jpg` }))) : null,
      ],
    );
    const colaId = cola.rows[0]?.id;

    await cliente.query(
      `UPDATE correo_patrocinador
          SET estado = 'reenviado',
              traduccion = $4,
              patrocinador_correo = $5,
              estado_entrega = 'enviado',
              correo_cola_id = $2,
              revisado_por = $3,
              revisado_en = now(),
              modo_envio = $6,
              fotos = $7::jsonb
        WHERE id = $1`,
      [id, colaId || null, revisorId, traduccionFinal, carta.correo, modo, JSON.stringify(fotos)],
    );

    return true;
  });

  if (hecho) await vaciarColaCorreo().catch((e) => console.error("[correos] cola", e));

  return hecho;
}

/**
 * Actualiza el estado de entrega de una carta reenviada cuando Resend envía
 * los webhooks `email.delivered` o `email.bounced`.
 */
export async function registrarEstadoEntregaResend({
  resendId,
  estado,
  detalle,
  fecha,
}: {
  resendId: string;
  estado: "entregado" | "rebotado";
  detalle?: string | null;
  fecha?: Date;
}): Promise<boolean> {
  const fila = await consultarUna<{ id: string }>(
    `UPDATE public.correo_patrocinador c
        SET estado_entrega = $2,
            entrega_detalle = $3,
            entrega_en = COALESCE($4, now())
       FROM public.correo_cola q
      WHERE q.id = c.correo_cola_id
        AND q.resend_id = $1
        -- Con copia hay dos destinos: que a uno le llegara no borra que el otro rebotó.
        AND NOT ($2 = 'entregado' AND c.estado_entrega = 'rebotado')
      RETURNING c.id`,
    [resendId, estado, detalle?.slice(0, 400) ?? null, fecha ?? null],
  );

  return Boolean(fila);
}

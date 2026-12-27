import { limpiarEnv } from "@/lib/correos-plantillas";
import { consultar, consultarUna } from "@/lib/db";
import type { EstadoCarta } from "@/lib/correos-patrocinador";
import { nombreDistinguible } from "@/server/estudiantes/homonimos";

export type CartaPorRevisar = {
  id: string;
  remitente: string;
  buzon_destino: string | null;
  asunto: string | null;
  estado: "sin_identificar" | "sin_patrocinador" | "retenido";
  mes: string;
  a_tiempo: boolean;
  recibido_en: string;
  estudiante: string | null;
  matricula: string | null;
  patrocinador: string | null;
  patrocinador_correo: string | null;
  patrocinador_idioma: "es" | "en" | null;
  veredicto: "limpio" | "revisar" | null;
  motivos: string[];
  autenticacion: string;
  /** Recortados: la bandeja es una lista, no un lector de correo. */
  traduccion: string | null;
  original: string;
};

/** Cartas que esperan a una persona. Lo de otros estados ya está resuelto. */
export async function cartasPorRevisar(): Promise<CartaPorRevisar[]> {
  return consultar<CartaPorRevisar>(
    `SELECT c.id, c.remitente::text AS remitente, c.buzon_destino, c.asunto,
            c.estado, c.mes, c.a_tiempo, c.recibido_en::text AS recibido_en,
            e.nombre AS estudiante, e.matricula,
            p.nombre AS patrocinador,
            COALESCE(c.patrocinador_correo, p.email::text) AS patrocinador_correo,
            p.idioma AS patrocinador_idioma,
            c.veredicto, c.motivos, c.autenticacion,
            left(c.traduccion, 2500)     AS traduccion,
            left(c.texto_original, 2500) AS original
       FROM correo_patrocinador c
       LEFT JOIN estudiante   e ON e.id = c.estudiante_id
       LEFT JOIN patrocinador p ON p.id = c.patrocinador_id
      WHERE c.estado IN ('sin_identificar', 'sin_patrocinador', 'retenido')
      ORDER BY c.recibido_en`,
  );
}

export type CartaEnviadaReciente = {
  id: string;
  remitente: string;
  buzon_destino: string | null;
  asunto: string | null;
  mes: string;
  a_tiempo: boolean;
  recibido_en: string;
  estudiante: string | null;
  matricula: string | null;
  patrocinador: string | null;
  patrocinador_correo: string | null;
  patrocinador_idioma: "es" | "en" | null;
  estado_entrega: "enviado" | "entregado" | "rebotado" | null;
  entrega_detalle: string | null;
  entrega_en: string | null;
  automatica: boolean;
  revisor: string | null;
};

/** Últimas cartas reenviadas del mes actual con estado de entrega de Resend. */
export async function cartasEnviadasRecientes(mes: string): Promise<CartaEnviadaReciente[]> {
  return consultar<CartaEnviadaReciente>(
    `SELECT c.id, c.remitente::text AS remitente, c.buzon_destino, c.asunto,
            c.mes, c.a_tiempo, c.recibido_en::text AS recibido_en,
            e.nombre AS estudiante, e.matricula,
            p.nombre AS patrocinador,
            COALESCE(c.patrocinador_correo, p.email::text) AS patrocinador_correo,
            p.idioma AS patrocinador_idioma,
            COALESCE(c.estado_entrega, 'enviado') AS estado_entrega,
            c.entrega_detalle,
            c.entrega_en::text AS entrega_en,
            (c.revisado_por IS NULL) AS automatica,
            u.nombre AS revisor
       FROM correo_patrocinador c
       LEFT JOIN estudiante   e ON e.id = c.estudiante_id
       LEFT JOIN patrocinador p ON p.id = c.patrocinador_id
       LEFT JOIN usuario      u ON u.id = c.revisado_por
      WHERE c.estado = 'reenviado'
        AND ($1 = '' OR c.mes = $1)
      ORDER BY COALESCE(c.revisado_en, c.creado_en) DESC
      LIMIT 25`,
    [mes],
  );
}

export type FilaPatrocinadorMes = {
  patrocinador_id: string;
  patrocinador: string;
  idioma: string;
  estudiante_id: string;
  estudiante: string;
  correo: EstadoCarta;
};

/**
 * Cada patrocinador con sus becados activos y el estado de la carta del mes.
 * Un patrocinador puede tener varios estudiantes, de ahí que sea una fila por
 * pareja y no por patrocinador.
 */
export async function cartasPorPatrocinador(mes: string): Promise<FilaPatrocinadorMes[]> {
  return consultar<FilaPatrocinadorMes>(
    `SELECT p.id AS patrocinador_id, p.nombre AS patrocinador, p.idioma,
            e.id AS estudiante_id, e.nombre AS estudiante,
            CASE
              WHEN c.ok    THEN 'cumplio'
              WHEN c.rev   THEN 'en_revision'
              WHEN c.tarde THEN 'tardia'
              ELSE 'no_envio'
            END AS correo
       FROM asignacion_beca a
       JOIN patrocinador p ON p.id = a.patrocinador_id
       JOIN estudiante   e ON e.id = a.estudiante_id AND e.estado = 'activo'
       LEFT JOIN LATERAL (
              SELECT bool_or(estado = 'reenviado' AND a_tiempo)                    AS ok,
                     bool_or(estado = 'retenido'  AND a_tiempo)                    AS rev,
                     bool_or(estado IN ('reenviado', 'retenido') AND NOT a_tiempo) AS tarde
                FROM correo_patrocinador
               WHERE estudiante_id = e.id AND mes = $1) c ON TRUE
      WHERE a.estado = 'activo' AND p.estado = 'activo'
      ORDER BY p.nombre, e.nombre`,
    [mes],
  );
}

/** Estudiantes activos, para vincular una carta de remitente desconocido. */
export async function estudiantesActivosParaVincular(): Promise<{ id: string; nombre: string; email: string | null }[]> {
  return consultar(
    `SELECT e.id, ${nombreDistinguible("e")} AS nombre, e.email::text AS email FROM estudiante e WHERE e.estado = 'activo' AND e.tipo = 'becado' ORDER BY e.nombre`,
  );
}

export type DominioResend = {
  nombre: string;
  estado: string;
};

export type FalloColaCorreo = {
  id: string;
  destinatario: string;
  asunto: string;
  tipo: string;
  estado: "pendiente" | "fallido";
  intentos: number;
  ultimo_error: string | null;
  creado_en: string;
};

export type EventoErrorCorreo = {
  id: string;
  etapa: "envio" | "recepcion" | "rebote";
  destinatario_o_origen: string;
  detalle: string;
  fecha: string;
};

export type EstadoApiCorreos = {
  consultadoEn: string;
  apiConfigurada: boolean;
  apiEstado: "conectada" | "solo_envio" | "error" | "sin_clave";
  apiCodigoHttp: number | null;
  apiMensaje: string | null;
  webhookConfigurado: boolean;
  remitente: string;
  dominios: DominioResend[];
  resumenCola: {
    pendientes: number;
    enviadosCartas: number;
    fallidos: number;
    rebotados: number;
  };
  colaFallida: FalloColaCorreo[];
  eventosError: EventoErrorCorreo[];
};

/** ¿Hay alguna entrada conectada? Hasta entonces no se le da la dirección al estudiante: su carta se perdería. */
export function recepcionDeCartasLista(): boolean {
  return [process.env.RESEND_WEBHOOK_SECRET, process.env.CORREO_ENTRANTE_SECRET].some((s) => {
    const valor = limpiarEnv(s);
    return Boolean(valor && !valor.includes("["));
  });
}

/**
 * Diagnóstico en vivo de la API de Resend y registro consolidado de fallos al
 * enviar (`correo_cola`, rebotes) o recibir (`audit_log` del webhook inbound).
 *
 * Solo los correos a patrocinadores (`tipo = 'patrocinador'`): la pantalla es la de cartas. El resto de la cola lo sigue
 * el equipo técnico desde Inicio y su panel.
 */
export async function estadoApiCorreos(): Promise<EstadoApiCorreos> {
  const clave = limpiarEnv(process.env.RESEND_API_KEY);
  const secretoWebhook = limpiarEnv(process.env.RESEND_WEBHOOK_SECRET);
  const remitente = limpiarEnv(process.env.RESEND_FROM) || "Portal GlobalEffect <onboarding@resend.dev>";
  const apiConfigurada = Boolean(clave && !clave.includes("["));
  const webhookConfigurado = Boolean(secretoWebhook && !secretoWebhook.includes("["));

  let apiEstado: EstadoApiCorreos["apiEstado"] = apiConfigurada ? "error" : "sin_clave";
  let apiCodigoHttp: number | null = null;
  let apiMensaje: string | null = null;
  let dominios: DominioResend[] = [];

  const consultarResend = async () => {
    if (!apiConfigurada) return;
    try {
      const res = await fetch("https://api.resend.com/domains", {
        headers: { Authorization: `Bearer ${clave}` },
        cache: "no-store",
        signal: AbortSignal.timeout(4_500),
      });
      apiCodigoHttp = res.status;

      if (res.ok) {
        const json = (await res.json().catch(() => null)) as {
          data?: { name?: string; status?: string }[];
        } | null;
        apiEstado = "conectada";
        dominios = (json?.data ?? []).map((d) => ({
          nombre: String(d.name ?? "—"),
          estado: String(d.status ?? "unknown"),
        }));
      } else {
        const txt = (await res.text().catch(() => "")).slice(0, 260);
        if (res.status === 401 && /restricted to only send/i.test(txt)) {
          apiEstado = "solo_envio";
          apiMensaje = txt;
        } else {
          apiEstado = "error";
          apiMensaje = txt || `HTTP ${res.status}`;
        }
      }
    } catch (error) {
      apiEstado = "error";
      apiMensaje = String(error instanceof Error ? error.message : error).slice(0, 260);
    }
  };

  const [_, resumenFila, colaFallida, rebotes, bitacora] = await Promise.all([
    consultarResend(),
    consultarUna<{
      pendientes: number;
      enviados_cartas: number;
      fallidos: number;
      rebotados: number;
    }>(
      `SELECT
         (SELECT count(*)::int FROM public.correo_cola WHERE tipo = 'patrocinador' AND estado = 'pendiente') AS pendientes,
         (SELECT count(*)::int FROM public.correo_cola WHERE estado = 'enviado' AND (tipo = 'patrocinador' OR clave_idempotencia LIKE 'carta:%')) AS enviados_cartas,
         (SELECT count(*)::int FROM public.correo_cola WHERE tipo = 'patrocinador' AND (estado = 'fallido' OR (estado = 'pendiente' AND ultimo_error IS NOT NULL))) AS fallidos,
         (SELECT count(*)::int FROM public.correo_patrocinador WHERE estado_entrega = 'rebotado') AS rebotados`,
    ),
    consultar<FalloColaCorreo>(
      `SELECT id,
              destinatario,
              asunto,
              COALESCE(tipo, 'general') AS tipo,
              estado,
              intentos,
              ultimo_error,
              created_at::text AS creado_en
         FROM public.correo_cola
        WHERE tipo = 'patrocinador' AND (estado = 'fallido' OR ultimo_error IS NOT NULL)
        ORDER BY created_at DESC
        LIMIT 12`,
    ),
    consultar<{
      id: string;
      patrocinador_correo: string | null;
      entrega_detalle: string | null;
      fecha: string;
    }>(
      `SELECT id,
              patrocinador_correo,
              entrega_detalle,
              COALESCE(entrega_en, revisado_en, creado_en)::text AS fecha
         FROM public.correo_patrocinador
        WHERE estado_entrega = 'rebotado'
        ORDER BY COALESCE(entrega_en, revisado_en, creado_en) DESC
        LIMIT 10`,
    ),
    consultar<{
      id: string;
      accion: string;
      datos: Record<string, unknown> | null;
      created_at: string;
    }>(
      `SELECT id, accion, datos, created_at::text AS created_at
         FROM public.audit_log
        WHERE accion = 'correo.recepcion_error'
           OR (accion = 'correo.envio_error' AND datos->>'tipo' = 'patrocinador')
           OR (accion = 'correo.rebote' AND EXISTS (
                 SELECT 1 FROM public.correo_cola q WHERE q.resend_id = datos->>'resendId' AND q.tipo = 'patrocinador'))
        ORDER BY created_at DESC
        LIMIT 15`,
    ),
  ]);

  const eventosError: EventoErrorCorreo[] = [
    ...bitacora.map((b): EventoErrorCorreo => {
      const datos = b.datos ?? {};
      const etapa: EventoErrorCorreo["etapa"] =
        b.accion === "correo.recepcion_error"
          ? "recepcion"
          : b.accion === "correo.rebote"
            ? "rebote"
            : "envio";
      const origen =
        typeof datos.destinatario === "string"
          ? datos.destinatario
          : typeof datos.resendId === "string"
            ? `Resend ID: ${datos.resendId}`
            : "Resend API";
      const detalle = typeof datos.error === "string" ? datos.error : b.accion;
      return {
        id: `audit-${b.id}`,
        etapa,
        destinatario_o_origen: origen,
        detalle,
        fecha: b.created_at,
      };
    }),
    ...rebotes.map((r): EventoErrorCorreo => ({
      id: `rebote-${r.id}`,
      etapa: "rebote",
      destinatario_o_origen: r.patrocinador_correo ?? "—",
      detalle: r.entrega_detalle ?? "Rebotado",
      fecha: r.fecha,
    })),
  ]
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
    .slice(0, 15);

  return {
    consultadoEn: new Date().toISOString(),
    apiConfigurada,
    apiEstado,
    apiCodigoHttp,
    apiMensaje,
    webhookConfigurado,
    remitente,
    dominios,
    resumenCola: {
      pendientes: resumenFila?.pendientes ?? 0,
      enviadosCartas: resumenFila?.enviados_cartas ?? 0,
      fallidos: resumenFila?.fallidos ?? 0,
      rebotados: resumenFila?.rebotados ?? 0,
    },
    colaFallida,
    eventosError,
  };
}

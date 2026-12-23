/**
 * Tipos y constantes para la Agenda Institucional de Reuniones.
 *
 * Reemplazo institucional del antiguo módulo de psicología:
 * Gestión de reuniones tanto para el personal interno como para estudiantes.
 */

export const TIPOS_REUNION = [
  "coordinacion",
  "seguimiento_estudiante",
  "departamental",
  "direccion",
  "tutoria",
  "general",
] as const;

export type TipoReunion = (typeof TIPOS_REUNION)[number];

export const MODALIDADES_REUNION = ["presencial", "virtual", "hibrida"] as const;
export type ModalidadReunion = (typeof MODALIDADES_REUNION)[number];

/**
 * Con qué se une una reunión virtual o híbrida (0212). «nativa» es la sala del portal (WebRTC, hasta
 * `MAXIMO_SALA_NATIVA` personas); las demás se unen con su enlace.
 */
export const PLATAFORMAS_REUNION = ["nativa", "meet", "zoom", "teams", "webex", "whereby", "jitsi", "otro"] as const;
export type PlataformaReunion = (typeof PLATAFORMAS_REUNION)[number];

/**
 * Cuántos caben en la sala nativa. Con el servidor de video de Cloudflare (`SFU_APP_ID`), una clase entera; sin él la
 * llamada va de navegador a navegador y cada uno sube su video a todos: con más de seis se pone pesada.
 */
export const MAXIMO_SALA_NATIVA = 50;
export const MAXIMO_SIN_SERVIDOR = 6;

/** Minutos antes del recordatorio (push y campana); 1440 es «un día antes». */
export const RECORDATORIOS_REUNION = [10, 15, 30, 60, 1440] as const;

export const REPETICIONES_REUNION = ["semanal", "quincenal", "mensual"] as const;
export type RepeticionReunion = (typeof REPETICIONES_REUNION)[number];

/** Tope de reuniones de una serie: un año de mensuales, medio año de semanales. */
const TOPE_SERIE: Record<RepeticionReunion, number> = { semanal: 26, quincenal: 13, mensual: 12 };

/**
 * Las fechas de una serie, empezando por la primera y sin pasar de `hasta`. La mensual cae el mismo día de cada
 * mes y, si el mes es más corto, el último día (31 ene → 28 feb → 31 mar), sin arrastrar el recorte.
 */
export function fechasDeSerie(primera: string, repeticion: RepeticionReunion, hasta: string): string[] {
  const [a, m, d] = primera.split("-").map(Number);
  const fechas: string[] = [];

  for (let i = 0; i < TOPE_SERIE[repeticion]; i++) {
    let fecha: Date;

    if (repeticion === "mensual") {
      const ultimo = new Date(Date.UTC(a, m - 1 + i + 1, 0)).getUTCDate();
      fecha = new Date(Date.UTC(a, m - 1 + i, Math.min(d, ultimo)));
    } else {
      fecha = new Date(Date.UTC(a, m - 1, d + i * (repeticion === "semanal" ? 7 : 14)));
    }
    const clave = fecha.toISOString().slice(0, 10);

    if (clave > hasta) break;
    fechas.push(clave);
  }

  return fechas;
}

export const ESTADOS_REUNION = [
  "programada",
  "en_curso",
  "realizada",
  "cancelada",
  "reprogramada",
] as const;
export type EstadoReunion = (typeof ESTADOS_REUNION)[number];

export const ROLES_EN_REUNION = [
  "anfitrion",
  "participante",
  "invitado",
  "secretario",
] as const;
export type RolEnReunion = (typeof ROLES_EN_REUNION)[number];

export const ASISTENCIAS_REUNION = [
  "pendiente",
  "confirmada",
  "asistio",
  "ausente",
  "justificada",
] as const;
export type AsistenciaReunion = (typeof ASISTENCIAS_REUNION)[number];

export type ReunionParticipante = {
  id: string;
  reunion_id: string;
  usuario_id: string | null;
  estudiante_id: string | null;
  rol_en_reunion: RolEnReunion;
  asistencia: AsistenciaReunion;
  nota: string | null;
  nombre: string;
  email: string | null;
  tipo_participante: "personal" | "estudiante";
};

export type Reunion = {
  id: string;
  folio: number;
  titulo: string;
  descripcion: string | null;
  tipo: TipoReunion;
  modalidad: ModalidadReunion;
  lugar_o_enlace: string | null;
  fecha: string; // YYYY-MM-DD
  hora_inicio: string; // HH:MM
  hora_fin: string; // HH:MM
  organizador_usuario_id: string;
  organizador_nombre: string;
  organizador_email: string;
  estudiante_id: string | null;
  estudiante_nombre: string | null;
  estado: EstadoReunion;
  conclusiones_o_minuta: string | null;
  plataforma: PlataformaReunion | null;
  recordatorio_min: number | null;
  serie_id: string | null;
  repeticion: RepeticionReunion | null;
  agenda: string | null;
  participantes?: ReunionParticipante[];
  creado_en: string;
  actualizado_en: string;
};

export type MetricasReuniones = {
  total_reuniones: number;
  programadas: number;
  realizadas_mes: number;
  total_participantes: number;
};

export type CandidatoParticipante = {
  id: string;
  nombre: string;
  email: string;
  tipo: "personal" | "estudiante";
  detalle_rol?: string;
};

// ── Sala nativa: asistencia, notas y grabación (0219) ─────────────────────────

/** Quien pidió entrar por el enlace compartido (0223). */
export type EstadoInvitado = "espera" | "admitido" | "rechazado" | "retirado";
export type PersonaEnEspera = { id: string; nombre: string; con_cuenta: boolean };

/** Cada cuánto pregunta la pantalla de espera si ya lo admitieron, y la sala si hay alguien esperando. */
export const PREGUNTA_ESPERA_MS = 4_000;

/** Cada cuánto dice el navegador «sigo aquí». Si se cierra de golpe, la salida es el último latido. */
export const LATIDO_SALA_MS = 30_000;

/** Lo que se marca a mano al pasar lista. */
export const ASISTENCIAS_LISTA = ["asistio", "ausente", "justificada"] as const;
export type AsistenciaLista = (typeof ASISTENCIAS_LISTA)[number];

export const REACCIONES_SALA = ["me_gusta", "corazon", "celebrar", "risa"] as const;
export type ReaccionSala = (typeof REACCIONES_SALA)[number];

export const TIPOS_GRABACION = ["video", "audio"] as const;
export type TipoGrabacion = (typeof TIPOS_GRABACION)[number];

/** Duración de cada parte que se sube y tope por parte (Vercel corta el cuerpo de una petición en 4.5 MB). */
export const PARTE_GRABACION_MS = 20_000;
export const MAXIMO_PARTE_BYTES = 4_000_000;

/** Lo que cada persona puede enviar a la sala. */
export type TipoPista = "audio" | "video" | "pantalla";
/** Recuadros por página en una sala con mucha gente. */
export const RECUADROS_POR_PAGINA = 9;

/** Un mes y se borran solas (`server/reuniones/caducidad.ts`): las grabaciones y lo que Elly transcribió. */
export const DIAS_GRABACION = 30;

/**
 * Tope de una grabación (2 h) y del conjunto. El del conjunto es para el plan gratis de Supabase, que trae 1 GB para
 * TODO el portal; con el Pro (100 GB) se sube con `GRABACIONES_MAX_GB`, sin tocar el código.
 */
export const MAXIMO_PARTES = 360;
export const MAXIMO_GRABACIONES_BYTES = 600_000_000;

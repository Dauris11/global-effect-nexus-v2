/**
 * Valores que admite un expediente, copiados de los tipos de la migración 0005.
 *
 * Viven aquí y no junto a las Server Actions porque un módulo `"use server"`
 * solo puede exportar funciones asíncronas, y estas listas las necesitan los
 * dos lados: el formulario para pintar los desplegables y el servidor para
 * volver a comprobar lo que llega.
 *
 * Ojo con `docs/historico/prototipo-base44/prompt-formulario-expediente.md`: describe el formulario del prototipo, que era plano
 * y tenía cuatro estados. La base tiene ocho —los cuatro primeros son el
 * pipeline de reclutamiento— y las claves de `messages` ya están escritas para
 * los ocho. Manda la base.
 */

import {
  Ban,
  CheckCircle2,
  CircleSlash,
  GraduationCap,
  type LucideIcon,
  PauseCircle,
  Send,
  Sparkles,
  MessagesSquare,
  UserMinus,
  UserPlus,
  UserX,
} from "@/components/ui/icon";

/**
 * `becado` desde la 0047 (el `regular` era el alumno de curso técnico y los cursos ya
 * no existen). `externo` (0184): quien toma clases de Global Effect 360 sin ser becado;
 * se crea desde Configuración › Usuarios, nunca desde el expediente, y queda fuera de
 * becas, costos, patrocinios, comida, transporte y servicio mensual: esas listas filtran
 * `tipo = 'becado'` (y no `<> 'externo'`, para que un tipo futuro quede fuera por defecto).
 */
export const TIPOS_ESTUDIANTE = ["becado", "externo"] as const;


/**
 * Los cinco primeros son el embudo de entrada (entrevistado → reclutado → postulado →
 * academia, o no_calificado si no pasó la entrevista, migración 0206); los demás, la vida
 * académica. `standby_tecnico` se retiró del embudo activo tras el cierre de
 * los cursos técnicos (0047/0086); su entrada visual se conserva en
 * `ESTADO_VISUAL` por compatibilidad con registros históricos.
 */
export const ESTADOS_ESTUDIANTE = [
  "entrevistado",
  "no_calificado",
  "reclutado",
  "postulado",
  "academia_liderazgo",
  "activo",
  "inactivo",
  "graduado",
  "suspendido",
  "retirado",
] as const;

/**
 * Quién tiene cuenta del portal vinculada al expediente: los becados activos y, desde el registro por grupo (0245), los de
 * la Academia de Liderazgo, que también van a la reunión mensual. Quien está postulado todavía no es de la Fundación, y a
 * quien está suspendido se le corta el acceso: ninguno de los dos entra. El almuerzo y el servicio mensual siguen siendo solo de activos (`becadoActivo`).
 */
export const ESTADOS_CON_CUENTA = ["activo", "academia_liderazgo"] as const satisfies readonly (typeof ESTADOS_ESTUDIANTE)[number][];

export function llevaCuenta(estado: string): boolean {
  return (ESTADOS_CON_CUENTA as readonly string[]).includes(estado);
}

/** Los estados de quien ya no es parte de la Fundación: piden un motivo, cierran su patrocinio y liberan sus clases (`server/expedientes/salida.ts`). */
export const ESTADOS_DE_SALIDA = ["inactivo", "graduado", "suspendido", "retirado"] as const satisfies readonly (typeof ESTADOS_ESTUDIANTE)[number][];

export const esSalida = (estado: string): boolean => (ESTADOS_DE_SALIDA as readonly string[]).includes(estado);

/** El camino de la beca. Dos situaciones con el mismo número están a la misma altura (suspendido → activo no es volver atrás). */
const ALTURA: Record<(typeof ESTADOS_ESTUDIANTE)[number], number> = {
  entrevistado: 0,
  no_calificado: 0,
  reclutado: 1,
  postulado: 2,
  academia_liderazgo: 3,
  activo: 4,
  inactivo: 4,
  suspendido: 4,
  retirado: 4,
  graduado: 5,
};

export const esVolverAtras = (actual: string, nuevo: string): boolean =>
  esEstadoEstudiante(actual) && esEstadoEstudiante(nuevo) && ALTURA[nuevo] < ALTURA[actual];

/** Salir de la Fundación o volver a una etapa anterior se explica siempre (28 dic 2026). La regla la aplica `server/expedientes/situacion.ts`. */
export const pideMotivo = (actual: string, nuevo: string): boolean => actual !== nuevo && (esSalida(nuevo) || esVolverAtras(actual, nuevo));

export const GENEROS = ["masculino", "femenino", "otro"] as const;

/** `familiar.parentesco`. Los cinco primeros son los bloques fijos del formulario. */
export const PARENTESCOS = [
  "padre",
  "madre",
  "tutor",
  "madrastra",
  "padrastro",
  "hermano",
  "hermana",
  "otro",
] as const;

/**
 * Los cinco bloques fijos de familia; el resto de parentescos se añaden aparte.
 *
 * Vive aquí y no solo en el formulario porque la Server Action de guardado la
 * necesita igual: es la lista de qué filas de `familiar` borrar y volver a
 * escribir en cada edición, sin tocar un "hermano" u "otro" que hubiera
 * quedado de otra vía.
 */
export const FAMILIA_FIJA = PARENTESCOS.slice(0, 5);

export const CASA_PROPIA = ["si", "no", "alquilada", "prestada"] as const;

export const BANO = ["dentro", "fuera"] as const;

/**
 * `envio_correo_patrocinador`. Valor por defecto de la base: `pendiente`.
 *
 * Aquí hay una discrepancia sin resolver y conviene dejarla escrita: el
 * comentario de la columna en la migración 0005 dice "pendiente, enviado,
 * no_aplica", mientras que `docs/historico/prototipo-base44/prompt-formulario-expediente.md` y las claves ya traducidas
 * (`records.followUp.*`) dicen sí / no / pendiente. La columna es TEXT sin
 * CHECK, así que nada de las dos está impuesto.
 *
 * Se sigue a la especificación y a las etiquetas, que son dos fuentes de acuerdo
 * frente a un comentario. Cuando llegue la escritura de S5 hay que decidirlo de
 * verdad y, si gana el comentario, añadir las dos etiquetas que faltan.
 */
export const ENVIO_CORREO = ["pendiente", "si", "no"] as const;

/** `asistio_reunion_mensual`. Coincide en las tres fuentes. */
export const ASISTIO_REUNION = ["si", "no", "justificado"] as const;

export type TipoEstudiante = (typeof TIPOS_ESTUDIANTE)[number];
export type EstadoEstudiante = (typeof ESTADOS_ESTUDIANTE)[number];

export function esEstadoEstudiante(valor: unknown): valor is EstadoEstudiante {
  return (
    typeof valor === "string" &&
    (ESTADOS_ESTUDIANTE as readonly string[]).includes(valor)
  );
}

/**
 * Cómo se ve cada estado: insignia, franja de la tarjeta e icono.
 *
 * Las tres señales van juntas en una sola entrada a propósito. Antes el color
 * vivía aquí y la franja lo reutilizaba por su cuenta; con el icono serían tres
 * sitios que hay que acordarse de mover a la vez cada vez que se toca un estado,
 * y basta olvidar uno para que la tarjeta diga una cosa y la insignia otra.
 *
 * El reparto de color sigue siendo por PESO —gris el embudo, que aún no es
 * firme; azul lo que ya cuenta— con las dos excepciones de `SEMAFORO`: `activo`
 * en verde y `suspendido` en rojo, que son los dos que tienen que saltar en una
 * lista de ocho. Ver el porqué en `src/lib/paleta.ts`.
 *
 * El icono no es decoración: es lo que separa `reclutado` de `inactivo`, que
 * comparten gris, y lo único que sobrevive en escala de grises o para quien no
 * distingue matices.
 *
 * `franja` va aparte de `insignia` porque la franja solo pinta fondo: necesita
 * un color sólido y visible aunque la insignia sea clara con texto oscuro.
 *
 * OJO: `icono` es un componente, y un componente no cruza de servidor a
 * cliente —React solo serializa objetos planos—. Una pantalla de servidor no
 * puede leer el icono de aquí y pasarlo por props a un componente `"use
 * client"`: lo que se pasa es `estado`, la cadena, y el cliente resuelve el
 * icono llamando a `visualDeEstado` por su cuenta.
 *
 * Clases literales para que Tailwind las compile.
 */
export const ESTADO_VISUAL: Record<
  string,
  { insignia: string; franja: string; icono: LucideIcon }
> = {
  entrevistado: {
    insignia: "bg-muted text-tinta-2",
    franja: "bg-linea",
    icono: MessagesSquare,
  },
  no_calificado: {
    insignia: "bg-linea text-tinta-2",
    franja: "bg-linea-fuerte",
    icono: UserX,
  },
  reclutado: {
    insignia: "bg-muted text-tinta-2",
    franja: "bg-linea-fuerte",
    icono: UserPlus,
  },
  postulado: {
    insignia: "bg-linea text-tinta-2",
    franja: "bg-tinta-3",
    icono: Send,
  },
  academia_liderazgo: {
    insignia: "bg-marca-500/15 text-marca-700",
    franja: "bg-marca-300",
    icono: Sparkles,
  },
  standby_tecnico: {
    insignia: "bg-marca-700/10 text-marca-800",
    franja: "bg-marca-500",
    icono: PauseCircle,
  },
  activo: {
    insignia: "bg-status-success text-card",
    franja: "bg-status-success",
    icono: CheckCircle2,
  },
  inactivo: {
    insignia: "bg-muted text-tinta-3",
    franja: "bg-linea",
    icono: CircleSlash,
  },
  graduado: {
    insignia: "bg-marca-700 text-white",
    franja: "bg-marca-700",
    icono: GraduationCap,
  },
  retirado: {
    insignia: "bg-linea text-tinta-2",
    franja: "bg-linea-fuerte",
    icono: UserMinus,
  },
  suspendido: {
    insignia: "bg-status-danger text-white",
    franja: "bg-status-danger",
    icono: Ban,
  },
};

/** Un estado que no esté en el mapa no debe romper la pantalla. */
export function visualDeEstado(estado: string) {
  return ESTADO_VISUAL[estado] ?? ESTADO_VISUAL.inactivo;
}

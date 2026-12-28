import { BookOpen, ClipboardCheck, HeartPulse, Home, School, Users, type LucideIcon } from "@/components/ui/icon";

import { FAMILIA_FIJA } from "@/lib/expedientes";
import { claveDia } from "@/lib/fechas";

/**
 * La ficha del reclutado ES el futuro expediente: el profesor de Habitudes la llena en la
 * visita y Administración la completa después (universidad, carrera…). Aquí vive lo que
 * comparten el formulario guiado, la ficha del director y la Server Action, para que los
 * tres hablen de los mismos campos y de los mismos obligatorios.
 *
 * La ficha es un `Record` de texto con las claves EXACTAS que lee la acción en el FormData:
 * así el borrador se guarda con un `JSON.stringify` y el envío es copiar claves.
 */
export type FichaReclutado = Record<string, string>;

const PARTES_FAMILIAR = ["nombre", "edad", "telefono", "profesion"] as const;

export const CAMPOS_FAMILIA = FAMILIA_FIJA.flatMap((p) => PARTES_FAMILIAR.map((parte) => `${p}_${parte}`));

/** Los rangos de la guía de entrevista de la Fundación, en miles de RD$ al mes. */
export const INGRESOS_PADRES = ["menos_5", "5_10", "10_20", "20_30", "30_40", "mas_40"] as const;

/**
 * Nivel de quien pasa la entrevista, según lo extremas que sean sus condiciones de vida: el 1 es el más crítico. Lo elige
 * una persona: el portal no lo propone. Son las claves guardadas en la base; en pantalla se leen V1, V2 y V3 (`nombreNivel`).
 */
export const NIVELES_ENTREVISTA = ["B1", "B2", "B3"] as const;
export type NivelEntrevista = (typeof NIVELES_ENTREVISTA)[number];

/** La letra con que se nombran: el único sitio que cambia si la Fundación los llama de otra forma. */
const LETRA_NIVEL = "V";

/** Lo que espera `habitudes.recruitment.nivel.nombre`: cómo se llama y si es el más crítico. */
export function nombreNivel(n: NivelEntrevista): { nivel: string; critico: "si" | "no" } {
  return { nivel: `${LETRA_NIVEL}${n.slice(1)}`, critico: n === NIVELES_ENTREVISTA[0] ? "si" : "no" };
}

/**
 * Habitudes edita la ficha mientras recluta. Al entrar a la Academia de Liderazgo el expediente es de Administración y el
 * profesor, igual que su director, solo lo lee (decisión de la Fundación, 27 dic 2026).
 */
export const ESTADOS_EDITABLES: readonly string[] = ["entrevistado", "reclutado", "postulado"];

/** El nivel lo elige quien entrevista: se puede corregir desde que pasa la entrevista y mientras la ficha siga siendo suya. */
export const ESTADOS_CON_NIVEL: readonly string[] = ["reclutado", "postulado"];

export type ClavePaso = "personal" | "story" | "family" | "housing" | "health" | "review";

/** Los pasos copian las secciones del expediente, en su mismo orden. */
export const PASOS_RECLUTAMIENTO: readonly { clave: ClavePaso; icono: LucideIcon; campos: readonly string[] }[] = [
  {
    clave: "personal",
    icono: School,
    campos: [
      "liceo_id", "grado", "seccion", "nombre", "fecha_nacimiento", "genero", "telefono", "cedula", "email",
      "sexo_documento", "lugar_nacimiento", "nacionalidad", "religion", "programa",
    ],
  },
  { clave: "story", icono: BookOpen, campos: ["historia_de_vida", "breve_historia_habitudes", "motivo_beca", "metas_academicas"] },
  {
    clave: "family",
    icono: Users,
    campos: ["situacion_familiar", "con_quien_vive", "por_que_vive_con_esa_persona", "hermanos_cantidad", ...CAMPOS_FAMILIA],
  },
  {
    clave: "housing",
    icono: Home,
    campos: [
      "ingreso_padres", "situacion_economica", "casa_propia", "tipo_casa", "bano_dentro", "habitaciones", "camas", "quienes_duermen_cama",
      "municipio", "sector", "comunidad", "ciudad_residencia", "pais_residencia", "direccion",
    ],
  },
  {
    clave: "health",
    icono: HeartPulse,
    campos: ["contacto_emergencia_nombre", "contacto_emergencia_telefono", "enfermedades", "alergias", "notas_adicionales"],
  },
  { clave: "review", icono: ClipboardCheck, campos: [] },
];

export const TODOS_LOS_CAMPOS = PASOS_RECLUTAMIENTO.flatMap((p) => p.campos);

/** Sin nombre y liceo no hay a quién ni dónde: se exige siempre, también al editar una ficha vieja. */
const SIEMPRE = ["liceo_id", "nombre"] as const;

/**
 * Al reclutar a alguien NUEVO se exige además lo mínimo para entrevistarlo y localizarlo. No se
 * exige al editar: hay fichas anteriores al formulario guiado que se quedarían sin poder corregir
 * un dato hasta reconstruir toda su historia. Cada uno sale de una pregunta obligatoria de la guía (`probar-voz-frases.ts`
 * lo vigila): la historia de vida dejó de exigirse el 27 dic 2026 porque sus preguntas son opcionales; sigue contando en
 * `CLAVES_COMPLETITUD`.
 */
export const AL_RECLUTAR = [
  "fecha_nacimiento",
  "telefono",
  "con_quien_vive",
  "contacto_emergencia_nombre",
  "contacto_emergencia_telefono",
] as const;

export function camposObligatorios(esNuevo: boolean): readonly string[] {
  return esNuevo ? [...SIEMPRE, ...AL_RECLUTAR] : SIEMPRE;
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const vacio = (v: string | undefined) => !v || v.trim() === "";

/** Obligatorios que faltan (o con formato inválido), en el orden de los pasos. */
export function faltantes(ficha: FichaReclutado, esNuevo: boolean, campos?: readonly string[]): string[] {
  const exigidos = camposObligatorios(esNuevo).filter((c) => !campos || campos.includes(c));
  const malos = exigidos.filter((c) => vacio(ficha[c]));

  if (!vacio(ficha.fecha_nacimiento) && (!FECHA.test(ficha.fecha_nacimiento) || ficha.fecha_nacimiento > claveDia()) && (!campos || campos.includes("fecha_nacimiento"))) {
    malos.push("fecha_nacimiento");
  }

  return malos;
}

/** Índice del primer paso que contiene alguno de los campos dados (para saltar al error). */
export function pasoDeCampo(campo: string): number {
  const i = PASOS_RECLUTAMIENTO.findIndex((p) => p.campos.includes(campo));

  return i < 0 ? 0 : i;
}

/**
 * Los datos clave del expediente que el director mira antes de mandar a entrevista. Doce, no
 * todos: un «8/12» se entiende de un vistazo; un «31/58» no dice nada. La familia cuenta si hay
 * al menos padre, madre o tutor con nombre.
 */
export const CLAVES_COMPLETITUD = [
  "fecha_nacimiento",
  "telefono",
  "genero",
  "historia_de_vida",
  "motivo_beca",
  "metas_academicas",
  "situacion_familiar",
  "con_quien_vive",
  "familia",
  "situacion_economica",
  "direccion",
  "contacto_emergencia_nombre",
] as const;

export type ClaveCompletitud = (typeof CLAVES_COMPLETITUD)[number];

const PADRES = ["padre_nombre", "madre_nombre", "tutor_nombre"] as const;

export function campoClaveLleno(ficha: FichaReclutado, clave: ClaveCompletitud): boolean {
  if (clave === "familia") return PADRES.some((c) => !vacio(ficha[c]));

  return !vacio(ficha[clave]);
}

export function completitud(ficha: FichaReclutado): { llenos: number; total: number; faltan: ClaveCompletitud[] } {
  const faltan = CLAVES_COMPLETITUD.filter((c) => !campoClaveLleno(ficha, c));

  return { llenos: CLAVES_COMPLETITUD.length - faltan.length, total: CLAVES_COMPLETITUD.length, faltan };
}

/** ¿El campo `campo` de la ficha cuenta como dato clave? (para resaltarlo si falta). */
export function esCampoClave(campo: string): boolean {
  return (CLAVES_COMPLETITUD as readonly string[]).includes(campo) || (PADRES as readonly string[]).includes(campo);
}

/**
 * Borrador local por persona y por ficha: si se cae la señal en la casa del estudiante, lo
 * escrito no se pierde. Por persona porque el celular del liceo a veces se presta.
 */
export function claveBorrador(usuarioId: string, fichaId: string | null, precalificacionId: string | null): string {
  // Con la precalificación en la clave: el borrador de un estudiante no aparece en la entrevista de otro.
  return `ge:reclutamiento:${usuarioId}:${fichaId ?? `nuevo:${precalificacionId ?? ""}`}`;
}

/** La ficha a partir de un FormData (en el servidor): solo las claves conocidas y de texto. */
export function fichaDeFormData(datos: FormData): FichaReclutado {
  const ficha: FichaReclutado = {};

  for (const campo of TODOS_LOS_CAMPOS) {
    const v = datos.get(campo);

    if (typeof v === "string") ficha[campo] = v;
  }

  return ficha;
}

/** Clave de `habitudes.recruitment.fields` de cada campo (la familia se rotula aparte). */
export const ETIQUETA_CAMPO: Record<string, string> = {
  liceo_id: "school",
  grado: "grade",
  seccion: "section",
  nombre: "name",
  fecha_nacimiento: "birthDate",
  genero: "gender",
  telefono: "phone",
  cedula: "cedula",
  email: "email",
  sexo_documento: "docSex",
  lugar_nacimiento: "birthPlace",
  nacionalidad: "nationality",
  religion: "religion",
  programa: "programInterest",
  historia_de_vida: "lifeStory",
  breve_historia_habitudes: "habitudesNotes",
  motivo_beca: "scholarshipReason",
  metas_academicas: "academicGoals",
  situacion_familiar: "familySituation",
  con_quien_vive: "livesWith",
  por_que_vive_con_esa_persona: "whyLivesWith",
  hermanos_cantidad: "siblings",
  situacion_economica: "economicSituation",
  ingreso_padres: "parentsIncome",
  casa_propia: "ownHouse",
  tipo_casa: "houseType",
  bano_dentro: "bathroom",
  habitaciones: "rooms",
  camas: "beds",
  quienes_duermen_cama: "bedSharing",
  municipio: "municipality",
  sector: "sector",
  comunidad: "community",
  ciudad_residencia: "city",
  pais_residencia: "country",
  direccion: "address",
  contacto_emergencia_nombre: "emergencyContact",
  contacto_emergencia_telefono: "emergencyPhone",
  enfermedades: "conditions",
  alergias: "allergies",
  notas_adicionales: "additionalNotes",
};

export type TipoCampo = "texto" | "area" | "fecha" | "numero" | "tel" | "email" | "opciones";

/** Cómo se escribe cada campo; lo que no está aquí es texto corto. */
export const TIPO_CAMPO: Record<string, TipoCampo> = {
  liceo_id: "opciones",
  genero: "opciones",
  ingreso_padres: "opciones",
  casa_propia: "opciones",
  bano_dentro: "opciones",
  municipio: "opciones",
  fecha_nacimiento: "fecha",
  telefono: "tel",
  contacto_emergencia_telefono: "tel",
  email: "email",
  hermanos_cantidad: "numero",
  habitaciones: "numero",
  camas: "numero",
  historia_de_vida: "area",
  breve_historia_habitudes: "area",
  motivo_beca: "area",
  metas_academicas: "area",
  situacion_familiar: "area",
  situacion_economica: "area",
  enfermedades: "area",
  alergias: "area",
  notas_adicionales: "area",
};

/** Largo máximo de cada campo: el mismo recorte que hace el servidor. */
export const LARGO_CAMPO: Record<string, number> = {
  nombre: 160, cedula: 40, email: 160, telefono: 40, lugar_nacimiento: 120, nacionalidad: 80, sexo_documento: 30,
  religion: 80, programa: 160, grado: 40, seccion: 20, historia_de_vida: 4000, breve_historia_habitudes: 2000,
  motivo_beca: 1000, metas_academicas: 1000, situacion_familiar: 2000, con_quien_vive: 200,
  por_que_vive_con_esa_persona: 500, situacion_economica: 2000, tipo_casa: 100, quienes_duermen_cama: 300,
  direccion: 300, sector: 120, comunidad: 120, ciudad_residencia: 120, pais_residencia: 80,
  contacto_emergencia_nombre: 160, contacto_emergencia_telefono: 40, enfermedades: 1000, alergias: 1000,
  notas_adicionales: 2000,
};

/**
 * Lo que Elly sacó de una entrevista, llevado a la ficha del reclutado SIN pisar nada (dic 2026): solo rellena lo
 * vacío, igual que con el expediente en papel. Las claves son las mismas del expediente; los familiares pasan de
 * `familiares.madre.nombre` a `madre_nombre`. Devuelve la ficha y los campos que llenó, para enseñarlos.
 */
export function fichaDesdeEntrevista(
  ficha: FichaReclutado,
  leido: {
    valores: Record<string, string | number | null>;
    fecha_nacimiento: string | null;
    familiares: Partial<Record<string, Partial<Record<string, string | number | null>>>>;
  },
): { ficha: FichaReclutado; llenados: string[] } {
  const nueva: FichaReclutado = { ...ficha };
  const llenados: string[] = [];
  const poner = (campo: string, valor: unknown) => {
    if (!TODOS_LOS_CAMPOS.includes(campo) || valor === null || valor === undefined || String(valor).trim() === "") return;
    if ((nueva[campo] ?? "").trim() !== "") return;
    nueva[campo] = String(valor).trim();
    llenados.push(campo);
  };

  for (const [campo, valor] of Object.entries(leido.valores)) poner(campo, valor);
  poner("fecha_nacimiento", leido.fecha_nacimiento);
  for (const [quien, datos] of Object.entries(leido.familiares)) {
    for (const [parte, valor] of Object.entries(datos ?? {})) poner(`${quien}_${parte}`, valor);
  }

  return { ficha: nueva, llenados };
}

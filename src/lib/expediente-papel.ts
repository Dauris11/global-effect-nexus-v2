import { BANO, CASA_PROPIA, FAMILIA_FIJA, GENEROS } from "@/lib/expedientes";

/**
 * Expedientes en papel: qué campos se leen de una ficha escaneada y cómo se juntan con lo
 * que ya hay. Vive en `lib/` porque lo usan el lector (servidor) y los formularios (cliente).
 *
 * Solo campos que una ficha de la Fundación trae escritos. Universidad, carrera, pénsum,
 * estado y grupo no: salen del catálogo y de decisiones del portal, no de un papel.
 */
export const CAMPOS_TEXTO_PAPEL = [
  "nombre",
  "cedula",
  "email",
  "telefono",
  "lugar_nacimiento",
  "nacionalidad",
  "religion",
  "centro_educativo",
  "director_centro",
  "donde_estudia",
  "con_quien_vive",
  "por_que_vive_con_esa_persona",
  "tipo_casa",
  "quienes_duermen_cama",
  "direccion",
  "comunidad",
  "ciudad_residencia",
  "enfermedades",
  "alergias",
  "contacto_emergencia_nombre",
  "contacto_emergencia_telefono",
  "historia_de_vida",
  "situacion_familiar",
  "situacion_economica",
  "motivo_beca",
  "metas_academicas",
  "notas_adicionales",
] as const;

export const CAMPOS_NUMERO_PAPEL = ["hermanos_cantidad", "habitaciones", "camas"] as const;

/** Campos con valores cerrados: lo que no coincide se descarta en vez de guardarse raro. */
export const CAMPOS_OPCION_PAPEL = {
  genero: GENEROS,
  casa_propia: CASA_PROPIA,
  bano_dentro: BANO,
} as const;

export type FamiliarLeido = { nombre: string | null; edad: number | null; telefono: string | null; profesion: string | null };

export type ExpedienteLeido = {
  valores: Record<string, string | number | null>;
  fecha_nacimiento: string | null;
  familiares: Partial<Record<(typeof FAMILIA_FIJA)[number], FamiliarLeido>>;
  /** 0–100, la certeza que declara el modelo. Se enseña: es una sugerencia, no un hecho. */
  confianza: number;
  /** Cuántos campos trajo la lectura, para decir «se leyeron N datos». */
  leidos: number;
  /** Campos (`cedula`, `madre_telefono`…) que hay que mirar contra el papel. La entrevista no los marca. */
  dudosos?: string[];
};

type Valores = Record<string, unknown> & { familiares?: Partial<Record<string, Partial<FamiliarLeido>>> };

const vacio = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

/**
 * Junta lo leído con lo que ya tiene el expediente **sin pisar nada**: solo rellena lo vacío.
 * Un expediente que alguien ya escribió vale más que la lectura de un papel; si el papel dice
 * otra cosa, la persona lo cambia a mano. Devuelve los valores y la lista de campos rellenados.
 */
export function completarVacios<T extends Valores>(actual: T, leido: ExpedienteLeido): { valores: T; rellenados: string[] } {
  const valores: Valores = { ...actual, familiares: { ...(actual.familiares ?? {}) } };
  const rellenados: string[] = [];

  for (const [campo, valor] of Object.entries({ ...leido.valores, fecha_nacimiento: leido.fecha_nacimiento })) {
    if (vacio(valor) || !vacio(valores[campo])) continue;

    valores[campo] = valor;
    rellenados.push(campo);
  }

  for (const [parentesco, familiar] of Object.entries(leido.familiares)) {
    if (!familiar) continue;

    const previo = { ...(valores.familiares?.[parentesco] ?? {}) };

    for (const [campo, valor] of Object.entries(familiar)) {
      const clave = campo as keyof FamiliarLeido;

      if (vacio(valor) || !vacio(previo[clave])) continue;

      (previo as Record<string, unknown>)[clave] = valor;
      rellenados.push(`${parentesco}_${campo}`);
    }

    valores.familiares![parentesco] = previo;
  }

  return { valores: valores as T, rellenados };
}

/** De una página a otra (alta → ficha) sin leer el papel dos veces. */
export const clavePapelPendiente = (estudianteId: string) => `expediente-papel:${estudianteId}`;

// ── Migración de expedientes en papel (0244) ─────────────────────────────────

/** Los campos del formulario del expediente, planos y con el mismo nombre que en el `FormData`. */
export type Plano = Record<string, string>;

const DATOS_FAMILIAR = ["nombre", "edad", "telefono", "profesion"] as const;

export const CAMPOS_LEIBLES: readonly string[] = [
  ...CAMPOS_TEXTO_PAPEL,
  ...CAMPOS_NUMERO_PAPEL,
  ...Object.keys(CAMPOS_OPCION_PAPEL),
  "fecha_nacimiento",
  ...FAMILIA_FIJA.flatMap((p) => DATOS_FAMILIAR.map((d) => `${p}_${d}`)),
];

/** Lo que un borrador guarda: lo leíble y lo que solo pone una persona. Lo demás del envío se ignora. */
const CAMPOS_BORRADOR = new Set([
  ...CAMPOS_LEIBLES,
  ...["sexo_documento", "estado", "universidad_id", "carrera_id", "pensum_id", "matricula", "fecha_ingreso", "grupo"],
  ...["facilitador_habitudes", "breve_historia_habitudes", "asistio_reunion_mensual", "amonestaciones", "solicitudes_pendientes"],
  ...["latitud", "longitud", "municipio", "distrito_municipal", "sector", "calle", "numero_casa", "referencia_ubicacion"],
]);

/** Textos largos: siguen de una página a otra, y un dictado no los reemplaza por su resumen. */
export const esTextoLargo = (campo: string) => /historia|situacion|motivo|metas|notas/.test(campo);

/** Lo que casi toda ficha trae: si falta, se señala para buscarlo en el papel o dictarlo. */
export const CAMPOS_ESPERADOS = ["nombre", "cedula", "telefono", "fecha_nacimiento", "direccion", "contacto_emergencia_nombre", "contacto_emergencia_telefono"] as const;

export const faltantesDe = (plano: Plano): string[] => CAMPOS_ESPERADOS.filter((c) => !plano[c]);

export function planoDeLeido(leido: ExpedienteLeido): Plano {
  const plano: Plano = {};
  const poner = (campo: string, valor: unknown) => {
    if (!vacio(valor)) plano[campo] = String(valor);
  };

  // El ingreso de los padres solo existe en la entrevista de reclutamiento: el formulario del papel no lo tiene.
  for (const [campo, valor] of Object.entries(leido.valores)) if (campo !== "ingreso_padres") poner(campo, valor);
  poner("fecha_nacimiento", leido.fecha_nacimiento);
  for (const [p, f] of Object.entries(leido.familiares)) for (const [dato, valor] of Object.entries(f ?? {})) poner(`${p}_${dato}`, valor);

  return plano;
}

export function planoDeFormulario(datos: FormData): Plano {
  const plano: Plano = {};

  for (const [campo, valor] of datos.entries()) {
    if (typeof valor === "string" && CAMPOS_BORRADOR.has(campo) && valor.trim()) plano[campo] = valor.trim().slice(0, 8000);
  }

  return plano;
}

export function formularioDePlano(plano: Plano): FormData {
  const datos = new FormData();

  for (const [campo, valor] of Object.entries(plano)) datos.set(campo, valor);

  return datos;
}

const NUMERICOS = new Set<string>([...CAMPOS_NUMERO_PAPEL, "grupo", "latitud", "longitud"]);

/** El plano con la forma que precarga el formulario (familiares anidados y números como números). */
export function valoresDePlano(plano: Plano): Record<string, unknown> & { familiares: Record<string, Record<string, unknown>> } {
  const familiares: Record<string, Record<string, unknown>> = {};
  const valores: Record<string, unknown> = {};

  for (const [campo, valor] of Object.entries(plano)) {
    const parentesco = FAMILIA_FIJA.find((p) => DATOS_FAMILIAR.some((d) => campo === `${p}_${d}`));

    if (parentesco) {
      const dato = campo.slice(parentesco.length + 1);

      (familiares[parentesco] ??= {})[dato] = dato === "edad" ? Number(valor) : valor;
    } else valores[campo] = NUMERICOS.has(campo) ? Number(valor) : valor;
  }

  return { ...valores, familiares };
}

/** Lo contrario de `planoDeLeido`, para completar con un borrador la ficha de quien ya está en el portal. */
export function leidoDePlano(plano: Plano, confianza: number, dudosos: readonly string[] = []): ExpedienteLeido {
  const { familiares, ...resto } = valoresDePlano(plano);
  const legibles = Object.fromEntries(Object.entries(resto).filter(([c]) => CAMPOS_LEIBLES.includes(c) && c !== "fecha_nacimiento"));

  return {
    valores: legibles as ExpedienteLeido["valores"],
    fecha_nacimiento: plano.fecha_nacimiento ?? null,
    familiares: Object.fromEntries(
      Object.entries(familiares).map(([p, f]) => [p, { nombre: null, edad: null, telefono: null, profesion: null, ...f }]),
    ) as ExpedienteLeido["familiares"],
    confianza,
    leidos: Object.keys(plano).length,
    dudosos: [...dudosos],
  };
}

/**
 * Lo dictado sobre lo que hay en pantalla: llena lo vacío y corrige lo dudoso o corto (quien dicta tiene el papel
 * delante). Un texto largo ya escrito y sin duda no se toca. Devuelve también qué campos cambió, para marcarlos.
 */
export function aplicarDictado(actual: Plano, dictado: Plano, dudosos: readonly string[]): { plano: Plano; cambiados: string[] } {
  const cambiados = Object.keys(dictado).filter((c) => dictado[c] !== actual[c] && (!actual[c] || dudosos.includes(c) || !esTextoLargo(c)));

  return { plano: { ...actual, ...Object.fromEntries(cambiados.map((c) => [c, dictado[c]])) }, cambiados };
}

export const soloDigitos = (valor: string | null | undefined): string => (valor ?? "").replace(/\D/g, "");

/** 11 dígitos en el formato con guiones, que es como se escribe en el portal; un pasaporte se deja como está. */
export function cedulaConGuiones(cedula: string): string {
  const d = soloDigitos(cedula);

  return d.length === 11 && /^[\d\s-]+$/.test(cedula) ? `${d.slice(0, 3)}-${d.slice(3, 10)}-${d.slice(10)}` : cedula;
}

/** Dudas que no dependen de lo que diga el modelo: un dato con una forma que no puede ser, o un familiar sin nombre. */
export function dudasDeForma(plano: Plano): string[] {
  const dudas: string[] = [];

  if (plano.cedula && soloDigitos(plano.cedula).length !== 11) dudas.push("cedula");
  for (const campo of Object.keys(plano)) {
    // Diez dígitos, u once con el 1 delante.
    if (/telefono$/.test(campo) && !/^1?\d{10}$/.test(soloDigitos(plano[campo]))) dudas.push(campo);
  }
  for (const p of FAMILIA_FIJA) {
    // Un familiar sin nombre no se guarda (nadie sabría quién es): hay que buscarlo en el papel.
    if (!plano[`${p}_nombre`] && DATOS_FAMILIAR.some((d) => plano[`${p}_${d}`])) dudas.push(`${p}_nombre`);
  }

  return dudas;
}

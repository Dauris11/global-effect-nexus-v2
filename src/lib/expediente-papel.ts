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

/*
 * Subida directa a Storage (20 dic 2026), lo que comparten navegador y servidor.
 *
 * El archivo ya no viaja dentro de la server action: el servidor firma una ruta de un solo uso en el bucket
 * privado `subidas` (`prepararSubida`), el navegador sube ahí con XHR (así hay barra de progreso REAL y no hay
 * tope de ~4,5 MB de Vercel) y el formulario manda solo una referencia. La acción que consume el archivo lo
 * descarga y lo valida igual que antes (`leerArchivos`, `src/server/subidas/leer.ts`).
 *
 * Tres tipos en vez de uno por pantalla: el tope de aquí solo frena el abuso del bucket temporal; lo que de
 * verdad se admite lo decide la acción de cada pantalla, que sigue siendo la única puerta que cuenta.
 */

export const TIPOS_SUBIDA = {
  imagen: { maxMb: 10, extensiones: ["jpg", "jpeg", "png", "webp"] },
  documento: {
    maxMb: 25,
    extensiones: ["pdf", "jpg", "jpeg", "png", "webp", "docx", "pptx", "xlsx", "zip"],
  },
  /** Portada pública: cada visita descarga el video, así que el tope es bajo. Exige `landing.administrar`. */
  portada: { maxMb: 20, extensiones: ["jpg", "jpeg", "png", "webp", "mp4", "webm"] },
  datos: { maxMb: 10, extensiones: ["csv", "tsv", "txt", "json", "xlsx"] },
} as const;

export type TipoSubida = keyof typeof TIPOS_SUBIDA;

export function esTipoSubida(valor: unknown): valor is TipoSubida {
  return typeof valor === "string" && Object.hasOwn(TIPOS_SUBIDA, valor);
}

/** Lo que el formulario manda en lugar del archivo. `ruta` la eligió el servidor, nunca el navegador. */
export type ReferenciaSubida = { ruta: string; nombre: string; tipo: string; tamano: number };

/** Prefijo del valor en el FormData: distingue una referencia de un texto cualquiera con el mismo nombre. */
const PREFIJO = "subida:";

export function codificarReferencia(ref: ReferenciaSubida): string {
  return PREFIJO + JSON.stringify(ref);
}

export function decodificarReferencia(valor: string): ReferenciaSubida | null {
  if (!valor.startsWith(PREFIJO)) return null;
  try {
    const r = JSON.parse(valor.slice(PREFIJO.length)) as Partial<ReferenciaSubida>;
    if (typeof r.ruta !== "string" || typeof r.nombre !== "string") return null;
    return {
      ruta: r.ruta,
      nombre: r.nombre.slice(0, 200),
      tipo: typeof r.tipo === "string" ? r.tipo : "",
      tamano: typeof r.tamano === "number" ? r.tamano : 0,
    };
  } catch {
    return null;
  }
}

export function extensionDe(nombre: string): string {
  const partes = nombre.toLowerCase().split(".");
  return partes.length > 1 ? (partes.pop() ?? "") : "";
}

export type MotivoRechazo = "formato" | "grande" | "demasiados";

/**
 * Revisión rápida en el navegador, para avisar antes de gastar la subida. No es control: el servidor
 * vuelve a mirar todo. `extensiones` y `maxMb` de la pantalla solo pueden estrechar las del tipo.
 */
export function revisarAntesDeSubir(
  archivo: { name: string; size: number },
  tipo: TipoSubida,
  limites?: { extensiones?: readonly string[]; maxMb?: number },
): MotivoRechazo | null {
  const base = TIPOS_SUBIDA[tipo];
  const ext = extensionDe(archivo.name);
  const permitidas = (base.extensiones as readonly string[]).filter(
    (e) => !limites?.extensiones || limites.extensiones.map((x) => x.toLowerCase().replace(/^\./, "")).includes(e),
  );
  if (!permitidas.includes(ext)) return "formato";
  const maxMb = Math.min(base.maxMb, limites?.maxMb ?? base.maxMb);
  if (archivo.size > maxMb * 1024 * 1024) return "grande";
  return null;
}

/** `usuario/uuid.ext`: la única forma de ruta que el servidor firma y acepta de vuelta. */
export const FORMA_RUTA = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{1,5}$/;

/** Una tanda de papeles, repartida: cada PDF es una persona y las fotos elegidas juntas son las páginas de una sola. */
export function repartirPorPersona(archivos: readonly ReferenciaSubida[]): ReferenciaSubida[][] {
  const esPdf = (a: ReferenciaSubida) => extensionDe(a.nombre) === "pdf";
  const fotos = archivos.filter((a) => !esPdf(a));

  return [...archivos.filter(esPdf).map((a) => [a]), ...(fotos.length > 0 ? [fotos] : [])];
}

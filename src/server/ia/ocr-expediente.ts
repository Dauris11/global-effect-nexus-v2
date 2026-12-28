import { MAXIMO_DOCUMENTO_OCR, TIPOS_DOCUMENTO_OCR } from "@/lib/ia";
import { leerDocumentoConTope } from "@/server/ia/tope-lecturas";
import {
  CAMPOS_LEIBLES,
  CAMPOS_NUMERO_PAPEL,
  CAMPOS_OPCION_PAPEL,
  CAMPOS_TEXTO_PAPEL,
  esTextoLargo,
  type ExpedienteLeido,
  type FamiliarLeido,
} from "@/lib/expediente-papel";
import { FAMILIA_FIJA } from "@/lib/expedientes";
import { registrarUsoSuelto } from "@/server/ia/agente";
import { anotarExtraccion, entero, esFechaIso, texto } from "@/server/ia/ocr";

/**
 * OCR del expediente completo en papel (la ficha de la Fundación, a mano o impresa).
 *
 * Mismas reglas que `ocr.ts`: el modelo transcribe y la persona confirma; cada campo se
 * valida por separado y lo que no tiene forma se descarta; queda rastro en `extraccion_ocr`.
 * Una ficha son varias páginas: llegan como un PDF o como varias fotos, y de cada foto se
 * hace una lectura. Gana el primer valor que aparezca, en el orden en que se subieron.
 */

const INSTRUCCIONES = [
  "Eres un transcriptor de expedientes de estudiantes de una fundación de becas de la República Dominicana.",
  "Lees una ficha (puede estar escrita a mano) y transcribes lo que VES. Nunca inventes ni deduzcas un dato que no esté escrito.",
  "Responde SOLO con un objeto JSON, sin texto alrededor y sin bloque de código. Todo campo que no aparezca va en null.",
  "Campos de texto (tal como están escritos): " + CAMPOS_TEXTO_PAPEL.join(", ") + ".",
  "  cedula: cédula o pasaporte del ESTUDIANTE (no de un familiar). telefono: el del estudiante.",
  "  direccion: calle y número; comunidad: sector o paraje; ciudad_residencia: ciudad o municipio.",
  "  historia_de_vida, situacion_familiar, situacion_economica, motivo_beca y metas_academicas: el texto completo de esa sección.",
  "Campos numéricos (entero o null): " + CAMPOS_NUMERO_PAPEL.join(", ") + ".",
  'genero: "masculino", "femenino" u "otro". casa_propia: "si", "no", "alquilada" o "prestada". bano_dentro: "dentro" o "fuera".',
  "fecha_nacimiento: YYYY-MM-DD.",
  'familiares: objeto con las claves que aparezcan de ' + FAMILIA_FIJA.map((p) => `"${p}"`).join(", ") +
    ', cada una { "nombre", "edad" (entero), "telefono", "profesion" }.',
  "confianza: entero de 0 a 100, tu certeza sobre la lectura en conjunto (baja si la letra es difícil).",
  'dudosos: lista con los nombres de los campos que leíste sin seguridad (letra difícil, tachones, borroso). Los de un familiar van como "madre_telefono". Lista vacía si todo se lee bien.',
  "Si no es una ficha o un documento de un estudiante, devuelve todo en null y confianza 0.",
].join("\n");

const PETICION = "Transcribe esta ficha al JSON indicado.";

/** Hasta cinco archivos (p. ej. cinco fotos de las páginas) y 12 MB en total: el límite de las acciones. */
export const MAXIMO_ARCHIVOS_PAPEL = 5;
const MAXIMO_TOTAL = 12 * 1024 * 1024;

export type ResultadoPapel =
  | { estado: "ok"; leido: ExpedienteLeido }
  | { estado: "tipo_no_admitido" | "demasiado_grande" | "sin_clave" | "ilegible" | "error" };

export async function leerExpedienteEnPapel(
  archivos: File[],
  usuarioId: string,
  estudianteId: string | null,
): Promise<ResultadoPapel> {
  if (archivos.some((a) => !(TIPOS_DOCUMENTO_OCR as readonly string[]).includes(a.type))) return { estado: "tipo_no_admitido" };
  if (
    archivos.length > MAXIMO_ARCHIVOS_PAPEL ||
    archivos.some((a) => a.size > MAXIMO_DOCUMENTO_OCR) ||
    archivos.reduce((n, a) => n + a.size, 0) > MAXIMO_TOTAL
  ) {
    return { estado: "demasiado_grande" };
  }

  const lecturas = await Promise.all(
    archivos.map(async (a) =>
      leerDocumentoConTope({ mime: a.type, base64: Buffer.from(await a.arrayBuffer()).toString("base64") }, INSTRUCCIONES, PETICION, {
        // Una ficha entera con sus textos largos: 600 tokens la cortarían a la mitad.
        maxTokens: 3000,
        usuarioId,
      }),
    ),
  );

  for (const l of lecturas) await registrarUsoSuelto(usuarioId, "uso" in l ? l.uso : undefined);

  const buenas = lecturas.flatMap((l) => (l.estado === "ok" ? [l] : []));

  if (buenas.length === 0) {
    if (lecturas.some((l) => l.estado === "sin_clave")) return { estado: "sin_clave" };
    if (lecturas.every((l) => l.estado === "ilegible")) return { estado: "ilegible" };

    await anotarExtraccion({ usuarioId, estudianteId, estado: "error", modelo: null, datos: null, confianza: null, mensaje: "papel" });

    return { estado: "error" };
  }

  const leido = juntar(buenas.map((l) => validarLecturaExpediente(l.datos)));

  await anotarExtraccion({
    usuarioId,
    estudianteId,
    estado: "completado",
    modelo: buenas[0].modelo,
    datos: leido,
    confianza: leido.confianza,
    mensaje: null,
  });

  return leido.leidos === 0 ? { estado: "ilegible" } : { estado: "ok", leido };
}

/** Páginas de un PDF por lectura: más, y la respuesta de una ficha con historias largas se corta. */
const PAGINAS_POR_LECTURA = 4;
/** Lecturas a la vez de UN expediente, y tope de lecturas: una carpeta de 80 páginas subida por error no se paga entera. */
const LECTURAS_A_LA_VEZ = 4;
const MAXIMO_LECTURAS = 20;

export type LecturaCarpeta =
  /** `sinLeer`: páginas o tramos que no se pudieron leer; se dice, para que nadie crea que se leyó todo. */
  | { estado: "ok"; leido: ExpedienteLeido; sinLeer: number }
  | { estado: "sin_clave" | "ilegible" | "error" };

/**
 * Un expediente entero para la migración (0244): sin el tope de cinco archivos, con los PDF largos partidos en tramos.
 * El rastro en `extraccion_ocr` va SIN los datos: el borrador ya los guarda, y al cerrarlo se borran.
 */
export async function leerCarpetaEnPapel(archivos: File[], usuarioId: string, leer: typeof leerDocumentoConTope = leerDocumentoConTope): Promise<LecturaCarpeta> {
  const partes = (await Promise.all(archivos.map(partesDeArchivo))).flat();
  const legibles = partes.filter((p) => p.bytes.byteLength <= MAXIMO_DOCUMENTO_OCR).slice(0, MAXIMO_LECTURAS);
  const buenas: { datos: Record<string, unknown>; modelo: string }[] = [];
  let ilegibles = 0;

  for (let i = 0; i < legibles.length; i += LECTURAS_A_LA_VEZ) {
    const lote = await Promise.all(
      legibles.slice(i, i + LECTURAS_A_LA_VEZ).map((p) =>
        leer({ mime: p.mime, base64: Buffer.from(p.bytes).toString("base64") }, INSTRUCCIONES, PETICION, { maxTokens: 4000, usuarioId }),
      ),
    );

    for (const l of lote) {
      await registrarUsoSuelto(usuarioId, "uso" in l ? l.uso : undefined);
      // Sin clave no hay nada más que intentar.
      if (l.estado === "sin_clave") return { estado: "sin_clave" };
      if (l.estado === "ok") buenas.push(l);
      else if (l.estado === "ilegible") ilegibles++;
    }
  }

  const leido = buenas.length > 0 ? juntar(buenas.map((l) => validarLecturaExpediente(l.datos))) : null;

  await anotarExtraccion({
    usuarioId,
    estudianteId: null,
    estado: leido ? "completado" : "error",
    modelo: buenas[0]?.modelo ?? null,
    datos: null,
    confianza: leido?.confianza ?? null,
    mensaje: leido ? null : "papel",
  });
  if (!leido) return { estado: ilegibles === legibles.length ? "ilegible" : "error" };

  return leido.leidos === 0 ? { estado: "ilegible" } : { estado: "ok", leido, sinLeer: partes.length - buenas.length };
}

async function partesDeArchivo(archivo: File): Promise<{ mime: string; bytes: Uint8Array }[]> {
  const bytes = new Uint8Array(await archivo.arrayBuffer());

  if (archivo.type !== "application/pdf") return [{ mime: archivo.type, bytes }];

  try {
    const { PDFDocument } = await import("pdf-lib");
    const original = await PDFDocument.load(bytes);
    const total = original.getPageCount();

    if (total <= PAGINAS_POR_LECTURA && bytes.byteLength <= MAXIMO_DOCUMENTO_OCR) return [{ mime: archivo.type, bytes }];
    // Un escaneo pesado se parte página a página: cuatro juntas pasarían del tope del modelo.
    const porTramo = (bytes.byteLength / total) * PAGINAS_POR_LECTURA > MAXIMO_DOCUMENTO_OCR ? 1 : PAGINAS_POR_LECTURA;
    const partes: { mime: string; bytes: Uint8Array }[] = [];

    for (let i = 0; i < total; i += porTramo) {
      const tramo = await PDFDocument.create();
      const indices = Array.from({ length: Math.min(porTramo, total - i) }, (_, n) => i + n);

      for (const pagina of await tramo.copyPages(original, indices)) tramo.addPage(pagina);
      partes.push({ mime: archivo.type, bytes: await tramo.save() });
    }

    return partes;
  } catch {
    // PDF protegido o dañado para pdf-lib: se manda entero; si el modelo tampoco puede, sale «ilegible».
    return [{ mime: archivo.type, bytes }];
  }
}

/** Valida campo por campo lo que devolvió el modelo; lo usa también la entrevista de ingreso (`entrevista.ts`). */
export function validarLecturaExpediente(bruto: Record<string, unknown>): ExpedienteLeido {
  const valores: ExpedienteLeido["valores"] = {};
  const dudosos = new Set<string>(Array.isArray(bruto.dudosos) ? bruto.dudosos.filter((d) => CAMPOS_LEIBLES.includes(d)) : []);

  for (const campo of CAMPOS_TEXTO_PAPEL) {
    // Historias y situaciones pueden ser largas; el resto, una línea.
    valores[campo] = texto(bruto[campo], esTextoLargo(campo) ? 4000 : 200);
  }

  const cedula = valores.cedula;

  // Misma tolerancia que la lectura de la cédula: 7–20 dígitos y guiones (hay pasaportes y actas).
  if (typeof cedula === "string" && !/^[\d-]{7,20}$/.test(cedula.replace(/\s/g, ""))) valores.cedula = null;
  if (typeof valores.email === "string" && !/^\S+@\S+\.\S+$/.test(valores.email)) valores.email = null;

  for (const campo of CAMPOS_NUMERO_PAPEL) valores[campo] = cantidad(bruto[campo], 50);

  for (const [campo, opciones] of Object.entries(CAMPOS_OPCION_PAPEL)) {
    const v = texto(bruto[campo], 20)?.toLowerCase() ?? null;

    valores[campo] = v && (opciones as readonly string[]).includes(v) ? v : null;
  }

  const fecha = texto(bruto.fecha_nacimiento, 10);
  const familiares: ExpedienteLeido["familiares"] = {};
  const crudos = typeof bruto.familiares === "object" && bruto.familiares !== null ? (bruto.familiares as Record<string, unknown>) : {};

  for (const parentesco of FAMILIA_FIJA) {
    const f = crudos[parentesco];

    if (typeof f !== "object" || f === null) continue;

    const r = f as Record<string, unknown>;
    const familiar: FamiliarLeido = {
      nombre: texto(r.nombre, 160),
      edad: cantidad(r.edad, 120),
      telefono: texto(r.telefono, 30),
      profesion: texto(r.profesion, 120),
    };

    if (Object.values(familiar).some((v) => v !== null)) familiares[parentesco] = familiar;
  }

  // En el papel había algo y no pasó la validación: queda vacío, pero señalado, para que alguien lo mire.
  for (const campo of Object.keys(valores)) if (valores[campo] === null && texto(String(bruto[campo] ?? ""), 200)) dudosos.add(campo);

  const fechaBuena = fecha && esFechaIso(fecha) ? fecha : null;

  if (fecha && !fechaBuena) dudosos.add("fecha_nacimiento");

  return completarConteo({ valores, fecha_nacimiento: fechaBuena, familiares, confianza: entero(bruto.confianza), leidos: 0, dudosos: [...dudosos] });
}

/** Entero de 0 a `maximo`, o null: una «edad» de 300 es una mala lectura, no un dato. */
function cantidad(valor: unknown, maximo: number): number | null {
  const n = typeof valor === "number" ? valor : typeof valor === "string" ? Number(valor.trim()) : NaN;

  return Number.isInteger(n) && n >= 0 && n <= maximo ? n : null;
}

/**
 * Varias lecturas (una por página) en una: gana el primer valor encontrado y, si otra página dice otra cosa, el campo queda
 * dudoso. Un texto largo que sigue en la página siguiente se une. La confianza, la menor.
 */
function juntar(lecturas: ExpedienteLeido[]): ExpedienteLeido {
  const [primera, ...resto] = lecturas;
  const r: ExpedienteLeido = structuredClone(primera);
  const dudosos = new Set(lecturas.flatMap((l) => l.dudosos ?? []));

  for (const l of resto) {
    for (const [k, v] of Object.entries(l.valores)) {
      const previo = r.valores[k];

      if (previo == null) r.valores[k] = v;
      else if (v != null && !mismoDato(previo, v)) {
        if (typeof previo === "string" && typeof v === "string" && esTextoLargo(k)) r.valores[k] = `${previo}\n${v}`.slice(0, 8000);
        else dudosos.add(k);
      }
    }
    if (r.fecha_nacimiento && l.fecha_nacimiento && r.fecha_nacimiento !== l.fecha_nacimiento) dudosos.add("fecha_nacimiento");
    r.fecha_nacimiento ??= l.fecha_nacimiento;

    for (const [p, f] of Object.entries(l.familiares) as [keyof ExpedienteLeido["familiares"], FamiliarLeido][]) {
      const previo = r.familiares[p];

      for (const [dato, valor] of Object.entries(f)) {
        const antes = previo?.[dato as keyof FamiliarLeido];

        if (antes != null && valor != null && !mismoDato(antes, valor)) dudosos.add(`${p}_${dato}`);
      }
      r.familiares[p] = previo
        ? { nombre: previo.nombre ?? f.nombre, edad: previo.edad ?? f.edad, telefono: previo.telefono ?? f.telefono, profesion: previo.profesion ?? f.profesion }
        : f;
    }
    r.confianza = Math.min(r.confianza, l.confianza);
  }

  return completarConteo({ ...r, dudosos: [...dudosos] });
}

/** «809-555-0000» y «809 555 0000», o «Pérez» y «PEREZ», son el mismo dato en dos páginas. */
function mismoDato(a: string | number, b: string | number): boolean {
  const llano = (v: string | number) => String(v).normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

  return llano(a) === llano(b);
}

function completarConteo(l: ExpedienteLeido): ExpedienteLeido {
  const familia = Object.values(l.familiares).reduce((n, f) => n + Object.values(f ?? {}).filter((v) => v !== null).length, 0);

  return {
    ...l,
    leidos: Object.values(l.valores).filter((v) => v !== null).length + (l.fecha_nacimiento ? 1 : 0) + familia,
  };
}

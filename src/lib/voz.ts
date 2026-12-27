/**
 * Reglas puras de la voz de Elly AI (sin navegador, para probarlas con
 * `node --test`): qué texto se lee en voz alta, cómo se corta y qué voz del
 * dispositivo se elige.
 *
 * Elly habla con su propia voz (ElevenLabs Multilingual v2, ver `docs/referencia/voz-elly/`)
 * y, si no está configurada, falla o se acabó su presupuesto, con la del NAVEGADOR
 * (Web Speech API). El dictado es siempre del navegador.
 */

/**
 * Lo que dice el asistente, preparado para leerse. Un lector de voz que
 * pronuncia «asterisco asterisco» o deletrea una ruta es peor que no leer:
 * se quita el formato de Markdown, los enlaces y rutas, y los emoji.
 */
export function limpiarParaVoz(texto: string): string {
  return texto
    .normalize("NFKC")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, " ")
    // rutas internas tipo /configuracion/conocimiento
    .replace(/(^|\s)\/[\w\-./[\]]+/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/[*_~>|]+/g, " ")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[​-‏️⁠﻿]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

/**
 * Parte el texto en trozos que se leen uno tras otro. Chrome corta una
 * locución larga a los ~15 segundos; con trozos de una o dos frases no pasa, y
 * además se puede interrumpir entre uno y otro.
 */
export function trocearParaVoz(texto: string, maximo = 180): string[] {
  const frases = texto
    .split(/(?<=[.!?¡¿:;])\s+|\n+/)
    .map((f) => f.trim())
    .filter(Boolean);

  const trozos: string[] = [];
  let actual = "";

  const cerrar = () => {
    if (actual) trozos.push(actual);
    actual = "";
  };

  for (const frase of frases) {
    if (frase.length > maximo) {
      cerrar();
      // Una «frase» enorme se corta por comas y, si hace falta, por palabras.
      let resto = frase;

      while (resto.length > maximo) {
        const corte = Math.max(resto.lastIndexOf(",", maximo), resto.lastIndexOf(" ", maximo));
        const en = corte > maximo / 3 ? corte : maximo;

        trozos.push(resto.slice(0, en).trim());
        resto = resto.slice(en).replace(/^[,\s]+/, "");
      }

      actual = resto;
      continue;
    }

    if (actual && actual.length + frase.length + 1 > maximo) cerrar();

    actual = actual ? `${actual} ${frase}` : frase;
  }

  cerrar();

  return trozos;
}

/**
 * El primer trozo, corto: es lo único que se espera antes de oír a Elly (un trozo de
 * 180 caracteres tarda más en generarse que una frase breve). Los demás se
 * generan mientras suena el anterior, así que pueden ser largos.
 */
export function primerTrozoCorto(trozos: string[], maximo = 80): string[] {
  const [primero, ...resto] = trozos;

  if (!primero || primero.length <= maximo) return trozos;

  const [corto, ...sobra] = trocearParaVoz(primero, maximo);

  return [corto, sobra.join(" "), ...resto].filter(Boolean);
}

/**
 * Lo que un sintetizador pronuncia mal, reescrito como se dice. «Elly» en español
 * salía «Elito» (se lee como palabra española); «360» en inglés salía «three
 * sixth». Solo palabras sueltas y sin tocar el resto: es idempotente.
 */
export function pronunciarParaVoz(texto: string, idioma: "es" | "en"): string {
  if (idioma === "es") return texto.replace(/\bElly\b/g, "Eli");

  return texto.replace(/\b(Global\s*Effect)\s*360\b/gi, "$1 three sixty");
}

/**
 * Estabilidad de la voz en ElevenLabs (0–1). Más baja suena más expresiva y menos
 * leída; por debajo de ~0.3 empieza a variar de una frase a otra.
 */
export const ESTABILIDAD_VOZ_ELLY = 0.4;

/** Similitud con la voz original en ElevenLabs (0–1): la del editor de la voz elegida. */
export const SIMILITUD_VOZ_ELLY = 0.8;

/**
 * Velocidad en ElevenLabs (0.7–1.2). Un poco más de 1 suena menos leído; se copian aquí
 * los valores que mejor sonaron en el editor de ElevenLabs con la voz elegida.
 */
export const VELOCIDAD_VOZ_ELLY = 1.05;

/**
 * Ritmo al reproducir, sin cambiar el tono (27 dic 2026: en español sonaba lenta y robótica). Se hace en el navegador
 * porque la voz de Cloudflare ignora la velocidad que se le pide. Antes era 1 en los dos idiomas.
 */
export const RITMO_VOZ: Record<"es" | "en", number> = { es: 1.12, en: 1 };

/**
 * Lo más largo que el servidor acepta por petición. `trocearParaVoz` corta a 180;
 * el margen cubre la reescritura de pronunciación sin abrir la puerta a textos largos.
 */
export const MAXIMO_TROZO_VOZ = 400;

type Acento = "colombiano" | "latino" | "mexicano" | "espana" | "americano";
export type VozCloudflare = { id: string; nombre: string; genero: "mujer" | "hombre"; acento: Acento };

/** Voces de Cloudflare (Deepgram Aura 2), una lista por idioma; la primera es la de fábrica. Género y acento, los que publica Deepgram. */
export const VOCES_CLOUDFLARE: Record<"es" | "en", readonly VozCloudflare[]> = {
  es: [
    { id: "estrella", nombre: "Estrella", genero: "mujer", acento: "mexicano" },
    { id: "celeste", nombre: "Celeste", genero: "mujer", acento: "colombiano" },
    { id: "selena", nombre: "Selena", genero: "mujer", acento: "latino" },
    { id: "carina", nombre: "Carina", genero: "mujer", acento: "espana" },
    { id: "diana", nombre: "Diana", genero: "mujer", acento: "espana" },
    { id: "aquila", nombre: "Aquila", genero: "hombre", acento: "latino" },
    { id: "alvaro", nombre: "Álvaro", genero: "hombre", acento: "espana" },
    { id: "javier", nombre: "Javier", genero: "hombre", acento: "mexicano" },
    { id: "nestor", nombre: "Néstor", genero: "hombre", acento: "espana" },
    { id: "sirio", nombre: "Sirio", genero: "hombre", acento: "mexicano" },
  ],
  en: [
    { id: "luna", nombre: "Luna", genero: "mujer", acento: "americano" },
    { id: "aurora", nombre: "Aurora", genero: "mujer", acento: "americano" },
    { id: "cora", nombre: "Cora", genero: "mujer", acento: "americano" },
    { id: "helena", nombre: "Helena", genero: "mujer", acento: "americano" },
    { id: "thalia", nombre: "Thalia", genero: "mujer", acento: "americano" },
    { id: "asteria", nombre: "Asteria", genero: "mujer", acento: "americano" },
    { id: "apollo", nombre: "Apollo", genero: "hombre", acento: "americano" },
    { id: "orion", nombre: "Orion", genero: "hombre", acento: "americano" },
  ],
};

export type ProveedorVoz = "elevenlabs" | "cloudflare";

/** Lo guardado en Ajustes de Elly: una voz de Cloudflare por idioma. */
export type EleccionVoz = { proveedor: ProveedorVoz | null; es: string; en: string };

/** Idioma del reconocimiento de voz. `es-DO` es la variante dominicana. */
export function idiomaDeVoz(idioma: "es" | "en"): string {
  return idioma === "en" ? "en-US" : "es-DO";
}

export type VozDisponible = { name: string; lang: string; localService?: boolean; default?: boolean };

/**
 * La mejor voz del dispositivo para el idioma. Para español se prefiere la
 * latinoamericana (la que se parece al acento de la gente de la Fundación) y, a
 * igualdad, las voces «naturales» o de Google/Microsoft. `null` si no hay
 * ninguna: entonces se deja que el navegador use la suya con el idioma puesto.
 */
export function elegirVoz<V extends VozDisponible>(voces: readonly V[], idioma: "es" | "en"): V | null {
  const familia = idioma === "en" ? "en" : "es";
  const candidatas = voces.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(familia));

  if (candidatas.length === 0) return null;

  const puntos = (v: V) => {
    const lang = v.lang.toLowerCase().replace("_", "-");
    let p = 0;

    if (idioma === "es") {
      if (lang === "es-do") p += 6;
      else if (/^es-(us|mx|419|co|ar|cl|pe|ve|pr)/.test(lang)) p += 4;
      else if (lang === "es-es") p += 1;
    } else if (lang === "en-us") p += 3;

    if (/natural|neural|premium|enhanced|online/i.test(v.name)) p += 3;
    if (/google|microsoft/i.test(v.name)) p += 1;
    if (v.localService) p += 0.5;
    if (v.default) p += 0.25;

    return p;
  };

  return [...candidatas].sort((a, b) => puntos(b) - puntos(a))[0] ?? null;
}

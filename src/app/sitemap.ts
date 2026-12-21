import type { MetadataRoute } from "next";

import { urlLocalizada } from "@content/entidad";
import fechas from "@/generado/fechas-sitemap.json";

/**
 * Solo lo público e indexable: la portada y las tres páginas legales. Ninguna
 * ruta del portal (exigen sesión) ni /login (`noindex`) entra aquí.
 *
 * `lastModified` es la fecha real del último cambio de los archivos que forman
 * la página, no `new Date()`: una fecha que cambia en cada build le enseña al
 * buscador a ignorar el campo. La calcula `scripts/fechas-sitemap.mjs` al
 * construir (`prebuild`), no esta función: leer git y el disco aquí metía el
 * repositorio entero en la función desplegada.
 */
const RUTAS = Object.keys(fechas) as (keyof typeof fechas)[];

export default function sitemap(): MetadataRoute.Sitemap {
  return RUTAS.map((ruta) => ({
    url: ruta === "/" ? `${urlLocalizada("/", "es")}/` : urlLocalizada(ruta, "es"),
    lastModified: new Date(fechas[ruta]),
    alternates: {
      languages: {
        "es-DO": ruta === "/" ? `${urlLocalizada("/", "es")}/` : urlLocalizada(ruta, "es"),
        "en-DO": urlLocalizada(ruta, "en"),
      },
    },
  }));
}

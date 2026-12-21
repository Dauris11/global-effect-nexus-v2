// Fecha del último cambio de cada página pública del sitemap, calculada al construir.
// Antes `src/app/sitemap.ts` llamaba a git y a `statSync` en tiempo de ejecución: el
// trazado de archivos de Next no puede saber qué rutas lee y metía el repo entero en la
// función. Ahora el sitemap solo importa este JSON.
import { execFileSync } from "node:child_process";
import { statSync, writeFileSync } from "node:fs";
import path from "node:path";

const RUTAS = {
  "/": ["src/app/[locale]/page.tsx", "src/components/landing", "content"],
  "/privacidad": ["src/app/[locale]/(legal)/privacidad", "src/components/legal"],
  "/terminos": ["src/app/[locale]/(legal)/terminos", "src/components/legal"],
  "/cookies": ["src/app/[locale]/(legal)/cookies", "src/components/legal"],
};

const raiz = process.cwd();

function fechaDeCambio(fuentes) {
  try {
    const iso = execFileSync("git", ["log", "-1", "--format=%cI", "--", ...fuentes], {
      cwd: raiz,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();

    if (iso) return new Date(iso).toISOString();
  } catch {
    // Sin git (despliegue sin historial): se usa la fecha del archivo.
  }

  const tiempos = fuentes.flatMap((f) => {
    try {
      return [statSync(path.join(raiz, f)).mtimeMs];
    } catch {
      return [];
    }
  });

  return new Date(Math.max(0, ...tiempos)).toISOString();
}

const fechas = Object.fromEntries(Object.entries(RUTAS).map(([ruta, fuentes]) => [ruta, fechaDeCambio(fuentes)]));

writeFileSync(path.join(raiz, "src/generado/fechas-sitemap.json"), `${JSON.stringify(fechas, null, 2)}\n`);

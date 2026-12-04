// Abre un Chromium visible en /login; cuando el owner de prueba entra, guarda su
// sesión en e2e/.auth/owner.json (storageState). No escribe contraseñas por ti.
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** El mismo Chromium que `playwright.config.ts` (`chromiumLocal`): el ya descargado en la caché, sin bajar otro. */
function chromiumLocal() {
  if (process.env.UX_CHROMIUM) return process.env.UX_CHROMIUM;
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  for (const rev of ["1255", "1243", "1234", "1228", "1223"]) {
    for (const arch of ["chrome-mac-arm64", "chrome-mac-x64"]) {
      const ruta = join(cache, `chromium-${rev}`, arch, "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing");
      if (existsSync(ruta)) return ruta;
    }
  }
  return undefined;
}

const base = process.env.UX_BASE_URL ?? "http://localhost:3000";
const b = await chromium.launch({ headless: false, executablePath: chromiumLocal() });
const c = await b.newContext({ viewport: { width: 1280, height: 800 } });
const p = await c.newPage();
await p.goto(`${base}/login`);
console.log("Inicia sesión como owner en la ventana abierta…");
// Se espera a estar DENTRO del portal (no solo a la cookie de Supabase): con la verificación en dos pasos
// activada, la cookie llega antes del código y la sesión guardada no serviría.
for (let i = 0; i < 900; i++) {
  const dentro = !/\/(login|verificacion)/.test(new URL(p.url()).pathname);
  if (dentro && (await c.cookies()).some((k) => /^sb-.*auth-token/.test(k.name))) break;
  await p.waitForTimeout(1000);
}
await p.waitForTimeout(2000);
mkdirSync("e2e/.auth", { recursive: true });
await c.storageState({ path: "e2e/.auth/owner.json" });
await b.close();
console.log("Sesión guardada en e2e/.auth/owner.json");

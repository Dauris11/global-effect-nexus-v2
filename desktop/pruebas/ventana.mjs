// Conduce la app de verdad contra un portal falso: registrar sin red, matarla, abrirla otra vez y reconectar.
// Uso: npm run test:ventana   (usa el Playwright del portal; no toca la base real)
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { _electron } from "playwright";
import { portalFalso } from "./portal-falso.mjs";

const p = portalFalso();
const raiz = fileURLToPath(new URL("..", import.meta.url));
const capturas = process.env.CAPTURAS;
const datos = mkdtempSync(join(tmpdir(), "ge-app-"));
const servidor = http.createServer(async (req, res) => {
  // «Sin red»: se corta la conexión, como la vería la app.
  if (!p.red) return req.socket.destroy();
  if (!req.url.startsWith("/api/")) return res.writeHead(200, { "content-type": "text/html", "set-cookie": "sesion=1; HttpOnly; Path=/; SameSite=Lax" }).end("<title>Portal</title><h1>Portal falso</h1>");
  if (!req.headers.cookie?.includes("sesion=1")) return res.writeHead(401, { "content-type": "application/json" }).end('{"error":"sin_sesion"}');
  assert.match(req.headers["x-equipo"], /^[0-9a-f-]{36}$/);
  let cuerpo = "";
  for await (const parte of req) cuerpo += parte;
  try {
    const r = await p.pedir(req.url, { metodo: req.method, cabeceras: req.headers, cuerpo: cuerpo && JSON.parse(cuerpo) });
    res.writeHead(r.codigo, { "content-type": "application/json", ...Object.fromEntries(r.cabeceras) }).end(r.json ? JSON.stringify(r.json) : undefined);
  } catch {
    req.socket.destroy();
  }
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));

const abrir = async () => {
  const app = await _electron.launch({ executablePath: createRequire(import.meta.url)("electron"), args: [raiz], env: { ...process.env, GE_PORTAL: `http://127.0.0.1:${servidor.address().port}`, GE_DATOS: datos } });
  let pagina;
  for (let i = 0; i < 100 && !pagina; i++) {
    pagina = app.windows().find((w) => w.url().startsWith("file:"));
    if (!pagina) await new Promise((ok) => setTimeout(ok, 100));
  }
  pagina.on("pageerror", (e) => { console.error("error en la pantalla:", e); process.exitCode = 1; });
  return { app, pagina };
};
const foto = async ({ app }, nombre) => {
  if (!capturas) return;
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString("base64"));
  (await import("node:fs")).writeFileSync(join(capturas, `${nombre}.png`), Buffer.from(png, "base64"));
};
let vivo;
try {
  const a = (vivo = await abrir());
  const espera = (pg, texto) => pg.locator("#estado", { hasText: texto }).waitFor({ timeout: 15000 });
  await espera(a.pagina, /Al día|Up to date/);
  console.log("✓ entra con la sesión del portal, sin pedir otra clave");
  await a.pagina.locator("#vistas button").nth(1).click();
  await a.pagina.locator("#cajas article").first().waitFor();
  assert.match(await a.pagina.locator("#contenido h1").innerText(), /Contabilidad|Accounting/);
  await foto(a, "1-registro");

  p.red = false;
  await a.pagina.locator("#acciones button").first().click();
  await a.pagina.locator("[name=cajaId]").selectOption({ label: "Caja #1" });
  await a.pagina.locator("[name=cuentaId]").selectOption({ index: 1 });
  await a.pagina.locator("[name=concepto]").fill("Aporte sin <b>internet</b>");
  await a.pagina.locator("[data-valor='1000']").fill("2");
  await foto(a, "2-formulario");
  await a.pagina.locator("#formulario .principal").click();
  await a.pagina.locator("#lista .pendiente").waitFor();
  await espera(a.pagina, /Sin internet|No internet/);
  assert.equal(await a.pagina.locator("#lista b").count(), 0, "el concepto es texto, no HTML");
  await foto(a, "3-sin-internet");
  await a.pagina.locator("#vistas button").nth(0).click();
  await a.pagina.locator("#aviso:not([hidden])").waitFor();
  console.log("✓ sin internet se registra, y encima del portal sale el aviso");

  a.app.process().kill("SIGKILL");
  await new Promise((ok) => setTimeout(ok, 800));
  const b = (vivo = await abrir());
  await b.pagina.locator("#lista .pendiente").waitFor({ timeout: 15000 });
  await b.pagina.locator("#vistas button:nth-child(2)[aria-pressed=true]").waitFor({ timeout: 15000 });
  console.log("✓ tras matarla sigue guardado, y sin red abre directo en Registrar");

  p.red = true;
  await b.pagina.locator("#lista .subida").waitFor({ timeout: 20000 });
  await espera(b.pagina, /Al día|Up to date/);
  assert.equal(p.movimientos.length, 1);
  assert.equal(p.movimientos[0].monto, 2000);
  await foto(b, "4-subido");
  console.log("✓ al volver la red sube solo, una vez");

  await b.pagina.locator("#acciones button").nth(3).click();
  await foto(b, "5-factura");
  console.log("✓ el formulario de factura abre");
  await b.app.close();
  vivo = null;
} finally {
  if (vivo) vivo.app.process().kill("SIGKILL");
  servidor.closeAllConnections();
  servidor.close();
}

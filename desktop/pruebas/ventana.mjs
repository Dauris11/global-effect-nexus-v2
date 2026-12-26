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
// La sesión como en el portal: se obtiene solo al entrar, y la API la renueva dejando inservible la anterior.
let vigente = 0;
let renovar = false;
let recordar = true;
let sinContabilidad = false;
const galleta = () => `sesion=${++vigente}; HttpOnly; Path=/; SameSite=Lax${recordar ? "; Max-Age=86400" : ""}`;
const conSesion = (req) => vigente > 0 && req.headers.cookie?.includes(`sesion=${vigente}`);
const vistas = [];
const servidor = http.createServer(async (req, res) => {
  // «Sin red»: se corta la conexión, como la vería la app.
  if (!p.red) return req.socket.destroy();
  // Como el portal: el código solo vale con el verificador que la app guardó antes de salir al navegador.
  if (req.url === "/auth/callback?code=de-google" && req.headers.cookie?.includes("verificador=1")) return res.writeHead(302, { location: "/login", "set-cookie": galleta() }).end();
  if (req.url === "/entrar") return res.writeHead(200, { "content-type": "text/html", "set-cookie": galleta() }).end("<title>Portal</title>");
  if (!req.url.startsWith("/api/")) {
    assert.notEqual(req.url, "/", "la app no abre la portada");
    if (req.url === "/login") vistas.push(conSesion(req));
    return res.writeHead(200, { "content-type": "text/html" }).end("<title>Portal</title><h1>Portal falso</h1>");
  }
  if (sinContabilidad) return res.writeHead(403, { "content-type": "application/json" }).end('{"error":"sin_permiso"}');
  if (!conSesion(req)) return res.writeHead(401, { "content-type": "application/json" }).end('{"error":"sin_sesion"}');
  assert.match(req.headers["x-equipo"], /^[0-9a-f-]{36}$/);
  let cuerpo = "";
  for await (const parte of req) cuerpo += parte;
  try {
    const r = await p.pedir(req.url, { metodo: req.method, cabeceras: req.headers, cuerpo: cuerpo && JSON.parse(cuerpo) });
    const nueva = renovar && { "set-cookie": galleta() };
    renovar = false;
    res.writeHead(r.codigo, { ...nueva, "content-type": "application/json", ...Object.fromEntries(r.cabeceras) }).end(r.json ? JSON.stringify(r.json) : undefined);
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
const entrar = ({ app }) => app.evaluate(({ BrowserWindow }) => {
  const web = BrowserWindow.getAllWindows()[0].contentView.children.find((v) => v.webContents && !v.webContents.getURL().startsWith("file:")).webContents;
  // El portal puede estar recargándose solo: esa navegación cede y se vuelve a intentar.
  const ir = () => web.loadURL(new URL("/entrar", web.getURL()).href);
  return ir().catch(() => new Promise((ok) => setTimeout(ok, 500)).then(ir));
});
const foto = async ({ app }, nombre) => {
  if (!capturas) return;
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString("base64"));
  (await import("node:fs")).writeFileSync(join(capturas, `${nombre}.png`), Buffer.from(png, "base64"));
};
let vivo;
try {
  const a = (vivo = await abrir());
  const espera = (pg, texto) => pg.locator("#estado", { hasText: texto }).waitFor({ timeout: 15000 });
  await espera(a.pagina, /Entra al portal|Sign in/);
  // Google: sale al navegador (aquí se anota en vez de abrirlo) y vuelve por el enlace propio.
  await a.app.evaluate(({ BrowserWindow, shell }) => {
    shell.openExternal = async (url) => void (globalThis.abierto = url);
    const web = BrowserWindow.getAllWindows()[0].contentView.children.find((v) => v.webContents && !v.webContents.getURL().startsWith("file:")).webContents;
    return web.executeJavaScript(`document.cookie = "verificador=1; path=/"; location.href = "https://abc.supabase.co/auth/v1/authorize?provider=google&redirect_to=" + encodeURIComponent(location.origin + "/auth/callback"); navigator.userAgent`);
  }).then((agente) => assert.match(agente, /PortalEscritorio\/1/));
  let abierto;
  for (let i = 0; i < 50 && !(abierto = await a.app.evaluate(() => globalThis.abierto)); i++) await new Promise((ok) => setTimeout(ok, 100));
  assert.match(new URL(abierto).searchParams.get("redirect_to"), /\/auth\/callback\?app=1$/);
  await a.app.evaluate(({ app }) => app.emit("open-url", { preventDefault() {} }, "globaleffect://entrar?code=de-google"));
  await espera(a.pagina, /Al día|Up to date/);
  renovar = true;
  await a.pagina.evaluate(() => escritorio.sincronizar());
  assert.equal(vigente, 2, "la API renovó la sesión");
  await a.pagina.evaluate(() => escritorio.sincronizar());
  await espera(a.pagina, /Al día|Up to date/);
  console.log("✓ guarda la sesión que renueva la API y sigue dentro");
  console.log("✓ entra con Google por el navegador y vuelve con la sesión, que también usa la contabilidad");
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

  // La sesión tarda un instante en llegar al disco (`index.mjs` la escribe a los 500 ms, no al medio minuto).
  await new Promise((ok) => setTimeout(ok, 1500));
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
  assert.equal(vistas.at(-1), true, "el portal se vuelve a cargar con la sesión renovada");
  console.log("✓ con «confiar en este dispositivo» no hay que entrar otra vez");

  recordar = false;
  await entrar(b);
  await espera(b.pagina, /Al día|Up to date/);
  p.red = false;
  await b.app.close();
  const c = (vivo = await abrir());
  await c.pagina.locator("#cajas article").first().waitFor({ timeout: 15000 });
  p.red = true;
  await espera(c.pagina, /Entra al portal|Sign in/);
  assert.equal(await c.pagina.locator("#contenido").isVisible(), false);
  await entrar(c);
  await espera(c.pagina, /Al día|Up to date/);
  console.log("✓ sin confiar: sin red se trabaja igual, y al volver pide entrar antes de subir");

  sinContabilidad = true;
  await c.pagina.evaluate(() => escritorio.ver("portal"));
  await c.pagina.evaluate(() => escritorio.sincronizar());
  await c.pagina.locator("#vistas").waitFor({ state: "hidden" });
  assert.equal(await c.pagina.locator("#estado").isVisible(), false);
  console.log("✓ quien no lleva contabilidad ve solo el portal");
  await c.app.close();
  vivo = null;
} finally {
  if (vivo) vivo.app.process().kill("SIGKILL");
  servidor.closeAllConnections();
  servidor.close();
}

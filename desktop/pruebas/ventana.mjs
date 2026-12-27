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
const galleta = () => `sb-falso-auth-token=${++vigente}; HttpOnly; Path=/; SameSite=Lax${recordar ? "; Max-Age=86400" : ""}`;
const conSesion = (req) => vigente > 0 && req.headers.cookie?.includes(`sb-falso-auth-token=${vigente}`);
const vistas = [];
let avisos = [];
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
  if (req.url === "/api/escritorio/avisos") return res.writeHead(conSesion(req) ? 200 : 401, { "content-type": "application/json" }).end(JSON.stringify({ usuarioId: "ana", sinLeer: avisos.length, avisos }));
  if (sinContabilidad) return res.writeHead(403, { "content-type": "application/json" }).end('{"error":"sin_permiso"}');
  if (!conSesion(req)) return res.writeHead(401, { "content-type": "application/json" }).end('{"error":"sin_sesion"}');
  assert.match(req.headers["x-equipo"], /^[0-9a-f-]{36}$/);
  const partes = [];
  for await (const parte of req) partes.push(parte);
  const bytes = Buffer.concat(partes);
  const cuerpo = req.headers["content-type"]?.includes("json") ? bytes.toString() : "";
  try {
    const r = await p.pedir(req.url, { metodo: req.method, cabeceras: req.headers, cuerpo: cuerpo && JSON.parse(cuerpo), bytes });
    const nueva = renovar && { "set-cookie": galleta() };
    renovar = false;
    res.writeHead(r.codigo, { ...nueva, "content-type": "application/json", ...Object.fromEntries(r.cabeceras) }).end(r.json ? JSON.stringify(r.json) : undefined);
  } catch {
    req.socket.destroy();
  }
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));

const abrir = async () => {
  const app = await _electron.launch({ executablePath: createRequire(import.meta.url)("electron"), args: [raiz], env: { ...process.env, GE_SIN_SELECTOR: "1", GE_PORTAL: `http://127.0.0.1:${servidor.address().port}`, GE_DATOS: datos, GE_CLAVE: Buffer.alloc(32, 7).toString("base64") } });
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
const hasta = async (que, texto) => {
  for (let i = 0; i < 100; i++) {
    const v = await que();
    if (v) return v;
    await new Promise((ok) => setTimeout(ok, 100));
  }
  assert.fail(texto);
};
/** Lo que hace de la app una app: avisos, segundo plano, ventanas, tema, búsqueda y compartir pantalla. */
async function sistema({ app, pagina }) {
  await app.evaluate(({ BrowserWindow, Notification, shell, desktopCapturer, nativeImage, app }) => {
    const principal = BrowserWindow.getAllWindows()[0];
    globalThis.g = { hayRegistrar: () => g.menu(/^(Contabilidad sin internet|Offline accounting)$/).visible,
      principal, app, salidos: [], externos: [], w: () => BrowserWindow.getAllWindows(),
      web: () => principal.contentView.children.find((v) => v.webContents).webContents,
      menu: (texto) => { const b = (m) => m.items.flatMap((i) => [i, ...(i.submenu ? b(i.submenu) : [])]); return b(process.getBuiltinModule("module").createRequire(process.execPath)("electron").Menu.getApplicationMenu()).find((i) => texto.test(i.label)); },
    };
    Notification.prototype.show = function () { g.salidos.push(this); };
    shell.openExternal = async (url) => void g.externos.push(url);
    desktopCapturer.getSources = async () => ["Pantalla completa", "Excel <b>notas</b>", "Navegador"].map((name, i) => ({ id: `${i ? "window" : "screen"}:${i}:0`, name, thumbnail: nativeImage.createEmpty() }));
  });
  const enPagina = (codigo) => app.evaluate((_e, c) => g.web().executeJavaScript(c, true), codigo);
  const url = () => app.evaluate(() => g.web().getURL());
  const mirar = async () => { await new Promise((ok) => setTimeout(ok, 8200)); await app.evaluate(() => g.principal.emit("focus")); };

  await mirar();
  avisos = [{ id: "1", titulo: "Solicitud aprobada", mensaje: "La de laptop", enlace: "/solicitudes" }];
  await enPagina('addEventListener("ge:aviso", () => (window.sono = true))');
  await mirar();
  await hasta(() => app.evaluate(() => g.salidos.length), "llega el aviso");
  assert.equal(await app.evaluate(() => g.salidos[0].title), "Solicitud aprobada");
  assert.equal(await enPagina("window.sono"), true, "la campana se entera");
  await app.evaluate(() => g.salidos[0].emit("click"));
  await hasta(async () => (await url()).endsWith("/solicitudes"), "al pulsarlo abre su página");
  console.log("✓ un aviso del portal sale como notificación, y al pulsarla abre donde toca");

  await enPagina('document.documentElement.classList.add("dark")');
  await pagina.locator("body.oscuro").waitFor({ timeout: 5000 });
  await foto({ app }, "6-oscuro");
  await app.evaluate(() => g.principal.webContents.send("buscar"));
  await pagina.locator("#buscar input").fill("falso");
  await pagina.locator("#buscar output", { hasText: "1/1" }).waitFor({ timeout: 5000 });
  await foto({ app }, "7-buscar");
  await pagina.locator("#cerrarBuscar").click();
  console.log("✓ la barra sigue el tema del portal y se busca en la página");

  assert.equal(await enPagina('(() => { const w = window.open("", "_blank", "width=500"); if (!w) return false; w.document.write("<p>Comprobante"); return true; })()'), true, "las vistas para imprimir abren");
  assert.equal(await enPagina('window.open("https://otro.example/") === null'), true);
  await enPagina('location.href = "mailto:info@globaleffect.org"');
  await hasta(() => app.evaluate(() => g.externos.length === 2), "lo de fuera, fuera");
  assert.deepEqual(await app.evaluate(() => g.externos), ["https://otro.example/", "mailto:info@globaleffect.org"]);
  await app.evaluate(() => g.w().filter((w) => w !== g.principal).forEach((w) => w.destroy()));
  await app.evaluate(() => g.menu(/Nueva ventana|New window/).click());
  await hasta(() => app.evaluate(() => g.w().length === 2 && g.w().some((w) => w !== g.principal && /solicitudes$/.test(w.webContents.getURL()))), "otra ventana en la misma página");
  assert.match(await app.evaluate(() => g.w().find((w) => w !== g.principal).webContents.executeJavaScript("navigator.userAgent")), /PortalEscritorio/);
  await app.evaluate(() => g.w().filter((w) => w !== g.principal).forEach((w) => w.destroy()));
  console.log("✓ ventana nueva, vistas para imprimir y enlaces de fuera");

  const compartir = () => app.evaluate(() => void g.web().executeJavaScript('window.r = ""; void navigator.mediaDevices.getDisplayMedia({ video: true }).then(() => (window.r = "ok"), (e) => (window.r = e.name))', true));
  await compartir();
  const hoja = await hasta(() => app.windows().find((w) => w.url().endsWith("pantalla.html")), "sale el selector");
  await hoja.locator("#fuentes button").nth(1).click();
  assert.equal(await hoja.locator("#fuentes b").count(), 0);
  assert.equal(await hoja.locator("#compartir").isEnabled(), true);
  if (capturas) await hoja.screenshot({ path: join(capturas, "8-compartir.png") });
  await hoja.locator("#cancelar").click();
  await hasta(() => enPagina("window.r"), "la página recibe respuesta");
  assert.match(await enPagina("window.r"), /^(NotAllowed|Abort)Error$/);
  console.log("✓ compartir pantalla: sale el selector, y cancelar no deja nada colgado");

  await app.evaluate(() => g.principal.close());
  await hasta(async () => (await url()) === "about:blank", "la página se descarga");
  assert.equal(await app.evaluate(() => g.principal.isVisible()), false);
  avisos = [{ id: "2", titulo: "Con la ventana cerrada", mensaje: "", enlace: null }, ...avisos];
  await mirar();
  await hasta(() => app.evaluate(() => g.salidos.some((n) => n.title === "Con la ventana cerrada")), "avisa con la ventana cerrada");
  await app.evaluate(() => g.app.emit("activate"));
  await hasta(async () => (await url()).endsWith("/login"), "al volver carga el portal");
  assert.equal(await app.evaluate(() => g.principal.isVisible()), true);
  console.log("✓ con la ventana cerrada sigue avisando, y al volver está el portal");
}
/** Los registros que no son de caja, con sus formularios de verdad. */
async function registros(b) {
  const { pagina } = b;
  const abrirForm = async (texto) => {
    await pagina.locator("#acciones button", { hasText: texto }).click();
    await pagina.locator("#formulario[open]").waitFor();
  };
  // De uno en uno: el teclado es uno solo, y a la vez se mezclan los campos.
  const poner = async (campos) => {
    for (const [n, v] of Object.entries(campos)) await pagina.locator(`#formulario [name=${n}]`).fill(v);
  };
  const elegir = (n, label) => pagina.locator(`#formulario [name=${n}]`).selectOption({ label });
  const guardar = async () => {
    await pagina.locator("#formulario .principal").click();
    await pagina.locator("#formulario[open]").waitFor({ state: "hidden", timeout: 5000 }).catch(async () => assert.fail(await pagina.evaluate(() => `no se guardó: ${document.querySelector("#formulario .error").textContent} ${[...document.querySelectorAll("#formulario :invalid")].map((c) => `${c.name}: ${c.validationMessage}`).join("; ")}`)));
  };
  const png = await b.app.evaluate(({ nativeImage }) => nativeImage.createFromBitmap(Buffer.alloc(3000 * 300 * 4, 200), { width: 3000, height: 300 }).toPNG().toString("base64"));
  p.red = false;

  await abrirForm(/^(Proveedor|Supplier)$/);
  await poner({ identificacion: "131-00000-1", nombre: "Zeta", actividad_economica: "Venta", direccion: "La Vega" });
  await pagina.locator("[name=proposito]").selectOption("gasto");
  await foto(b, "10-proveedor");
  await guardar();

  await abrirForm(/^(Factura|Invoice)$/);
  await elegir("proveedor", "Zeta");
  await elegir("cuenta_gasto_id", "Materiales");
  await poner({ subtotal: "100", concepto: "Con proveedor nuevo" });
  await guardar();

  await abrirForm(/^(Combustible|Fuel)$/);
  await elegir("chofer", "Pedro");
  await poner({ galones: "10", estacion: "Texaco" });
  await elegir("origen", "Caja chica");
  assert.equal(await pagina.locator("#formulario [name=monto]").isVisible(), false, "de caja, el monto sale del conteo");
  await pagina.locator("[data-valor='500']").fill("1");
  await pagina.locator("#formulario input[type=file]").setInputFiles({ name: "recibo.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await foto(b, "11-combustible");
  await guardar();

  await abrirForm(/^(Donación|Donation)$/);
  await elegir("tercero", "Iglesia Amiga");
  await elegir("bancoId", "Banco en pesos");
  await poner({ monto: "5000" });
  await foto(b, "12-donacion");
  await guardar();

  await abrirForm(/^(Solicitud de pago|Payment request)$/);
  await poner({ titulo: "Reparar el aire", monto: "250" });
  await guardar();

  await abrirForm(/^(Asiento|Journal entry)$/);
  await poner({ concepto: "Ajuste de prueba" });
  const linea = (i) => pagina.locator(".lineas > div").nth(i);
  await linea(0).locator("select").selectOption("52");
  await linea(0).locator(".debe").fill("75.50");
  await linea(1).locator("select").selectOption("11");
  await pagina.locator("#formulario .principal").click();
  await pagina.locator("#formulario .error:not([hidden])").waitFor();
  await linea(1).locator(".haber").fill("75.50");
  await foto(b, "13-asiento");
  await guardar();
  assert.equal(await pagina.locator("#lista .pendiente").count(), 6);
  await foto(b, "14-por-subir");

  await pagina.locator("#filtros button", { hasText: /Catálogo|Chart/ }).click();
  await pagina.locator("#filtrar").fill("BÉCAS");
  assert.equal(await pagina.locator("#lista li").count(), 1);
  await foto(b, "15-catalogo");
  await pagina.locator("#filtros button").first().click();

  p.red = true;
  await hasta(async () => p.recibidas.length >= 7, "sube todo");
  await espera(pagina, /Al día|Up to date/);
  assert.deepEqual(p.recibidas.slice(1).map((o) => o.tipo).sort(), ["asiento_borrador", "combustible", "donacion", "factura_borrador", "proveedor", "solicitud_pago"]);
  const [cargada] = p.recibidas.filter((o) => o.tipo === "combustible");
  assert.equal(cargada.datos.adjunto.mime, "image/jpeg");
  assert.equal(p.fotos.size, 1);
  console.log("✓ proveedor, factura con él, combustible con foto, donación, solicitud y asiento: sin internet se anotan y al volver suben");
}
const espera = (pg, texto) => pg.locator("#estado", { hasText: texto }).waitFor({ timeout: 15000 });
let vivo;
try {
  const a = (vivo = await abrir());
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
  await b.pagina.locator("#formulario .pie .suave").click();
  await registros(b);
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

  recordar = true;
  await entrar(c);
  await espera(c.pagina, /Al día|Up to date/);
  await sistema(c);

  sinContabilidad = true;
  await c.pagina.evaluate(() => escritorio.ver("portal"));
  await c.pagina.evaluate(() => escritorio.sincronizar());
  await c.pagina.locator("#vistas").waitFor({ state: "hidden" });
  assert.equal(await c.pagina.locator("#estado").isVisible(), false);
  assert.equal(await c.app.evaluate(() => g.hayRegistrar()), false);
  console.log("✓ quien no lleva contabilidad ve solo el portal");
  await c.app.close();
  vivo = null;
} finally {
  if (vivo) vivo.app.process().kill("SIGKILL");
  servidor.closeAllConnections();
  servidor.close();
}

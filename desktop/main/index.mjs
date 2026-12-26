import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { app, BrowserWindow, ipcMain, Menu, safeStorage, session, shell, WebContentsView } from "electron";

import { DIAS_SIN_CONEXION, MARCA, PORTAL, PROTOCOLO } from "../config.mjs";
import { abrirVersion, accionesVersion, versionNueva, vigilarVersiones } from "./actualizar.mjs";
import { Base } from "./base.mjs";
import { crearEntrada } from "./google.mjs";
import { Motor } from "./motor.mjs";

/**
 * La ventana: el portal de siempre y, detrás, la pantalla de registro que funciona sin internet.
 *
 * El portal va en su propia vista, sin puente con el sistema: aunque una página se comportara mal, no llega a los datos
 * de la PC. La app no pide contraseña: se entra en el portal y la sincronización usa esa misma sesión.
 */

const raiz = fileURLToPath(new URL("..", import.meta.url));
const BARRA = 44;
const AVISO = 52;
/** Solo en desarrollo: en el instalador nadie puede mandar la app a otro sitio con una variable. */
const portal = new URL((!app.isPackaged && process.env.GE_PORTAL) || PORTAL).origin;
const prueba = process.argv.includes("--prueba-arranque");

if (!app.isPackaged && process.env.GE_DATOS) app.setPath("userData", process.env.GE_DATOS);
if (prueba) app.setPath("userData", join(app.getPath("temp"), `ge-prueba-${process.pid}`));
app.setAppUserModelId("do.globaleffect.portal");

/** La app no enseña la portada: abre en el acceso, que lleva a Inicio a quien ya tiene sesión. */
const ENTRADA = `${portal}/login`;
const google = crearEntrada(portal);

let ventana = null;
let vista = null;
let motor = null;
let enPortal = true;
let aviso = false;

const llavero = {
  async cifrar(texto) {
    if (!(await (safeStorage.isAsyncEncryptionAvailable?.() ?? safeStorage.isEncryptionAvailable()))) throw new Error("sin_llavero");
    return safeStorage.encryptStringAsync ? safeStorage.encryptStringAsync(texto) : safeStorage.encryptString(texto);
  },
  async descifrar(datos) {
    if (!safeStorage.decryptStringAsync) return safeStorage.decryptString(datos);
    const r = await safeStorage.decryptStringAsync(datos);
    return typeof r === "string" ? r : r.result;
  },
};

function colocar() {
  if (!ventana || !vista) return;
  const { width, height } = ventana.getContentBounds();
  const arriba = BARRA + (aviso ? AVISO : 0);
  vista.setVisible(enPortal);
  vista.setBounds({ x: 0, y: arriba, width, height: Math.max(0, height - arriba) });
}

function ver(cual) {
  enPortal = cual === "portal";
  colocar();
  (enPortal ? vista.webContents : ventana.webContents).focus();
  void contar();
}

async function contar() {
  if (!ventana || ventana.isDestroyed() || !motor) return;
  const estado = await motor.estado().catch((error) => {
    console.error("[estado]", error);
    return null;
  });
  if (!estado || ventana.isDestroyed()) return;
  // Volvió la red: el portal se carga detrás, sin sacar a nadie de lo que está registrando.
  if (falloPortal && !["sin_conexion", "comprobando"].includes(estado.conexion)) recargarPortal();
  // Sin red, el portal deja de responder: se avisa encima de él, sin taparle a nadie lo que está escribiendo.
  const debe = enPortal && estado.conexion === "sin_conexion";
  if (debe !== aviso) {
    aviso = debe;
    colocar();
  }
  ventana.webContents.send("estado", { ...estado, vista: enPortal ? "portal" : "registro", version: versionNueva().fase });
}

/** Lo que sale del portal se abre en el navegador; nunca dentro de la app ni con otro protocolo. */
function fuera(url) {
  if (/^https:\/\//.test(url)) void shell.openExternal(url);
}

function crearVista(ses) {
  vista = new WebContentsView({ webPreferences: { session: ses, contextIsolation: true, sandbox: true, nodeIntegration: false } });
  const web = vista.webContents;
  web.setUserAgent(`${web.getUserAgent()} ${MARCA}`);
  const esPortal = (url) => {
    try {
      return new URL(url).origin === portal;
    } catch {
      return false;
    }
  };
  web.on("will-navigate", (evento) => {
    if (esPortal(evento.url)) return;
    evento.preventDefault();
    fuera(google.salida(evento.url) ?? evento.url);
  });
  web.setWindowOpenHandler(({ url }) => {
    if (esPortal(url)) void web.loadURL(url);
    else fuera(url);
    return { action: "deny" };
  });
  web.on("did-fail-load", (_e, codigo, _d, _url, principal) => {
    // -3 es una navegación cancelada por otra, no un fallo.
    if (principal && codigo !== -3) {
      falloPortal = true;
      ver("registro");
      void motor.sincronizar();
    }
  });
  web.on("did-finish-load", () => void motor.sincronizar());
  web.on("did-navigate-in-page", () => void motor.sincronizar());
  ventana.contentView.addChildView(vista);
  void web.loadURL(ENTRADA).catch(() => {});
}
let falloPortal = false;

function recargarPortal() {
  falloPortal = false;
  void vista.webContents.loadURL(ENTRADA).catch(() => {});
}

/** El navegador devolvió a la persona: se trae la ventana al frente y se termina de entrar. */
function volverDeGoogle(enlace) {
  if (ventana?.isMinimized()) ventana.restore();
  ventana?.focus();
  const destino = vista && google.vuelta(enlace);
  if (!destino) return;
  ver("portal");
  void vista.webContents.loadURL(destino).catch(() => {});
}

async function pedir(ses, ruta, { metodo = "GET", cabeceras = {}, cuerpo } = {}) {
  const r = await ses.fetch(portal + ruta, {
    method: metodo,
    credentials: "include",
    // Una redirección a /login no es una respuesta de la sincronización.
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(metodo === "GET" ? 20_000 : 60_000),
    headers: {
      ...cabeceras,
      "x-equipo": base.equipo(),
      "x-equipo-nombre": encodeURIComponent(hostname().slice(0, 80)),
      "x-equipo-version": app.getVersion(),
      ...(cuerpo && { "content-type": "application/json" }),
    },
    body: cuerpo && JSON.stringify(cuerpo),
  });
  return { codigo: r.status, cabeceras: r.headers, json: r.status === 204 ? null : await r.json().catch(() => null) };
}
let base = null;

function puente() {
  const acciones = {
    estado: () => contar(),
    ver: (cual) => {
      if (cual === "portal" && falloPortal) recargarPortal();
      ver(cual === "portal" ? "portal" : "registro");
    },
    registrar: (op) => motor.registrar({ tipo: String(op?.tipo), datos: Object(op?.datos) }),
    corregir: (id, datos) => motor.corregir(String(id), Object(datos)),
    descartar: (id) => motor.descartar(String(id)),
    sincronizar: () => motor.sincronizar(),
    abrirVersion: () => abrirVersion(),
  };
  atender("index.html", acciones);
  atender("version.html", accionesVersion);
}

/** Cada ventana solo puede pedir lo suyo. El portal no tiene puente, y esto lo asegura aunque algún día lo tuviera. */
function atender(pagina, acciones) {
  const propia = pathToFileURL(join(raiz, "renderer", pagina)).href;
  for (const [nombre, hacer] of Object.entries(acciones)) {
    ipcMain.handle(nombre, (evento, ...args) => {
      if (evento.senderFrame?.url !== propia) throw new Error("origen");
      return hacer(...args);
    });
  }
}

function preparar() {
  mkdirSync(app.getPath("userData"), { recursive: true });
  base = new Base(join(app.getPath("userData"), "escritorio.db"), llavero);
  const ses = session.fromPartition("persist:portal");
  const permitidos = new Set(["media", "notifications", "fullscreen", "clipboard-sanitized-write", "geolocation", "display-capture"]);
  ses.setPermissionRequestHandler((web, permiso, responder) => responder(permitidos.has(permiso) && new URL(web.getURL()).origin === portal));
  // Chromium tarda hasta medio minuto en escribir las cookies: si se va la luz antes, la sesión renovada se perdería.
  let espera;
  ses.cookies.on("changed", () => {
    clearTimeout(espera);
    espera = setTimeout(() => void ses.cookies.flushStore().catch(() => {}), 500);
  });
  motor = new Motor({ base, pedir: (ruta, opciones) => pedir(ses, ruta, opciones), avisar: () => void contar(), dias: DIAS_SIN_CONEXION });
  return ses;
}

async function abrir(ses) {
  Menu.setApplicationMenu(process.platform === "darwin" ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }]) : null);
  // Empaquetada el icono va dentro del programa; en desarrollo, el Dock mostraría el de Electron.
  if (!app.isPackaged) app.dock?.setIcon(join(raiz, "recursos", "icon-mac.png"));
  ventana = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 760,
    minHeight: 560,
    show: false,
    title: "Portal GlobalEffect",
    icon: join(raiz, "recursos", "icon.png"),
    backgroundColor: "#ffffff",
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#ffffff", symbolColor: "#171A1D", height: BARRA },
    webPreferences: { preload: join(raiz, "preload", "index.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  ventana.webContents.on("will-navigate", (evento) => evento.preventDefault());
  ventana.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  ventana.on("resize", colocar);
  ventana.on("focus", () => void motor.sincronizar());
  ventana.on("closed", () => (ventana = null));
  puente();
  await ventana.loadFile(join(raiz, "renderer", "index.html"));
  ventana.show();
  crearVista(ses);
  ver("portal");
  void motor.sincronizar();
  vigilarVersiones({ raiz, avisar: () => void contar(), ventana: () => (ventana && !ventana.isDestroyed() ? ventana : null) });
}

/** Lo que corre la compilación en un Windows de verdad: cifra, guarda, relee y carga la pantalla. */
async function probarArranque() {
  const salida = process.argv.find((a) => a.startsWith("--salida="))?.slice(9) ?? join(app.getPath("temp"), "ge-prueba.json");
  const r = { version: app.getVersion(), sistema: `${process.platform} ${process.getSystemVersion()}` };
  try {
    preparar();
    const persona = "00000000-0000-4000-8000-000000000000";
    await base.guardarCopia({ usuario: { id: persona }, secreto: "ñandú" }, "v", Date.now());
    base.cerrar();
    base = new Base(join(app.getPath("userData"), "escritorio.db"), llavero);
    r.cifrado = (await base.copia(persona)).secreto === "ñandú";
    const v = new BrowserWindow({ show: false, webPreferences: { preload: join(raiz, "preload", "index.cjs"), contextIsolation: true, sandbox: true } });
    await v.loadFile(join(raiz, "renderer", "index.html"));
    r.pantalla = await v.webContents.executeJavaScript("Boolean(window.escritorio && document.querySelector('#acciones button'))");
    r.sinNode = await v.webContents.executeJavaScript("typeof require === 'undefined' && typeof process === 'undefined'");
    r.ok = r.cifrado && r.pantalla && r.sinNode;
  } catch (error) {
    r.error = String(error?.stack ?? error);
  }
  writeFileSync(salida, JSON.stringify(r, null, 2));
  app.exit(r.ok ? 0 : 1);
}

if (prueba) void app.whenReady().then(probarArranque);
else if (!app.requestSingleInstanceLock()) app.quit();
else {
  // En desarrollo no se registra: dejaría el enlace apuntando a Electron en vez de a la app instalada.
  if (app.isPackaged) app.setAsDefaultProtocolClient(PROTOCOLO);
  // Windows entrega el enlace abriendo la app otra vez; Mac, con su propio aviso.
  app.on("second-instance", (_e, argumentos) => volverDeGoogle(argumentos.find((a) => a.startsWith(`${PROTOCOLO}:`)) ?? ""));
  app.on("open-url", (evento, url) => {
    evento.preventDefault();
    volverDeGoogle(url);
  });
  app.on("window-all-closed", () => app.quit());
  // Al cerrar no hay que esperar a la red: lo pendiente ya está en disco y sube la próxima vez.
  void app.whenReady().then(() => abrir(preparar()));
}

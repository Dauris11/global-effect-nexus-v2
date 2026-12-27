import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, Notification, powerMonitor, safeStorage, session, shell, Tray, WebContentsView } from "electron";

import { DIAS_SIN_CONEXION, PORTAL, PROTOCOLO } from "../config.mjs";
import { abrirVersion, accionesVersion, alVolver, asomarVersion, buscarVersion, versionNueva, vigilarVersiones } from "./actualizar.mjs";
import { Avisos } from "./avisos.mjs";
import { Base } from "./base.mjs";
import { accionesPantalla, prepararCompartir } from "./compartir.mjs";
import { crearEntrada } from "./google.mjs";
import { crearLlavero } from "./llavero-mac.mjs";
import { colocarVentana, crearMenu, lugarGuardado } from "./menu.mjs";
import { Motor } from "./motor.mjs";
import { Sesion } from "./sesion-mac.mjs";
import { elegirIdioma, t } from "./textos.mjs";
import { abrirVentana, fuera, prepararWeb } from "./web.mjs";

/**
 * La ventana: el portal de siempre y, detrás, la pantalla de registro que funciona sin internet.
 *
 * El portal va en su propia vista, sin puente con el sistema: aunque una página se comportara mal, no llega a los datos
 * de la PC. La app no pide contraseña: se entra en el portal y la sincronización usa esa misma sesión.
 */

const raiz = fileURLToPath(new URL("..", import.meta.url));
const BARRA = 44;
const AVISO = 52;
const ICONO = join(raiz, "recursos", "icon.png");
const mac = process.platform === "darwin";
/** Solo en desarrollo: en el instalador nadie puede mandar la app a otro sitio con una variable. */
const portal = new URL((!app.isPackaged && process.env.GE_PORTAL) || PORTAL).origin;
const prueba = process.argv.includes("--prueba-arranque");

if (!app.isPackaged && process.env.GE_DATOS) app.setPath("userData", process.env.GE_DATOS);
if (prueba) app.setPath("userData", join(app.getPath("temp"), `ge-prueba-${process.pid}`));
app.setAppUserModelId("do.globaleffect.portal");

/** La app no enseña la portada: abre en el acceso, que lleva a Inicio a quien ya tiene sesión. */
const ENTRADA = `${portal}/login`;
const google = crearEntrada(portal);

/** El portal elige su tema (claro, oscuro o el del equipo) en la página: se lo cuenta a la app para que la barra vaya igual. */
const VIGILAR_TEMA = `(() => {
  const m = document.createElement("meta"); m.name = "theme-color";
  const poner = () => { const c = document.documentElement.classList.contains("dark") ? "#111111" : "#ffffff"; if (m.content !== c) m.content = c; if (document.head.firstChild !== m) document.head.prepend(m); };
  poner(); new MutationObserver(poner).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
})()`;
const COLORES = { claro: { color: "#ffffff", symbolColor: "#171A1D" }, oscuro: { color: "#111111", symbolColor: "#ececec" } };

let ventana = null;
let vista = null;
let motor = null;
let avisos = null;
let ses = null;
let bandeja = null;
let oscuro = false;
/** Se está saliendo de verdad: cerrar la ventana ya no la esconde. */
let saliendo = false;
/** Se cierra o se esconde: no se pregunta por lo que quedó sin guardar. */
let cerrando = false;
/** La sesión dura más que la app («Confiar en este dispositivo»). Si no, cerrar la ventana tiene que cerrarla. */
let sesionDura = false;
let enPortal = true;
let aviso = false;

/** Una clave fija solo sirve para las pruebas: así no tocan el Llavero de quien las corre. */
const fija = (!app.isPackaged && process.env.GE_CLAVE && Buffer.from(process.env.GE_CLAVE, "base64")) || null;
if (mac) app.commandLine.appendSwitch("use-mock-keychain");
let sesion = null;

const llavero = mac ? crearLlavero({ fija }) : {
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

/** Registros sin internet que el portal devolvió, según la última cuenta; -1 mientras arranca, que no son noticia. */
let rechazados = -1;

async function contar() {
  if (!ventana || ventana.isDestroyed() || !motor) return;
  const estado = await motor.estado().catch((error) => {
    console.error("[estado]", error);
    return null;
  });
  if (!estado || ventana.isDestroyed()) return;
  // Lo que el portal no aceptó no sube solo: si nadie mira esa pestaña, se quedaría ahí.
  if (estado.cuenta.atencion > rechazados && rechazados >= 0 && (enPortal || !ventana.isFocused())) {
    notificar(t.rechazado(estado.cuenta.atencion), () => {
      mostrar();
      ver("registro");
    });
  }
  if (estado.conexion !== "comprobando") rechazados = estado.cuenta.atencion;
  // Quien no lleva contabilidad usa la app solo como portal: en su menú tampoco sale «Contabilidad sin internet».
  const registrar = Menu.getApplicationMenu()?.getMenuItemById("registrar");
  if (registrar) registrar.visible = registrar.enabled = estado.conexion !== "sin_permiso";
  // Volvió la red: el portal se carga detrás, sin sacar a nadie de lo que está registrando.
  if (falloPortal && !cerrando && !["sin_conexion", "comprobando"].includes(estado.conexion)) recargarPortal();
  // Sin red, el portal deja de responder: se avisa encima de él, sin taparle a nadie lo que está escribiendo.
  const debe = enPortal && estado.conexion === "sin_conexion";
  if (debe !== aviso) {
    aviso = debe;
    colocar();
  }
  ventana.webContents.send("estado", { ...estado, vista: enPortal ? "portal" : "registro", version: versionNueva().fase, oscuro });
}

function crearVista() {
  vista = new WebContentsView({ webPreferences: { session: ses, contextIsolation: true, sandbox: true, nodeIntegration: false } });
  const web = vista.webContents;
  prepararWeb(web, { portal, google, icono: ICONO, cerrando: () => cerrando });
  web.on("did-fail-load", (_e, codigo, _d, _url, principal) => {
    // -3 es una navegación cancelada por otra, no un fallo.
    if (principal && codigo !== -3) {
      falloPortal = true;
      ver("registro");
      void motor.sincronizar();
    }
  });
  const alDia = () => {
    void motor.sincronizar();
    void avisos.mirar();
  };
  web.on("did-finish-load", () => {
    alDia();
    void web.executeJavaScript(VIGILAR_TEMA).catch(() => {});
  });
  web.on("did-navigate-in-page", alDia);
  web.on("did-change-theme-color", (_e, color) => ponerTema(color));
  web.on("found-in-page", (_e, r) => ventana?.webContents.send("hallado", { n: r.activeMatchOrdinal, de: r.matches }));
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
  mostrar();
  const destino = vista && google.vuelta(enlace);
  if (!destino) return;
  ver("portal");
  void vista.webContents.loadURL(destino).catch(() => {});
}

async function pedir(ses, ruta, { metodo = "GET", cabeceras = {}, cuerpo, bytes } = {}) {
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
      ...((cuerpo || bytes) && { "content-type": bytes ? "application/octet-stream" : "application/json" }),
    },
    body: bytes ?? (cuerpo && JSON.stringify(cuerpo)),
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
    registrar: (op) => motor.registrar({ tipo: String(op?.tipo), datos: Object(op?.datos), foto: op?.foto }),
    corregir: (id, datos, foto) => motor.corregir(String(id), Object(datos), foto),
    descartar: (id) => motor.descartar(String(id)),
    sincronizar: () => motor.sincronizar(),
    completa: () => irA("/contabilidad"),
    abrirVersion: () => abrirVersion(),
    buscar: (texto, sigue, adelante) => (texto ? void vista.webContents.findInPage(String(texto), { forward: adelante !== false, findNext: !sigue }) : vista.webContents.stopFindInPage("clearSelection")),
    menu: () => Menu.getApplicationMenu()?.popup({ window: ventana, x: 8, y: BARRA }),
  };
  atender("index.html", acciones);
  atender("version.html", accionesVersion);
  atender("pantalla.html", accionesPantalla);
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

async function preparar() {
  mkdirSync(app.getPath("userData"), { recursive: true });
  base = new Base(join(app.getPath("userData"), "escritorio.db"), llavero);
  if (mac) base.soltarViejas(llavero.esVieja);
  ses = session.fromPartition("persist:portal");
  const permitidos = new Set(["media", "notifications", "fullscreen", "clipboard-sanitized-write", "geolocation", "display-capture"]);
  ses.setPermissionRequestHandler((web, permiso, responder) => responder(permitidos.has(permiso) && new URL(web.getURL()).origin === portal));
  // Chromium tarda hasta medio minuto en escribir las cookies: si se va la luz antes, la sesión renovada se perdería.
  let espera;
  if (mac) {
    sesion = new Sesion({ cookies: ses.cookies, portal, archivo: join(app.getPath("userData"), "sesion.bin"), llavero });
    await sesion.restaurar();
    setInterval(() => sesion.caducar(), 60_000).unref();
    powerMonitor.on("resume", () => sesion.caducar());
  }
  ses.cookies.on("changed", () => {
    void mirarSesion();
    if (mac) return;
    clearTimeout(espera);
    espera = setTimeout(() => void ses.cookies.flushStore().catch(() => {}), 500);
  });
  motor = new Motor({ base, pedir: (ruta, opciones) => pedir(ses, ruta, opciones), avisar: () => void contar(), dias: DIAS_SIN_CONEXION });
  avisos = new Avisos({ base, pedir: (ruta) => pedir(ses, ruta), mostrar: avisar, insignia });
}

async function mirarSesion() {
  if (sesion) return void (sesionDura = sesion.dura());
  const galletas = await ses.cookies.get({ url: portal }).catch(() => []);
  sesionDura = galletas.some((c) => /^sb-.+-auth-token/.test(c.name) && !c.session);
}

function ponerTema(color) {
  const nuevo = color === COLORES.oscuro.color;
  if (nuevo === oscuro) return;
  oscuro = nuevo;
  base.ponerAjuste("oscuro", oscuro ? "si" : "no");
  pintarMarco();
  void contar();
}

function pintarMarco() {
  if (!ventana) return;
  const c = oscuro ? COLORES.oscuro : COLORES.claro;
  ventana.setBackgroundColor(c.color);
  if (!mac) ventana.setTitleBarOverlay({ ...c, height: BARRA });
}

// ---- Avisos del sistema ----

/** Se guardan mientras están a la vista: si el recolector se los lleva, pulsarlos no hace nada. */
const vivas = new Set();

function notificar([titulo, cuerpo], alPulsar, alFallar) {
  if (!Notification.isSupported()) return alFallar?.();
  const n = new Notification({ title: titulo, body: cuerpo, ...(!mac && { icon: ICONO }) });
  vivas.add(n);
  const soltar = () => vivas.delete(n);
  n.on("click", () => {
    soltar();
    alPulsar?.();
  });
  n.on("failed", (_e, error) => {
    soltar();
    console.error("[aviso]", error);
    alFallar?.(error);
  });
  // En el centro de notificaciones siguen vivas después de cerrarse solas: solo se sueltan las más viejas.
  if (vivas.size > 20) vivas.delete(vivas.values().next().value);
  n.show();
  return n;
}

/** Un aviso de la campana, o cuántos llegaron si son muchos. Pulsarlo abre la app donde toca. */
function avisar(aviso) {
  const muchos = typeof aviso === "number";
  notificar(muchos ? t.muchos(aviso) : [aviso.titulo, aviso.mensaje], () => {
    mostrar();
    ver("portal");
    const destino = URL.parse((!muchos && aviso.enlace) || "/inicio", portal);
    if (destino?.origin === portal) void vista.webContents.loadURL(destino.href).catch(() => {});
    else if (destino) fuera(destino.href);
  });
  if (!mac && ventana && !ventana.isFocused()) ventana.flashFrame(true);
  // La campana del portal abierto se pone al día en el momento.
  void vista?.webContents.executeJavaScript('window.dispatchEvent(new Event("ge:aviso"))').catch(() => {});
}

function insignia(n) {
  if (mac) return app.dock?.setBadge(n ? (n > 99 ? "99+" : String(n)) : "");
  const imagen = n ? nativeImage.createFromPath(join(raiz, "recursos", "insignia", `${Math.min(n, 10)}.png`)) : null;
  ventana?.setOverlayIcon(imagen, n ? String(n) : "");
}

function probarAvisos() {
  const falla = async () => {
    const { response } = await dialog.showMessageBox(ventana, { type: "warning", message: t.noAvisa, buttons: [t.ajustes, t.aceptar], defaultId: 0, cancelId: 1 });
    if (response === 0) void shell.openExternal(mac ? "x-apple.systempreferences:com.apple.Notifications-Settings.extension" : "ms-settings:notifications");
  };
  notificar(t.prueba, mostrar, () => void falla());
}

// ---- Ventana ----

function mostrar() {
  if (!ventana) return;
  if (ventana.isMinimized()) ventana.restore();
  if (cerrando) {
    cerrando = false;
    recargarPortal();
  }
  ventana.show();
  ventana.focus();
  asomarVersion();
}

const segundoPlano = () => base.ajuste("segundoPlano") !== "no";

/** Cerrar la ventana deja la app avisando, salvo que haya una versión por instalar o la sesión deba terminar aquí. */
function alCerrar(evento) {
  guardarLugar();
  if (saliendo) return;
  if (!segundoPlano() || !sesionDura || versionNueva().fase === "lista") return void app.quit();
  evento.preventDefault();
  cerrando = true;
  // Se descarga la página: una reunión no puede seguir con el micrófono abierto en una ventana que no se ve.
  void vista.webContents.loadURL("about:blank").catch(() => {});
  if (ventana.isFullScreen()) {
    ventana.once("leave-full-screen", () => ventana?.hide());
    ventana.setFullScreen(false);
  } else ventana.hide();
  if (mac) return;
  if (!bandeja) {
    bandeja = new Tray(join(raiz, "recursos", "icono.ico"));
    bandeja.setToolTip("Portal GlobalEffect");
    bandeja.setContextMenu(Menu.buildFromTemplate([{ label: t.abrir, click: mostrar }, { type: "separator" }, { label: t.salir, click: () => app.quit() }]));
    bandeja.on("click", mostrar);
  }
  if (base.ajuste("avisoFondo")) return;
  base.ponerAjuste("avisoFondo", "si");
  notificar(t.fondo, mostrar);
}

function guardarLugar() {
  if (!ventana || ventana.isFullScreen()) return;
  base.ponerAjuste("ventana", JSON.stringify({ ...ventana.getNormalBounds(), maximizada: ventana.isMaximized() }));
}

/** La página sobre la que actúa el menú: la de la ventana que está delante. */
function delante() {
  const w = BrowserWindow.getFocusedWindow();
  if (w && w !== ventana && w.webContents.session === ses) return { w, web: w.webContents };
  return { w: ventana, web: enPortal ? vista?.webContents : ventana?.webContents };
}

function irA(ruta) {
  mostrar();
  ver("portal");
  void vista.webContents.loadURL(portal + ruta).catch(() => {});
}

function ponerMenu() {
  const ir = (ruta) => () => irA(ruta);
  // Con la ventana cerrada (en Mac el menú sigue arriba) las órdenes sobre la página no tienen a quién ir.
  const enPagina = (hacer) => () => {
    const d = delante();
    if (d.web && d.w?.isVisible()) return hacer(d.web, d.w);
  };
  const nueva = () => {
    const actual = delante().web?.getURL() ?? "";
    abrirVentana({ portal, google, icono: ICONO, sesion: ses }, actual.startsWith(portal) ? actual : ENTRADA);
  };
  Menu.setApplicationMenu(crearMenu({
    segundoPlano,
    ponerSegundoPlano: (si) => base.ponerAjuste("segundoPlano", si ? "si" : "no"),
    alIniciar: () => app.getLoginItemSettings({ args: ["--oculta"] }).openAtLogin,
    ponerAlIniciar: (si) => app.isPackaged && app.setLoginItemSettings({ openAtLogin: si, args: ["--oculta"] }),
    buscarVersion: () => void buscarVersion(),
    nuevaVentana: nueva,
    imprimir: enPagina((web) => web.print()),
    guardarPdf: enPagina(async (web, w) => {
      const { filePath } = await dialog.showSaveDialog(w, { defaultPath: `${web.getTitle().replace(/[\\/:*?"<>|]+/g, " ").trim() || "Portal"}.pdf`, filters: [{ name: "PDF", extensions: ["pdf"] }] });
      if (!filePath) return;
      try {
        writeFileSync(filePath, await web.printToPDF({ printBackground: true, preferCSSPageSize: true }));
        descargado(filePath);
      } catch (error) {
        dialog.showErrorBox("Portal GlobalEffect", String(error?.message ?? error));
      }
    }),
    cerrar: () => BrowserWindow.getFocusedWindow()?.close(),
    buscar: () => {
      if (!enPortal || BrowserWindow.getFocusedWindow() !== ventana) return;
      ventana.webContents.focus();
      ventana.webContents.send("buscar");
    },
    inicio: ir("/inicio"),
    registrar: () => {
      mostrar();
      ver("registro");
    },
    atras: enPagina((web) => web.navigationHistory.goBack()),
    adelante: enPagina((web) => web.navigationHistory.goForward()),
    recargar: enPagina((web) => (web === vista.webContents && falloPortal ? recargarPortal() : web === ventana.webContents ? motor.sincronizar() : web.reload())),
    zoom: (n) => enPagina((web) => web.setZoomLevel(n ? Math.max(-3, Math.min(4, web.getZoomLevel() + n * 0.5)) : 0))(),
    apariencia: ir("/configuracion/apariencia"),
    colocar: (donde) => enPagina((_web, w) => colocarVentana(w, donde))(),
    encima: (si) => BrowserWindow.getAllWindows().forEach((w) => w.setAlwaysOnTop(si)),
    probarAvisos,
    enNavegador: () => {
      const url = delante().web?.getURL() ?? "";
      fuera(url.startsWith(portal) ? url : portal);
    },
  }));
  const accesos = [[t.nuevaVentana, nueva, "nueva"]];
  if (mac) app.dock?.setMenu(Menu.buildFromTemplate(accesos.map(([label, click]) => ({ label, click }))));
  else if (app.isPackaged) app.setUserTasks(accesos.map(([title, , ir]) => ({ title, description: title, program: process.execPath, arguments: `--ir=${ir}`, iconPath: process.execPath, iconIndex: 0 })));
  accesosDirectos = Object.fromEntries(accesos.map(([, hacer, ir]) => [ir, hacer]));
}
let accesosDirectos = {};

function descargado(ruta) {
  notificar([t.descarga, basename(ruta)], () => shell.showItemInFolder(ruta));
}

async function abrir() {
  await preparar();
  await mirarSesion();
  oscuro = base.ajuste("oscuro") === "si";
  const { maximizada, ...lugar } = lugarGuardado(base.ajuste("ventana"));
  app.setAboutPanelOptions({ applicationName: "Portal GlobalEffect", applicationVersion: app.getVersion(), version: "", copyright: "Fundación Global Effect · La Vega", iconPath: ICONO });
  // Empaquetada el icono va dentro del programa; en desarrollo, el Dock mostraría el de Electron.
  if (!app.isPackaged) app.dock?.setIcon(join(raiz, "recursos", "icon-mac.png"));
  ventana = new BrowserWindow({
    width: 1280,
    height: 820,
    ...lugar,
    minWidth: 760,
    minHeight: 560,
    show: false,
    title: "Portal GlobalEffect",
    icon: ICONO,
    backgroundColor: COLORES[oscuro ? "oscuro" : "claro"].color,
    titleBarStyle: "hidden",
    titleBarOverlay: { ...COLORES[oscuro ? "oscuro" : "claro"], height: BARRA },
    webPreferences: { preload: join(raiz, "preload", "index.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  ventana.webContents.on("will-navigate", (evento) => evento.preventDefault());
  ventana.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  ventana.on("resize", colocar);
  ventana.on("focus", () => {
    if (!mac) ventana.flashFrame(false);
    void motor.sincronizar();
    void avisos.mirar();
    alVolver();
  });
  ventana.on("close", alCerrar);
  ventana.on("closed", () => (ventana = null));
  prepararCompartir(ses, { raiz, portal, padre: () => ventana });
  ses.on("will-download", (_e, descarga) => {
    descarga.on("updated", () => ventana?.setProgressBar(descarga.getTotalBytes() ? descarga.getReceivedBytes() / descarga.getTotalBytes() : 2));
    descarga.once("done", (_ev, como) => {
      ventana?.setProgressBar(-1);
      if (como === "completed") descargado(descarga.getSavePath());
    });
  });
  // Mac corrige en el idioma del sistema; en Windows hay que decirle los dos del portal.
  if (!mac) ses.setSpellCheckerLanguages(["es", "en-US"].filter((i) => ses.availableSpellCheckerLanguages.includes(i)));
  puente();
  await ventana.loadFile(join(raiz, "renderer", "index.html"));
  elegirIdioma(await ventana.webContents.executeJavaScript("navigator.language"));
  ponerMenu();
  if (maximizada) ventana.maximize();
  // Al encender el equipo se queda avisando, sin ponerse delante.
  if (process.argv.includes("--oculta")) ventana.minimize();
  else ventana.show();
  crearVista();
  ver("portal");
  void motor.sincronizar();
  setInterval(() => void avisos.mirar(), 60_000);
  powerMonitor.on("resume", () => {
    void motor.sincronizar();
    void avisos.mirar();
    alVolver();
  });
  vigilarVersiones({ raiz, oscuro: () => oscuro, avisar: () => void contar(), ventana: () => (ventana && !ventana.isDestroyed() ? ventana : null) });
}

/** Lo que corre la compilación en un Windows de verdad: cifra, guarda, relee y carga la pantalla. */
async function probarArranque() {
  const salida = process.argv.find((a) => a.startsWith("--salida="))?.slice(9) ?? join(app.getPath("temp"), "ge-prueba.json");
  const r = { version: app.getVersion(), sistema: `${process.platform} ${process.getSystemVersion()}` };
  try {
    await preparar();
    const persona = "00000000-0000-4000-8000-000000000000";
    await base.guardarCopia({ usuario: { id: persona }, secreto: "ñandú" }, "v", Date.now());
    base.cerrar();
    base = new Base(join(app.getPath("userData"), "escritorio.db"), llavero);
    r.cifrado = (await base.copia(persona)).secreto === "ñandú";
    const v = new BrowserWindow({ show: false, webPreferences: { preload: join(raiz, "preload", "index.cjs"), contextIsolation: true, sandbox: true } });
    await v.loadFile(join(raiz, "renderer", "index.html"));
    r.pantalla = await v.webContents.executeJavaScript("Boolean(window.escritorio && document.querySelector('#acciones button'))");
    r.sinNode = await v.webContents.executeJavaScript("typeof require === 'undefined' && typeof process === 'undefined'");
    // Windows solo enseña avisos de una app con su acceso directo en el menú Inicio: aquí se ve si quedó bien instalada.
    r.aviso = await new Promise((listo) => {
      const n = notificar(["Prueba", "Prueba"], null, (error) => listo(`falla: ${error ?? "no disponible"}`));
      n?.once("show", () => listo("sale"));
      setTimeout(() => listo("sin respuesta"), 8000);
    });
    r.ok = r.cifrado && r.pantalla && r.sinNode && (mac || !r.aviso.startsWith("falla"));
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
  app.on("second-instance", (_e, argumentos) => {
    const ir = accesosDirectos[argumentos.find((a) => a.startsWith("--ir="))?.slice(5)];
    if (ir) return ir();
    volverDeGoogle(argumentos.find((a) => a.startsWith(`${PROTOCOLO}:`)) ?? "");
  });
  app.on("activate", mostrar);
  app.on("before-quit", () => (saliendo = cerrando = true));
  app.on("open-url", (evento, url) => {
    evento.preventDefault();
    volverDeGoogle(url);
  });
  app.on("window-all-closed", () => app.quit());
  // Al cerrar no hay que esperar a la red: lo pendiente ya está en disco y sube la próxima vez.
  void app.whenReady().then(() => abrir());
}

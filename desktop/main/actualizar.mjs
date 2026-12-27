import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { app, BrowserWindow, dialog, session, shell } from "electron";
import electronUpdater from "electron-updater";

import { VERSIONES } from "../config.mjs";
import { t } from "./textos.mjs";
import { appDe, bajar, cambiarAlCerrar, sacar, sePuedeCambiar } from "./version-mac.mjs";

/**
 * Versiones nuevas, de principio a fin dentro de la app. El portal no pasa por aquí: se abre en vivo y siempre está al día;
 * esto es solo el programa.
 *
 * Al encontrar una versión se baja y sale la ventana con el avance. Nunca se reinicia sin que la persona lo pida: si la
 * cierra, queda el botón de la barra y se instala al cerrar la app. Lo guardado en la PC no se toca en ningún caso.
 */
const CADA = 30 * 60_000;
const REINTENTO = 5 * 60_000;
/** Al volver a la app se mira también, pero no en cada cambio de ventana. */
const DESCANSO = 10 * 60_000;
/** Huella pública del certificado de la app de Mac (la misma `HUELLA` del flujo de publicación). Otra firma no se instala. */
const CERTIFICADO = "9066c608b06715139725835df46f2e075aad0374";
const ID = "do.globaleffect.portal";
/** Lo usa la prueba de GitHub para aceptar sin nadie delante. */
const solo = process.argv.includes("--actualizar-solo");

/** `fase`: null, bajando, preparando, lista, manual (hay que arrastrarla), instalando o error. */
let estado = { fase: null, version: null, avance: 0 };
let opciones = null;
let hoja = null;
let vista = null;
let instalador = null;
let trabajando = false;
let ultima = 0;

function poner(cambio) {
  const antes = estado.fase;
  estado = { ...estado, ...cambio };
  if (hoja && !hoja.isDestroyed()) hoja.webContents.send("version", estado);
  opciones.ventana()?.setProgressBar(estado.fase === "bajando" ? estado.avance / 100 : -1);
  if (estado.fase !== antes) opciones.avisar();
  if (solo && estado.fase === "lista") instalar();
}

export const versionNueva = () => estado;

export function vigilarVersiones(o) {
  opciones = o;
  if (!app.isPackaged) return;
  instalador = process.platform === "darwin" ? enMac() : enWindows();
  const vuelta = async () => setTimeout(vuelta, (await mirar()) === false ? REINTENTO : CADA);
  void vuelta();
}

/** Quien vuelve a la app, o despierta el equipo, no espera a la próxima vuelta del reloj. */
export function alVolver() {
  if (instalador && Date.now() - ultima > DESCANSO) void mirar();
}

async function mirar() {
  if (trabajando || ["lista", "manual", "instalando"].includes(estado.fase)) return;
  trabajando = true;
  ultima = Date.now();
  try {
    await instalador.mirar();
  } catch (error) {
    console.error("[versión]", error?.message);
    // Sin internet y sin nada empezado no hay de qué avisar: se vuelve a mirar más tarde.
    if (estado.fase) poner({ fase: "error" });
    return false;
  } finally {
    trabajando = false;
  }
}

function encontrada(version) {
  poner({ fase: "bajando", version, avance: 0 });
  asomarVersion();
}

/** Una vez por versión y por arranque: quien la cerró ya sabe dónde está. Con la app en segundo plano espera a que vuelva. */
export function asomarVersion() {
  if (!estado.fase || vista === estado.version || !opciones.ventana()?.isVisible()) return;
  vista = estado.version;
  abrirVersion();
}

/** Desde el menú: aquí sí se contesta aunque no haya nada nuevo. */
export async function buscarVersion() {
  if (estado.fase) return abrirVersion();
  const bien = app.isPackaged ? await mirar() : true;
  if (estado.fase) return;
  const w = opciones?.ventana();
  await dialog.showMessageBox(...(w ? [w] : []), { type: "info", message: bien === false ? t.sinRed : t.alDia(app.getVersion()), buttons: [t.aceptar] });
}

/** Va en ventana propia: el portal es una vista que tapa la pantalla de la app. */
export function abrirVersion() {
  const padre = opciones.ventana();
  if (!padre) return;
  if (hoja && !hoja.isDestroyed()) return hoja.focus();
  hoja = new BrowserWindow({
    parent: padre,
    width: 420,
    height: 380,
    show: false,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    backgroundColor: "#ffffff",
    webPreferences: { preload: join(opciones.raiz, "preload", "version.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  const b = padre.getBounds();
  hoja.setPosition(Math.round(b.x + (b.width - 420) / 2), Math.round(b.y + (b.height - 380) / 2));
  hoja.webContents.on("will-navigate", (evento) => evento.preventDefault());
  hoja.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  hoja.once("ready-to-show", () => hoja?.show());
  hoja.on("closed", () => (hoja = null));
  void hoja.loadFile(join(opciones.raiz, "renderer", "version.html"));
}

export const accionesVersion = {
  "version:estado": () => ({ ...estado, oscuro: opciones.oscuro(), actual: app.getVersion() }),
  "version:cerrar": () => hoja?.close(),
  "version:instalar": () => instalar(),
  "version:reintentar": () => void mirar(),
};

function instalar() {
  if (estado.fase !== "lista" && estado.fase !== "manual") return;
  const manual = estado.fase === "manual";
  if (!manual) poner({ fase: "instalando" });
  instalador.instalar(manual);
}

function enWindows() {
  const { autoUpdater } = electronUpdater;
  autoUpdater.logger = null;
  autoUpdater.on("error", (error) => console.error("[versión]", error?.message));
  autoUpdater.on("update-available", ({ version }) => encontrada(version));
  autoUpdater.on("download-progress", ({ percent }) => poner({ avance: Math.floor(percent) }));
  autoUpdater.on("update-downloaded", ({ version }) => poner({ fase: "lista", version, avance: 100 }));
  return {
    // Comprueba la huella y, si nadie pulsa el botón, instala al cerrar.
    mirar: async () => void (await (await autoUpdater.checkForUpdates())?.downloadPromise),
    instalar: () => autoUpdater.quitAndInstall(true, true),
  };
}

function enMac() {
  const destino = appDe(app.getPath("exe"));
  const carpeta = join(app.getPath("userData"), "version");
  // Sesión en memoria: las cookies del portal no pintan nada al hablar con GitHub.
  const red = session.fromPartition("version");
  const pedir = (url, o) => red.fetch(url, { cache: "no-store", ...o });
  let nueva = null;
  let dmg = null;
  let reabrir = false;
  /** Si ya se intentó cambiar y se sigue en la vieja, macOS no lo permite en este equipo: se pasa al instalador. */
  const intento = join(carpeta, "intentada");
  // Al cerrar se cambia aunque no se haya pulsado el botón, como en Windows.
  app.on("will-quit", () => {
    if (!nueva) return;
    writeFileSync(intento, estado.version);
    cambiarAlCerrar({ pid: process.pid, nueva, destino, abrir: reabrir });
  });

  return {
    async mirar() {
      const r = await pedir(`${VERSIONES}/latest/download/mac.json`, { signal: AbortSignal.timeout(20_000) });
      if (!r.ok) return;
      const { version, [process.arch]: huellas } = await r.json();
      if (!/^\d+\.\d+\.\d+$/.test(version) || !huellas) return;
      if (!esMayor(version, app.getVersion())) return rmSync(carpeta, { recursive: true, force: true });
      encontrada(version);
      const traer = (tipo) => {
        const archivo = `Portal-GlobalEffect-Mac-${process.arch}.${tipo}`;
        // De su publicación concreta y no de «la última»: podría salir otra a mitad de la descarga.
        return bajar({ pedir, url: `${VERSIONES}/download/v${version}/${archivo}`, archivo: join(carpeta, version, archivo), sha512: huellas[tipo], avance: (avance) => avance !== estado.avance && poner({ avance }) });
      };
      const fallo = existsSync(intento) && readFileSync(intento, "utf8") === version;
      if (!fallo && sePuedeCambiar(destino)) {
        const zip = await traer("zip");
        poner({ fase: "preparando" });
        nueva = await sacar({ zip, carpeta: join(carpeta, "lista"), id: ID, version, certificado: CERTIFICADO });
        return poner({ fase: "lista" });
      }
      dmg = await traer("dmg");
      poner({ fase: "manual" });
    },
    async instalar(manual) {
      reabrir = true;
      // Hay que cerrarla para poder reemplazarla.
      if (manual && (await shell.openPath(dmg))) return poner({ fase: "error" });
      app.quit();
    },
  };
}

export function esMayor(a, b) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  const i = x.findIndex((n, j) => n !== y[j]);
  return i >= 0 && x[i] > y[i];
}

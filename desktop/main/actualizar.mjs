import { app, dialog, net, shell } from "electron";
import electronUpdater from "electron-updater";

import { DESCARGAS } from "../config.mjs";

/**
 * Versiones nuevas. El portal no pasa por aquí: la app lo abre en vivo y siempre está al día; esto es solo el programa.
 *
 * Windows baja la versión sola (comprueba su huella) y la instala al cerrar. En Mac, Apple solo deja hacerlo a una app
 * firmada con cuenta de pago, así que se avisa y se abre la descarga. Lo guardado en la PC no se toca en ningún caso.
 */

const CADA = 4 * 60 * 60_000;
const es = () => app.getLocale().startsWith("es");

export function vigilarVersiones(ventana) {
  if (!app.isPackaged) return;
  const mirar = process.platform === "darwin" ? enMac(ventana) : enWindows(ventana);
  // Sin internet no hay nada que hacer: se vuelve a mirar más tarde.
  const intentar = () => void mirar().catch((error) => console.error("[versión]", error?.message));
  intentar();
  setInterval(intentar, CADA);
}

/** Pregunta una vez por versión y por arranque. `true` si la persona acepta. */
function preguntador(ventana, textos) {
  let avisada = null;
  return async (version) => {
    const w = ventana();
    if (avisada === version || !w) return false;
    avisada = version;
    const [message, detail, si, no] = textos(version);
    const { response } = await dialog.showMessageBox(w, { type: "info", message, detail, buttons: [si, no], defaultId: 0, cancelId: 1 });
    return response === 0;
  };
}

function enWindows(ventana) {
  const { autoUpdater } = electronUpdater;
  const preguntar = preguntador(ventana, (v) => es()
    ? [`La versión ${v} está lista`, "Se instala sola al cerrar la app. Lo que tengas por subir se conserva.", "Reiniciar ahora", "Al cerrar"]
    : [`Version ${v} is ready`, "It installs when you close the app. Anything waiting to upload is kept.", "Restart now", "When I close"]);
  autoUpdater.logger = null;
  autoUpdater.on("error", (error) => console.error("[versión]", error?.message));
  autoUpdater.on("update-downloaded", async ({ version }) => {
    if (await preguntar(version)) autoUpdater.quitAndInstall(true, true);
  });
  return () => autoUpdater.checkForUpdates();
}

function enMac(ventana) {
  const preguntar = preguntador(ventana, (v) => es()
    ? [`Hay una versión nueva (${v})`, "Descárgala y arrástrala a Aplicaciones para reemplazar esta. Lo que tengas por subir se conserva.", "Descargar", "Después"]
    : [`A new version is available (${v})`, "Download it and drag it to Applications to replace this one. Anything waiting to upload is kept.", "Download", "Later"]);
  return async () => {
    // El .dmg puede salir más tarde que el de Windows: la versión de Mac se lee aparte y no de la publicación.
    const r = await net.fetch(`https://github.com/${DESCARGAS}/releases/latest/download/mac.txt`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return;
    const version = (await r.text()).trim();
    if (!/^\d+\.\d+\.\d+$/.test(version)) return;
    if (!esMayor(version, app.getVersion())) return;
    const archivo = `Portal-GlobalEffect-Mac-${process.arch}.dmg`;
    if (await preguntar(version)) await shell.openExternal(`https://github.com/${DESCARGAS}/releases/latest/download/${archivo}`);
  };
}

function esMayor(a, b) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  const i = x.findIndex((n, j) => n !== y[j]);
  return i >= 0 && x[i] > y[i];
}

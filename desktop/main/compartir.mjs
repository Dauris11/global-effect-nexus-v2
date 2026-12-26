import { join } from "node:path";
import { app, BrowserWindow, desktopCapturer } from "electron";

/**
 * Compartir la pantalla en una reunión. Electron no trae el selector de Chrome: sin esto, el botón de compartir falla. En
 * macOS 15 sale el del sistema; en Windows y en Mac anteriores, esta ventana con las pantallas y programas abiertos.
 */
let hoja = null;
let responder = null;
let fuentes = [];

function terminar(id) {
  const fuente = fuentes.find((f) => f.id === id);
  const r = responder;
  responder = null;
  fuentes = [];
  try {
    // Sin fuente es que se canceló: la página recibe un «no permitido», como en Chrome.
    r?.(fuente ? { video: fuente } : null);
  } catch {
    // La página pudo cerrarse mientras se elegía.
  }
  if (hoja && !hoja.isDestroyed()) hoja.close();
}

export function prepararCompartir(sesion, { raiz, portal, padre }) {
  sesion.setDisplayMediaRequestHandler(async (peticion, listo) => {
    if (peticion.securityOrigin && URL.parse(peticion.securityOrigin)?.origin !== portal) return listo(null);
    terminar(null);
    responder = listo;
    try {
      fuentes = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 320, height: 200 } });
    } catch {
      return terminar(null);
    }
    hoja = new BrowserWindow({ parent: padre() ?? undefined, modal: process.platform !== "darwin", width: 720, height: 540, show: false, frame: false, minimizable: false, maximizable: false, skipTaskbar: true, backgroundColor: "#ffffff", webPreferences: { preload: join(raiz, "preload", "pantalla.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    hoja.webContents.on("will-navigate", (evento) => evento.preventDefault());
    hoja.once("ready-to-show", () => hoja?.show());
    hoja.on("closed", () => {
      hoja = null;
      if (responder) terminar(null);
    });
    void hoja.loadFile(join(raiz, "renderer", "pantalla.html"));
  }, { useSystemPicker: app.isPackaged || !process.env.GE_SIN_SELECTOR });
}

export const accionesPantalla = {
  "pantalla:fuentes": () => fuentes.map((f) => ({ id: f.id, nombre: f.name, pantalla: f.id.startsWith("screen:"), imagen: f.thumbnail.isEmpty() ? null : f.thumbnail.toDataURL() })),
  "pantalla:elegir": (id) => terminar(id == null ? null : String(id)),
};

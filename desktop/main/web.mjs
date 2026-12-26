import { BrowserWindow, clipboard, dialog, Menu, shell } from "electron";

import { MARCA } from "../config.mjs";
import { t } from "./textos.mjs";

/**
 * Las reglas de toda página del portal, esté en la ventana principal o en otra: qué se abre dentro y qué fuera, el menú del
 * botón derecho (Electron no trae ninguno) y la pregunta antes de perder lo escrito.
 */

/** Lo que sale del portal se abre en el navegador o el correo; nunca dentro de la app ni con otro protocolo. */
export function fuera(url) {
  if (/^(https:\/\/|mailto:|tel:)/.test(url)) void shell.openExternal(url);
}

const AISLADA = { contextIsolation: true, sandbox: true, nodeIntegration: false };

export function prepararWeb(web, { portal, google, icono, cerrando = () => false }) {
  if (!web.getUserAgent().includes(MARCA)) web.setUserAgent(`${web.getUserAgent()} ${MARCA}`);
  const esPortal = (url) => URL.parse(url)?.origin === portal;

  web.on("will-navigate", (evento) => {
    if (esPortal(evento.url)) return;
    evento.preventDefault();
    fuera(google.salida(evento.url) ?? evento.url);
  });
  web.setWindowOpenHandler(({ url }) => {
    // `about:blank` y `blob:` son del propio portal: vistas para imprimir y archivos generados en la página.
    if (url && url !== "about:blank" && !esPortal(url)) {
      fuera(url);
      return { action: "deny" };
    }
    return { action: "allow", overrideBrowserWindowOptions: { ...opcionesVentana(icono), webPreferences: { ...AISLADA, plugins: true } } };
  });
  web.on("did-create-window", (w) => prepararWeb(w.webContents, { portal, google, icono }));

  web.on("will-prevent-unload", (evento) => {
    const [message, detail, si, no] = t.salirPagina;
    // Sin esto Electron cancela la salida en silencio y parece que los enlaces no funcionan.
    if (cerrando() || dialog.showMessageBoxSync(BrowserWindow.getFocusedWindow() ?? undefined, { type: "question", message, detail, buttons: [si, no], defaultId: 1, cancelId: 1 }) === 0) evento.preventDefault();
  });

  web.on("context-menu", (_e, p) => {
    const m = [];
    const grupo = (...items) => items.some(Boolean) && m.push(...(m.length ? [{ type: "separator" }] : []), ...items.filter(Boolean));
    if (p.misspelledWord) grupo(...p.dictionarySuggestions.slice(0, 5).map((s) => ({ label: s, click: () => web.replaceMisspelling(s) })), { label: t.aprender, click: () => web.session.addWordToSpellCheckerDictionary(p.misspelledWord) });
    if (p.linkURL) grupo(esPortal(p.linkURL) && { label: t.abrirEnlace, click: () => abrirVentana({ portal, google, icono, sesion: web.session }, p.linkURL) }, { label: t.copiarEnlace, click: () => clipboard.writeText(p.linkURL) });
    if (p.mediaType === "image") grupo({ label: t.copiarImagen, click: () => web.copyImageAt(p.x, p.y) }, { label: t.guardarImagen, click: () => web.downloadURL(p.srcURL) });
    if (p.isEditable) grupo({ label: t.cortar, role: "cut", enabled: p.editFlags.canCut }, { label: t.copiar, role: "copy", enabled: p.editFlags.canCopy }, { label: t.pegar, role: "paste", enabled: p.editFlags.canPaste }, { label: t.todo, role: "selectAll" });
    else if (p.selectionText.trim()) grupo({ label: t.copiar, role: "copy" });
    if (!m.length) grupo({ label: t.atras, enabled: web.navigationHistory.canGoBack(), click: () => web.navigationHistory.goBack() }, { label: t.adelante, enabled: web.navigationHistory.canGoForward(), click: () => web.navigationHistory.goForward() }, { label: t.recargar, click: () => web.reload() });
    Menu.buildFromTemplate(m).popup();
  });
}

const opcionesVentana = (icono) => ({ width: 1100, height: 760, minWidth: 480, minHeight: 400, icon: icono, title: "Portal GlobalEffect", autoHideMenuBar: true });

/** Otra ventana con el portal, en la misma sesión: para tener dos pantallas a la vista. */
export function abrirVentana({ portal, google, icono, sesion }, url) {
  const w = new BrowserWindow({ ...opcionesVentana(icono), webPreferences: { ...AISLADA, plugins: true, session: sesion } });
  prepararWeb(w.webContents, { portal, google, icono });
  void w.loadURL(url).catch(() => {});
  return w;
}

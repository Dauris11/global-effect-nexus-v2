import { app, Menu, screen } from "electron";

import { t } from "./textos.mjs";

/**
 * El menú: en Mac va arriba y en Windows sale del botón de la barra. Es el mismo, con los atajos de cada sistema.
 * `a` son las acciones de `index.mjs`; todas actúan sobre la ventana que esté delante.
 */
const mac = process.platform === "darwin";
/** macOS 15 ya reparte las ventanas en mitades desde su propio menú. */
const mitades = !mac || Number(process.getSystemVersion().split(".")[0]) < 15;

export function crearMenu(a) {
  const separador = { type: "separator" };
  const ajustes = [
    { label: t.segundoPlano, type: "checkbox", checked: a.segundoPlano(), click: (i) => a.ponerSegundoPlano(i.checked) },
    { label: t.alIniciar, type: "checkbox", checked: a.alIniciar(), click: (i) => a.ponerAlIniciar(i.checked) },
  ];
  const version = { label: t.buscarVersion, click: a.buscarVersion };
  const plantilla = [
    mac && {
      label: app.name,
      submenu: [
        { label: t.acerca, role: "about" }, version, separador, ...ajustes, separador,
        { label: t.servicios, role: "services" }, separador,
        { label: t.ocultar, role: "hide" }, { label: t.ocultarOtros, role: "hideOthers" }, { label: t.mostrarTodo, role: "unhide" }, separador,
        { label: t.salir, role: "quit" },
      ],
    },
    {
      label: t.archivo,
      submenu: [
        { label: t.nuevaVentana, accelerator: "CmdOrCtrl+N", click: a.nuevaVentana }, separador,
        { label: t.pdf, accelerator: "CmdOrCtrl+Shift+S", click: a.guardarPdf },
        { label: t.imprimir, accelerator: "CmdOrCtrl+P", click: a.imprimir }, separador,
        ...(mac ? [] : [...ajustes, separador]),
        { label: t.cerrar, accelerator: "CmdOrCtrl+W", click: a.cerrar },
        ...(mac ? [] : [{ label: t.salir, accelerator: "Ctrl+Q", click: () => app.quit() }]),
      ],
    },
    {
      label: t.edicion,
      submenu: [
        { label: t.deshacer, role: "undo" }, { label: t.rehacer, role: "redo" }, separador,
        { label: t.cortar, role: "cut" }, { label: t.copiar, role: "copy" }, { label: t.pegar, role: "paste" }, { label: t.pegarSinFormato, role: "pasteAndMatchStyle" }, { label: t.todo, role: "selectAll" }, separador,
        { label: t.buscar, accelerator: "CmdOrCtrl+F", click: a.buscar },
      ],
    },
    {
      label: t.ver,
      submenu: [
        { label: t.inicio, accelerator: "CmdOrCtrl+1", click: a.inicio },
        { id: "registrar", label: t.registrar, accelerator: "CmdOrCtrl+2", click: a.registrar }, separador,
        { label: t.atras, accelerator: mac ? "Cmd+[" : "Alt+Left", click: a.atras },
        { label: t.adelante, accelerator: mac ? "Cmd+]" : "Alt+Right", click: a.adelante },
        { label: t.recargar, accelerator: "CmdOrCtrl+R", click: a.recargar }, separador,
        { label: t.acercar, accelerator: "CmdOrCtrl+Plus", click: () => a.zoom(1) },
        // En muchos teclados «+» pide Mayús: con «=» funciona igual.
        { label: t.acercar, accelerator: "CmdOrCtrl+=", visible: false, acceleratorWorksWhenHidden: true, click: () => a.zoom(1) },
        { label: t.alejar, accelerator: "CmdOrCtrl+-", click: () => a.zoom(-1) },
        { label: t.tamano, accelerator: "CmdOrCtrl+0", click: () => a.zoom(0) }, separador,
        { label: t.apariencia, click: a.apariencia },
        { label: t.completa, role: "togglefullscreen" },
      ],
    },
    {
      label: t.ventana,
      ...(mac && { role: "windowMenu" }),
      submenu: [
        { label: t.minimizar, role: "minimize" },
        { label: t.maximizar, click: () => a.colocar("maximizar") }, separador,
        ...(mitades ? [
          { label: t.izquierda, accelerator: mac ? "Ctrl+Alt+Left" : undefined, click: () => a.colocar("izquierda") },
          { label: t.derecha, accelerator: mac ? "Ctrl+Alt+Right" : undefined, click: () => a.colocar("derecha") },
        ] : []),
        { label: t.centrar, click: () => a.colocar("centrar") }, separador,
        { label: t.encima, type: "checkbox", checked: false, click: (i) => a.encima(i.checked) },
        ...(mac ? [separador, { label: t.alFrente, role: "front" }] : []),
      ],
    },
    {
      label: t.ayuda,
      ...(mac && { role: "help" }),
      submenu: [
        { label: t.probar, click: a.probarAvisos }, { label: t.pagina, click: a.enNavegador },
        ...(mac ? [] : [separador, version, { label: t.acerca, role: "about" }]),
      ],
    },
  ];
  return Menu.buildFromTemplate(plantilla.filter(Boolean));
}

/** Coloca una ventana dentro de su propia pantalla. */
export function colocarVentana(w, donde) {
  if (w.isFullScreen()) return;
  if (donde === "maximizar") return w.isMaximized() ? w.unmaximize() : w.maximize();
  if (w.isMaximized()) w.unmaximize();
  if (donde === "centrar") return w.center();
  const { x, y, width, height } = screen.getDisplayMatching(w.getBounds()).workArea;
  const ancho = Math.max(Math.floor(width / 2), w.getMinimumSize()[0]);
  w.setBounds({ x: donde === "derecha" ? x + width - ancho : x, y, width: ancho, height });
}

/** Lo guardado de la última vez, si sigue cayendo en una pantalla conectada. */
export function lugarGuardado(texto) {
  try {
    const { x, y, width, height, maximizada } = JSON.parse(texto);
    if (![x, y, width, height].every(Number.isFinite)) return {};
    const a = screen.getDisplayMatching({ x, y, width, height }).workArea;
    // Tiene que verse un trozo de la barra, que es de donde se agarra.
    const seVe = x + width > a.x + 100 && x < a.x + a.width - 100 && y >= a.y - 10 && y < a.y + a.height - 60;
    return { ...(seVe && { x, y }), width: Math.min(width, a.width), height: Math.min(height, a.height), maximizada };
  } catch {
    return {};
  }
}

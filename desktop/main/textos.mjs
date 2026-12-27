/** Textos de los menús y avisos del sistema. Los de las pantallas están en `renderer/textos.mjs`. */
const es = {
  acerca: "Acerca de Portal GlobalEffect", buscarVersion: "Buscar actualizaciones…", alDia: (v) => `Tienes la última versión (${v}).`, sinRed: "No se pudo comprobar. Revisa el internet.",
  alIniciar: "Abrir al iniciar sesión", segundoPlano: "Seguir avisando con la ventana cerrada", servicios: "Servicios", ocultar: "Ocultar Portal GlobalEffect", ocultarOtros: "Ocultar otros", mostrarTodo: "Mostrar todo", salir: "Salir de Portal GlobalEffect",
  archivo: "Archivo", nuevaVentana: "Nueva ventana", imprimir: "Imprimir…", pdf: "Guardar como PDF…", cerrar: "Cerrar ventana",
  edicion: "Edición", deshacer: "Deshacer", rehacer: "Rehacer", cortar: "Cortar", copiar: "Copiar", pegar: "Pegar", pegarSinFormato: "Pegar sin formato", todo: "Seleccionar todo", buscar: "Buscar en la página",
  ver: "Ver", inicio: "Inicio", registrar: "Contabilidad sin internet", atras: "Atrás", adelante: "Adelante", recargar: "Recargar", tamano: "Tamaño normal", acercar: "Acercar", alejar: "Alejar", apariencia: "Apariencia…", completa: "Pantalla completa",
  ventana: "Ventana", minimizar: "Minimizar", maximizar: "Maximizar o restaurar", izquierda: "Mitad izquierda", derecha: "Mitad derecha", centrar: "Centrar", encima: "Siempre visible", alFrente: "Traer todo al frente",
  ayuda: "Ayuda", probar: "Probar las notificaciones", pagina: "Abrir en el navegador", abrir: "Abrir Portal GlobalEffect",
  prueba: ["Las notificaciones funcionan", "Así te llegarán los avisos del portal."], muchos: (n) => [`Tienes ${n} avisos nuevos`, "Pulsa para verlos en el portal."],
  fondo: ["Portal GlobalEffect sigue abierto", "Te avisará aunque cierres la ventana. Para cerrarlo del todo, usa el icono junto al reloj."],
  rechazado: (n) => [n === 1 ? "Un registro no pudo subir" : `${n} registros no pudieron subir`, "Pulsa para corregirlo en Contabilidad sin internet."],
  descarga: "Descarga lista", noAvisa: "El sistema no deja mostrar notificaciones de Portal GlobalEffect.", ajustes: "Abrir ajustes", aceptar: "Aceptar",
  salirPagina: ["¿Salir de esta página?", "Lo que no hayas guardado se perderá.", "Salir", "Quedarme"],
  abrirEnlace: "Abrir en una ventana nueva", copiarEnlace: "Copiar enlace", copiarImagen: "Copiar imagen", guardarImagen: "Guardar imagen…", aprender: "Añadir al diccionario",
};
const en = {
  acerca: "About Portal GlobalEffect", buscarVersion: "Check for updates…", alDia: (v) => `You have the latest version (${v}).`, sinRed: "Couldn't check. Check the internet.",
  alIniciar: "Open at login", segundoPlano: "Keep notifying when the window is closed", servicios: "Services", ocultar: "Hide Portal GlobalEffect", ocultarOtros: "Hide Others", mostrarTodo: "Show All", salir: "Quit Portal GlobalEffect",
  archivo: "File", nuevaVentana: "New window", imprimir: "Print…", pdf: "Save as PDF…", cerrar: "Close window",
  edicion: "Edit", deshacer: "Undo", rehacer: "Redo", cortar: "Cut", copiar: "Copy", pegar: "Paste", pegarSinFormato: "Paste without formatting", todo: "Select all", buscar: "Find in page",
  ver: "View", inicio: "Home", registrar: "Offline accounting", atras: "Back", adelante: "Forward", recargar: "Reload", tamano: "Actual size", acercar: "Zoom in", alejar: "Zoom out", apariencia: "Appearance…", completa: "Full screen",
  ventana: "Window", minimizar: "Minimize", maximizar: "Maximize or restore", izquierda: "Left half", derecha: "Right half", centrar: "Center", encima: "Always on top", alFrente: "Bring all to front",
  ayuda: "Help", probar: "Test notifications", pagina: "Open in the browser", abrir: "Open Portal GlobalEffect",
  prueba: ["Notifications are working", "This is how the portal's notices will reach you."], muchos: (n) => [`You have ${n} new notices`, "Click to see them in the portal."],
  fondo: ["Portal GlobalEffect is still open", "It will notify you even with the window closed. To close it completely, use the icon next to the clock."],
  rechazado: (n) => [n === 1 ? "A record couldn't upload" : `${n} records couldn't upload`, "Click to correct it in Offline accounting."],
  descarga: "Download ready", noAvisa: "The system doesn't allow notifications from Portal GlobalEffect.", ajustes: "Open settings", aceptar: "OK",
  salirPagina: ["Leave this page?", "Anything you haven't saved will be lost.", "Leave", "Stay"],
  abrirEnlace: "Open in a new window", copiarEnlace: "Copy link", copiarImagen: "Copy image", guardarImagen: "Save image…", aprender: "Add to dictionary",
};
export let t = es;
/** El mismo idioma que la barra de la app, para no mezclar dos. */
export const elegirIdioma = (idioma) => (t = String(idioma).startsWith("en") ? en : es);
export const idiomas = { es, en };

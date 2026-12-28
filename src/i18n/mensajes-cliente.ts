import type { AbstractIntlMessages } from "next-intl";
import { getMessages } from "next-intl/server";

/**
 * Recorta los mensajes que viajan al navegador.
 *
 * `NextIntlClientProvider` sin `messages` explícitos serializa TODOS los
 * mensajes en el HTML: son 45 KB en español y crecen con cada módulo, en cada
 * página, aunque la mitad de los espacios no los use ningún componente cliente.
 *
 * Los componentes de servidor no dependen de esto: `getTranslations` y
 * `useTranslations` leen los mensajes en el servidor y no necesitan proveedor.
 * Así que aquí solo hace falta lo que consumen los componentes cliente.
 */

/**
 * Lo que necesita el armazón: barra lateral, barra superior y formularios de
 * acceso. `roles` va aquí porque la insignia de la barra superior es cliente.
 */
const ESPACIOS_BASE = [
  "common",
  // Imprimir o guardar en PDF: el botón de la barra superior y el de cada lista.
  "export",
  "nav",
  "auth",
  "portal",
  "roles",
  // Frase de cada rol en el selector «Ver como».
  "roleDescriptions",
  // La campana de avisos está en la barra superior, así que su espacio es del
  // armazón y no de ninguna página.
  "notifications",
  // Aviso para activar las notificaciones push: vive en el armazón (`AppShell`).
  "notificacionesPush",
  // El widget flotante de IA vive en el armazón y está presente en todas las vistas
  "widgetIA",
  // Voz de Elly AI (dictar y leer en voz alta): la usa el widget del armazón.
  "voice",
  // Control «ver como» del administrador maestro, en la barra superior.
  "verComo",
  // Cajón de accesos rápidos de la barra inferior del móvil.
  "notify",
  // Línea de tiempo compartida: la usan el panorama, el proyecto y los
  // vencimientos, y son pocas claves.
  "lineaTiempo",
  // Componentes base de `components/app/` (StatusBadge, FilterBar, SidePanelForm…): se usan
  // desde cualquier lista y la mayoría son clientes. Pocas claves.
  "appUi",
  // Editor de texto con formato y opciones de entrega: los usan tareas, entregas y exámenes, en varias pantallas.
  "editor",
  "tareaEntrega",
  "estados",
  // Textos nuevos de las listas migradas al patrón de docs/ux-rules.md (`listas.<ruta>.*`).
  "listas",
  // Enlaces de entidad, vista rápida y registro de acciones (ronda 4): viven en el armazón y en cualquier lista.
  "entidades",
  // Botón «Unirse» de videollamadas: reuniones, clases del docente y del estudiante.
  "llamadas",
  // `CampoArchivo` (subida directa con progreso): lo usan formularios de casi todos los módulos.
  "subidas",
  // Panel «Poner sanción»: sale de la vista rápida, que se abre desde cualquier lista.
  "sanciones",
  // Aviso y tarjeta del recorrido guiado: viven en el armazón. Los pasos los manda el servidor ya escritos.
  "recorridoUi",
  // «Reportar o sugerir» de la barra superior.
  "soporte",
] as const;

/**
 * Lo que usan los componentes cliente de las rutas públicas (portada, acceso, legal, comida, transporte,
 * 404), medido recorriendo sus importaciones el 20 dic 2026. El layout raíz manda solo esto; el juego base
 * completo (con `contab`, `habitudes`…, unos 200 KB en el HTML) lo pone el layout del portal. Así el login y
 * la portada dejan de cargar los textos de Contabilidad. Una ruta pública que necesite más monta su propio
 * proveedor con `mensajesCliente([...])`, como ya hacen verificación y transporte.
 */
const ESPACIOS_PUBLICOS = ["common", "export", "nav", "auth", "roles", "appUi", "entidades", "estados"] as const;

/** `extra`: lo que use además una ruta pública concreta (la sala de un invitado, por ejemplo). */
export async function mensajesPublicos(extra: readonly string[] = []) {
  const todos = await getMessages();
  const permitidos = new Set<string>([...ESPACIOS_PUBLICOS, ...extra]);
  return Object.fromEntries(Object.entries(todos).filter(([espacio]) => permitidos.has(espacio)));
}

const solo = (todos: AbstractIntlMessages, espacios: ReadonlySet<string>): AbstractIntlMessages =>
  Object.fromEntries(Object.entries(todos).filter(([espacio]) => espacios.has(espacio)));

/**
 * Mensajes base más los espacios extra que pida quien llama: el armazón, y las rutas fuera de él que montan su propio
 * `NextIntlClientProvider` (que REEMPLAZA los de arriba, no los mezcla).
 */
export async function mensajesCliente(extra: readonly string[] = []) {
  return solo(await getMessages(), new Set<string>([...ESPACIOS_BASE, ...extra]));
}

/**
 * Solo lo que una pantalla del portal añade al juego base, para `<TextosDePantalla>`, que lo suma a lo del armazón. Lo que
 * use una sola zona (`contab`, `habitudes`…) se pide así y no va en la base. `npm run audit:mensajes` avisa si falta.
 */
export async function mensajesExtra(espacios: readonly string[]) {
  const base = new Set<string>(ESPACIOS_BASE);

  return solo(await getMessages(), new Set(espacios.filter((e) => !base.has(e))));
}

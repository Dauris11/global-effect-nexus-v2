import type { MetadataRoute } from "next";

import { AZUL, BLANCO } from "@/lib/paleta";

/**
 * Manifiesto de aplicación web (PWA) de Portal GlobalEffect.
 *
 * Configura la plataforma para abrirse como aplicación nativa en dispositivos
 * móviles (iOS / Android) al agregarse a la pantalla de inicio:
 * - Modo `standalone` sin barra de navegación del navegador ni controles superfluos.
 * - Sin orientación fija: en el teléfono se usa en vertical, pero una tablet instalada tiene que poder girar
 *   (con `portrait-primary` quedaba bloqueada en vertical, dic 2026).
 * - Atajos rápidos (Shortcuts) para escáner QR de inventario y tareas de hoy.
 *
 * `start_url` va DIRECTO a `/inicio` (español sin prefijo, `localePrefix: "as-needed"`). Antes era
 * `/es/bandeja`, que encadenaba tres redirecciones (/es/bandeja → /bandeja → /inicio → /login): iOS, en
 * modo app, se quedaba en una pantalla negra a mitad de esa cadena. `id` y `scope` fijos para que el
 * sistema reconozca la app aunque cambie la URL de arranque.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Portal GlobalEffect",
    short_name: "GlobalEffect",
    description: "ERP Institucional de la Fundación Global Effect",
    id: "/",
    start_url: "/inicio",
    scope: "/",
    display: "standalone",
    background_color: BLANCO,
    theme_color: AZUL,
    orientation: "any",
    // El logo a color sobre blanco. Antes apuntaban a archivos que no existían y el icono
    // de «agregar a la pantalla de inicio» salía en blanco; el `icon.png` de entonces era
    // el logo blanco sobre transparente (invisible sobre un fondo claro).
    // Decisión del usuario (21 dic 2026): estos iconos y `apple-icon.png` (fondo blanco, se ven como app)
    // son solo del celular; la pestaña del navegador usa `icon.png`, el globo sin fondo.
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "Escanear QR Activo",
        short_name: "Escanear QR",
        description: "Abrir escáner de cámara para inventario de activos",
        url: "/operaciones/inventario/escanear",
      },
      {
        name: "Lo que me toca hoy",
        short_name: "Mi Día",
        description: "Lo que te toca hoy",
        url: "/inicio",
      },
      {
        name: "Solicitudes",
        short_name: "Solicitudes",
        description: "Pedir o revisar solicitudes",
        url: "/solicitudes",
      },
    ],
  };
}

import { PaginaNoEncontrada } from "@/components/seo/pagina-no-encontrada";

import es from "../../messages/es.json";
import "./globals.css";

/**
 * 404 global: cualquier URL sin pantalla (`/xyz/abc`, un idioma inexistente) cae
 * aquí, no en el layout de idioma, así que necesita su propio `<html>`. Va en
 * español, el idioma por defecto del sitio; los 404 dentro de `/en` usan
 * `[locale]/not-found`.
 *
 * Lee directamente `messages/es.json` (como `opengraph-image.tsx`) para no
 * depender del contexto de petición de `next-intl` fuera de `[locale]`.
 */
export default function NoEncontradaGlobal() {
  return (
    <html lang="es">
      <body>
        <PaginaNoEncontrada
          titulo={es.seo.notFoundTitulo}
          texto={es.seo.notFoundTexto}
          volver={es.seo.notFoundVolver}
          href="/"
        />
      </body>
    </html>
  );
}

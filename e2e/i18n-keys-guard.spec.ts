import { expect, test } from "@playwright/test";

/**
 * Guardián de claves i18n sin traducir.
 *
 * Falla si aparece en el DOM visible cualquier texto que tenga la forma de una
 * clave de traducción sin resolver (ej: `costs.register.materials.title`), que
 * coincide con `/^[a-z]+(\.[a-zA-Z]+){2,}$/`.
 */

const REGEX_CLAVE_I18N = /^[a-z]+(\.[a-zA-Z]+){2,}$/;

const RUTAS_A_VERIFICAR = [
  "/",
  "/login",
  "/inicio",
  "/expedientes",
  "/expedientes/9a823dda-4290-4ffd-a395-2d4d7282030d",
  "/habitudes",
  "/inventario",
];

for (const ruta of RUTAS_A_VERIFICAR) {
  test(`sin claves i18n sin traducir en ${ruta}`, async ({ page }) => {
    await page.goto(ruta, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);

    const clavesSinTraducir = await page.evaluate((patronStr) => {
      const regex = new RegExp(patronStr);
      const encontradas: string[] = [];

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          const tag = parent.tagName.toLowerCase();
          if (["script", "style", "noscript", "svg"].includes(tag)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.closest("nextjs-portal")) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });

      let actual = walker.nextNode();
      while (actual) {
        const texto = (actual.textContent || "").trim();
        if (regex.test(texto)) {
          encontradas.push(texto);
        }
        actual = walker.nextNode();
      }

      return encontradas;
    }, REGEX_CLAVE_I18N.source);

    expect(
      clavesSinTraducir,
      `Se encontraron claves i18n sin traducir en ${ruta}: ${clavesSinTraducir.join(", ")}`,
    ).toHaveLength(0);
  });
}

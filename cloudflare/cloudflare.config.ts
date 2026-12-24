import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

import { bindings, defineConfig, defineWorker } from "cf/config";

import { clavesDelPortal } from "./cloudflare/claves.mjs";

// Los secretos se declaran por su NOMBRE, sacado del archivo local; los valores nunca entran aquí.
const nombres = Object.keys(clavesDelPortal(parseEnv(readFileSync(new URL(".dev.vars", import.meta.url), "utf8"))));

export default defineConfig({
  worker: defineWorker({
    name: "portal-globaleffect-prueba",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-24",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ...Object.fromEntries(nombres.map((n) => [n, bindings.secret()])),
      // El identificador lo da Cloudflare al crear la conexión; en local se usa la cadena de `CLOUDFLARE_HYPERDRIVE_LOCAL_…`.
      HYPERDRIVE: bindings.hyperdrive({ id: process.env.HYPERDRIVE_ID ?? "sin-crear" }),
      // `db.ts` exige que exista; la conexión de verdad la pone Hyperdrive (`cloudflare/pg.ts`).
      DATABASE_URL: bindings.text("hyperdrive"),
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
    },
  }),
});

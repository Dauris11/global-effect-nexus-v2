import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { responseStoreAdapter } from "@vinext/cloudflare/cache/response-store-adapter";
import { imagesOptimizer } from "@vinext/cloudflare/images/images-optimizer";

const sustituto = (archivo: string) => fileURLToPath(new URL(`./cloudflare/${archivo}`, import.meta.url));

/** Solo para la publicación en Cloudflare. Vercel sigue con `next build` y no lee este archivo. */
export default defineConfig({
  resolve: {
    alias: [
      { find: /^pg$/, replacement: sustituto("pg.ts") },
      { find: /^sharp$/, replacement: sustituto("sharp.ts") },
      { find: /^@napi-rs\/canvas$/, replacement: sustituto("sin-canvas.ts") },
      { find: /^@aws-sdk\/client-s3$/, replacement: sustituto("vacio.ts") },
    ],
  },
  plugins: [
    {
      // Un alias no sirve: `node:fs/promises` es de Node y se resuelve antes. Se cambia solo en el código del portal.
      name: "leer-public-desde-el-worker",
      enforce: "pre",
      transform: (codigo, id) => (id.includes("/src/") && codigo.includes('"node:fs/promises"') ? codigo.replace('"node:fs/promises"', JSON.stringify(sustituto("archivos.ts"))) : undefined),
    },
    vinext({
      cache: responseStoreAdapter({ mode: "self-contained" }),
      images: { optimizer: imagesOptimizer() },
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});

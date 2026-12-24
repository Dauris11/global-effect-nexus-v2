/**
 * Compila el portal para Cloudflare en una copia temporal hecha con el código de ESTE repositorio.
 *
 * Por qué una copia: Cloudflare pide otras versiones de React y paquetes propios. Ponerlos en `package.json` cambiaría
 * también lo que publica Vercel, que es el sitio de verdad. Así hay un solo código y dos maneras de compilarlo.
 *
 *   npm run cloudflare              compila
 *   npm run cloudflare -- abrir     compila y lo abre en http://localhost:3130 (con la base de datos real)
 *   npm run cloudflare -- publicar  compila y lo sube (antes: docs/referencia/cloudflare.md)
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";

const raiz = process.cwd();
const copia = path.join(tmpdir(), "portal-cloudflare");
const orden = process.argv[2] ?? "compilar";

if (!["compilar", "abrir", "publicar"].includes(orden)) throw new Error(`No conozco «${orden}»: usa abrir o publicar.`);
if (!existsSync(".env.local")) throw new Error("Falta .env.local.");
if (orden === "publicar" && !process.env.HYPERDRIVE_ID) throw new Error("Falta HYPERDRIVE_ID (docs/referencia/cloudflare.md).");

// Se conserva `node_modules` de la vez anterior; lo demás se rehace para no arrastrar archivos ya borrados.
mkdirSync(copia, { recursive: true });
for (const resto of ["src", "public", "messages", "cloudflare", ".cloudflare", "dist"]) rmSync(path.join(copia, resto), { recursive: true, force: true });

for (const archivo of execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 1e8 }).split("\0")) {
  if (!archivo || !existsSync(archivo)) continue;
  mkdirSync(path.dirname(path.join(copia, archivo)), { recursive: true });
  copyFileSync(archivo, path.join(copia, archivo));
}
for (const config of ["vite.config.ts", "cloudflare.config.ts"]) copyFileSync(path.join("cloudflare", config), path.join(copia, config));
for (const secreto of [".env.local", ".dev.vars"]) {
  rmSync(path.join(copia, secreto), { force: true });
  symlinkSync(path.join(raiz, ".env.local"), path.join(copia, secreto));
}

const paquete = JSON.parse(readFileSync("package.json", "utf8"));

paquete.type = "module";
Object.assign(paquete.dependencies, JSON.parse(readFileSync("cloudflare/paquetes.json", "utf8")));
writeFileSync(path.join(copia, "package.json"), JSON.stringify(paquete, null, 2));

const base = new URL(parseEnv(readFileSync(".env.local", "utf8")).DATABASE_URL);

base.port = "6543";
base.searchParams.set("sslmode", "require");

const correr = (programa, ...args) =>
  execFileSync(programa, args, {
    cwd: copia,
    stdio: "inherit",
    env: { ...process.env, CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: base.href },
  });

correr("npm", "install", "--no-audit", "--no-fund", "--loglevel=error");
correr("npx", "vite", "build");
if (orden === "abrir") correr("npx", "vite", "preview", "--port", "3130");
if (orden === "publicar") correr("npx", "vinext-cloudflare", "deploy");

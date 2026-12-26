import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { accessSync, constants, createWriteStream, existsSync, readFileSync, renameSync, rmSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";

/**
 * La actualización en Mac. El mecanismo de Apple que usa electron-updater exige una cuenta de desarrollador de pago, así que
 * se hace a mano: bajar, comprobar la huella y la firma, y cambiar la app cuando esta se haya cerrado. Sin Electron, para
 * poder probarlo.
 */
const ejecutar = promisify(execFile);

/** La carpeta `.app` desde la que corre el programa. */
export const appDe = (ejecutable) => dirname(dirname(dirname(ejecutable)));

/** Abierta desde el `.dmg`, o puesta aparte por macOS por no haberse movido a Aplicaciones, no hay dónde escribir. */
export function sePuedeCambiar(destino) {
  if (!destino.endsWith(".app") || destino.startsWith("/Volumes/") || destino.includes("/AppTranslocation/")) return false;
  try {
    for (const ruta of [destino, dirname(destino)]) accessSync(ruta, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** Baja el archivo y solo lo deja con su nombre si la huella coincide. Si ya estaba bajado, no lo repite. */
export async function bajar({ pedir, url, archivo, sha512, avance }) {
  if (existsSync(archivo) && createHash("sha512").update(readFileSync(archivo)).digest("hex") === sha512) return archivo;
  await mkdir(dirname(archivo), { recursive: true });
  const parcial = `${archivo}.parcial`;
  const r = await pedir(url);
  if (!r.ok || !r.body) throw new Error(`descarga_${r.status}`);
  const total = Number(r.headers.get("content-length")) || 0;
  const huella = createHash("sha512");
  let llevo = 0;
  const contar = new Transform({
    transform(trozo, _c, listo) {
      huella.update(trozo);
      llevo += trozo.length;
      if (total) avance(Math.min(100, Math.floor((llevo / total) * 100)));
      listo(null, trozo);
    },
  });
  try {
    await pipeline(Readable.fromWeb(r.body), contar, createWriteStream(parcial));
    if (huella.digest("hex") !== sha512) throw new Error("huella");
    renameSync(parcial, archivo);
  } catch (error) {
    rmSync(parcial, { force: true });
    throw error;
  }
  return archivo;
}

/** Abre el `.zip` y comprueba que dentro está esta misma app, entera, en la versión esperada y firmada por la Fundación. */
export async function sacar({ zip, carpeta, id, version, certificado }) {
  rmSync(carpeta, { recursive: true, force: true });
  await mkdir(carpeta, { recursive: true });
  await ejecutar("/usr/bin/ditto", ["-x", "-k", zip, carpeta]);
  const nueva = join(carpeta, "Portal GlobalEffect.app");
  await ejecutar("/usr/bin/codesign", ["--verify", "--deep", "--strict", ...(certificado ? [`-R=certificate leaf = H"${certificado}"`] : []), nueva]);
  const dato = async (clave) => (await ejecutar("/usr/bin/plutil", ["-extract", clave, "raw", join(nueva, "Contents", "Info.plist")])).stdout.trim();
  if ((await dato("CFBundleIdentifier")) !== id || (await dato("CFBundleShortVersionString")) !== version) throw new Error("no_es_la_app");
  return nueva;
}

/**
 * Espera a que la app se cierre, aparta la vieja, pone la nueva y, si algo falla, devuelve la vieja a su sitio. Las rutas
 * llegan como argumentos: llevan espacios y no deben interpretarse.
 */
const CAMBIO = `
pid="$1"; nueva="$2"; destino="$3"; abrir="$4"; vieja="$3.anterior"
i=0; while kill -0 "$pid" 2>/dev/null; do i=$((i+1)); [ $i -gt 300 ] && exit 1; sleep 0.2; done
rm -rf "$vieja"
if mv "$destino" "$vieja"; then
  if mv "$nueva" "$destino"; then rm -rf "$vieja"; else rm -rf "$destino"; mv "$vieja" "$destino"; fi
fi
[ "$abrir" = 1 ] && open "$destino"
exit 0
`;

export function cambiarAlCerrar({ pid, nueva, destino, abrir }) {
  const hijo = spawn("/bin/sh", ["-c", CAMBIO, "cambio", String(pid), nueva, destino, abrir ? "1" : "0"], { detached: true, stdio: "ignore", cwd: "/" });
  hijo.unref();
  return hijo;
}

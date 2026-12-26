import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { bajar, cambiarAlCerrar, sacar, sePuedeCambiar } from "../main/version-mac.mjs";

const mac = { skip: process.platform !== "darwin" };
const temporal = () => mkdtempSync(join(tmpdir(), "ge versión "));
/** Una app mínima, firmada como la de verdad: sin cuenta. */
function falsa(carpeta, version, id = "do.globaleffect.portal") {
  const app = join(carpeta, "Portal GlobalEffect.app");
  mkdirSync(join(app, "Contents", "MacOS"), { recursive: true });
  writeFileSync(join(app, "Contents", "Info.plist"), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleShortVersionString</key><string>${version}</string><key>CFBundleExecutable</key><string>x</string></dict></plist>`);
  writeFileSync(join(app, "Contents", "MacOS", "x"), "#!/bin/sh\n");
  chmodSync(join(app, "Contents", "MacOS", "x"), 0o755);
  if (process.platform === "darwin") execFileSync("codesign", ["-s", "-", "--force", app], { stdio: "ignore" });
  return app;
}
const versionDe = (app) => /VersionString<\/key><string>([^<]+)/.exec(readFileSync(join(app, "Contents", "Info.plist"), "utf8"))[1];

test("la descarga solo vale entera y con su huella", async () => {
  const datos = Buffer.alloc(300_000, "a");
  const sha512 = createHash("sha512").update(datos).digest("hex");
  let modo = "bien";
  let veces = 0;
  const s = http.createServer((_q, r) => {
    veces++;
    r.writeHead(200, { "content-length": datos.length });
    if (modo === "cortada") return r.write(datos.subarray(0, 1000), () => setTimeout(() => r.destroy(), 50));
    r.end(modo === "otra" ? Buffer.alloc(datos.length, "b") : datos);
  });
  s.listen(0);
  await once(s, "listening");
  const avances = [];
  const archivo = join(temporal(), "1", "app.zip");
  const probar = () => bajar({ pedir: fetch, url: `http://127.0.0.1:${s.address().port}`, archivo, sha512, avance: (n) => avances.push(n) });
  try {
    for (modo of ["cortada", "otra"]) {
      await assert.rejects(probar());
      assert.equal(existsSync(archivo) || existsSync(`${archivo}.parcial`), false, modo);
    }
    modo = "bien";
    await probar();
    assert.equal(avances.at(-1), 100);
    await probar();
    assert.equal(veces, 3, "lo ya bajado no se repite");
  } finally {
    s.closeAllConnections();
    s.close();
  }
});

test("no se intenta cambiar una app abierta desde el .dmg", () => {
  assert.equal(sePuedeCambiar("/Volumes/Portal/Portal GlobalEffect.app"), false);
  assert.equal(sePuedeCambiar("/private/var/folders/x/AppTranslocation/y/d/Portal GlobalEffect.app"), false);
  assert.equal(sePuedeCambiar("/no/existe/Portal GlobalEffect.app"), false);
});

test("solo se acepta esta app, entera y en su versión", mac, async () => {
  const d = temporal();
  const zipDe = (app) => {
    const zip = join(d, `${Math.random()}.zip`);
    execFileSync("ditto", ["-c", "-k", "--keepParent", app, zip]);
    return zip;
  };
  const pedir = (zip) => sacar({ zip, carpeta: join(d, "lista"), id: "do.globaleffect.portal", version: "2.0.0" });
  assert.equal(versionDe(await pedir(zipDe(falsa(join(d, "a"), "2.0.0")))), "2.0.0");
  await assert.rejects(pedir(zipDe(falsa(join(d, "b"), "1.0.0"))));
  await assert.rejects(pedir(zipDe(falsa(join(d, "c"), "2.0.0", "otra.app"))));
  const tocada = falsa(join(d, "d"), "2.0.0");
  writeFileSync(join(tocada, "Contents", "MacOS", "x"), "#!/bin/sh\necho otra\n");
  await assert.rejects(pedir(zipDe(tocada)));
  const ajena = zipDe(falsa(join(d, "e"), "2.0.0"));
  await assert.rejects(sacar({ zip: ajena, carpeta: join(d, "lista"), id: "do.globaleffect.portal", version: "2.0.0", certificado: "0".repeat(40) }), "bien hecha, pero firmada por otro");
});

test("cambia la app al cerrarse y, si falla, deja la de antes", mac, async () => {
  const d = temporal();
  const destino = falsa(join(d, "Aplicaciones"), "1.0.0");
  const cambiar = async (nueva) => {
    const abierta = (await import("node:child_process")).spawn("sleep", ["1"]);
    const hijo = cambiarAlCerrar({ pid: abierta.pid, nueva, destino, abrir: false });
    await new Promise((ok) => setTimeout(ok, 400));
    assert.equal(versionDe(destino), "1.0.0", "espera a que se cierre");
    await once(hijo, "exit");
  };
  await cambiar(join(d, "no existe.app"));
  assert.equal(versionDe(destino), "1.0.0");
  await cambiar(falsa(join(d, "nueva"), "2.0.0"));
  assert.equal(versionDe(destino), "2.0.0");
  assert.equal(existsSync(`${destino}.anterior`), false);
});

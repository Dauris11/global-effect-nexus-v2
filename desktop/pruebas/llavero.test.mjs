import assert from "node:assert/strict";
import { createCipheriv, pbkdf2Sync } from "node:crypto";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Base } from "../main/base.mjs";
import { crearLlavero } from "../main/llavero-mac.mjs";
import { Sesion } from "../main/sesion-mac.mjs";

const VIEJA = "AAAAAAAAAAAAAAAAAAAAAA==";
const deChromium = (texto) => {
  const c = createCipheriv("aes-128-cbc", pbkdf2Sync(VIEJA, "saltysalt", 1003, 16, "sha1"), Buffer.alloc(16, " "));
  return Buffer.concat([Buffer.from("v10"), c.update(texto, "utf8"), c.final()]);
};
/** Un Llavero de mentira. `preguntas` cuenta las veces que macOS habría pedido permiso. */
function falso({ codigo = 44, niega = false } = {}) {
  const f = { guardada: null, preguntas: 0, argumentos: [] };
  f.security = (a, entrada) => {
    f.argumentos.push(...a);
    if (a[0] === "-i") return (f.guardada ??= / -w "([^"]+)"/.exec(entrada)[1]), { codigo: 0, salida: "" };
    if (a[2] !== "Portal GlobalEffect") return f.preguntas++, niega ? { codigo: 128, salida: "" } : { codigo: 0, salida: VIEJA };
    return f.guardada && codigo === 44 ? { codigo: 0, salida: f.guardada } : { codigo, salida: "" };
  };
  return f;
}
const temporal = () => mkdtempSync(join(tmpdir(), "ge-llavero-"));

test("la clave se crea una vez, no va como argumento y otra versión de la app la lee", async () => {
  const f = falso();
  const datos = await crearLlavero(f).cifrar("ñandú");
  assert.equal(await crearLlavero(f).descifrar(datos), "ñandú");
  assert.equal(Buffer.from(f.guardada, "base64").length, 32);
  assert.ok(!f.argumentos.includes(f.guardada));
  assert.equal(f.preguntas, 0);
  await assert.rejects(crearLlavero(falso()).descifrar(datos), "con la clave de otra Mac no se abre");
});

test("con el Llavero bloqueado no se crea otra clave encima", async () => {
  const f = falso({ codigo: 36 });
  await assert.rejects(crearLlavero(f).cifrar("x"), /sin_llavero/);
  assert.equal(f.guardada, null);
});

test("al pasar de versión solo se pide permiso si quedaba algo por subir, y una sola vez", async () => {
  const archivo = join(temporal(), "b.db");
  const antes = new Base(archivo, { cifrar: async (t) => deChromium(t), descifrar: async () => assert.fail() });
  await antes.guardarCopia({ usuario: { id: "ana" } }, "v", 1);
  await antes.guardarCopia({ usuario: { id: "beto" } }, "v", 1);
  for (const id of ["op", "op2", "op3"]) await antes.agregar("beto", { id }, 1);
  antes.cerrar();
  const no = falso({ niega: true });
  const b0 = new Base(archivo, crearLlavero(no));
  await assert.rejects(b0.cola("beto"));
  await assert.rejects(b0.cola("beto"));
  assert.equal(no.preguntas, 1, "si dicen que no, no se insiste");
  b0.cerrar();
  const f = falso();
  const abrir = () => {
    const l = crearLlavero(f);
    const b = new Base(archivo, l);
    b.soltarViejas(l.esVieja);
    return b;
  };
  let b = abrir();
  assert.equal(b.situacion("ana"), null, "se vuelve a bajar al entrar");
  assert.equal((await b.cola("beto"))[0].id, "op", "lo pendiente se conserva");
  assert.equal(f.preguntas, 1);
  b.cerrar();
  b = abrir();
  assert.equal((await b.cola("beto"))[0].id, "op");
  assert.equal(f.preguntas, 1, "ya quedó con la clave nueva");
  b.cerrar();
});

/** Las cookies de Electron: poner una avisa de la que quita y de la nueva. */
class Cookies extends EventEmitter {
  hay = new Map();
  llega(c, causa = "overwrite") {
    const antes = this.hay.get(c.name);
    if (antes) this.emit("changed", {}, antes, causa, true);
    this.hay.set(c.name, c);
    this.emit("changed", {}, c, "explicit", false);
  }
  async set({ url, ...c }) {
    this.llega({ domain: new URL(url).hostname, hostOnly: true, path: "/", ...c, session: !c.expirationDate });
  }
  async remove(_url, nombre) {
    if (this.hay.has(nombre)) this.quitar(nombre, "explicit");
  }
  quitar(nombre, causa = "expired-overwrite") {
    const c = this.hay.get(nombre);
    this.hay.delete(nombre);
    this.emit("changed", {}, c, causa, true);
  }
}
const token = (value, dura = true, name = "sb-x-auth-token") => ({ name, value, domain: "portal.test", hostOnly: true, path: "/", httpOnly: true, secure: true, sameSite: "lax", session: !dura, ...(dura && { expirationDate: Date.now() / 1000 + 9999 }) });

test("la sesión que dura no queda en claro, vuelve al abrir y se va al salir", async () => {
  const archivo = join(temporal(), "sesion.bin");
  const f = falso();
  const abrir = async () => {
    const cookies = new Cookies();
    const s = new Sesion({ cookies, portal: "https://portal.test", archivo, llavero: crearLlavero(f) });
    await s.restaurar();
    return { cookies, s };
  };
  let { cookies, s } = await abrir();
  cookies.llega(token("uno"));
  cookies.llega(token("dos"));
  cookies.llega({ ...token("ajena"), domain: "otro.test" });
  await s.alDia();
  assert.equal(cookies.hay.get("sb-x-auth-token").value === "ajena" || cookies.hay.get("sb-x-auth-token").session, true);
  assert.ok(s.dura());
  assert.ok(!readFileSync(archivo).includes("dos"));

  ({ cookies, s } = await abrir());
  assert.equal(cookies.hay.get("sb-x-auth-token").value, "dos");
  assert.ok(cookies.hay.get("sb-x-auth-token").session, "Chromium no la escribe en el disco");
  assert.ok(cookies.hay.get("sb-x-auth-token").httpOnly);
  // Una puesta por la app que llega tarde no pisa a la que acaba de renovar el portal.
  cookies.llega(token("tres"));
  cookies.llega(token("dos", false));
  await s.alDia();
  assert.equal(cookies.hay.get("sb-x-auth-token").value, "tres");
  cookies.quitar("sb-x-auth-token");
  await s.alDia();
  assert.ok(!s.dura());
  assert.equal((await abrir()).cookies.hay.size, 0);
});

test("sin «Confiar en este dispositivo» la sesión no se guarda", async () => {
  const archivo = join(temporal(), "sesion.bin");
  const cookies = new Cookies();
  const s = new Sesion({ cookies, portal: "https://portal.test", archivo, llavero: crearLlavero(falso()) });
  await s.restaurar();
  cookies.llega(token("uno", false));
  await s.alDia();
  assert.ok(!s.dura() && !existsSync(archivo));
  cookies.llega(token("dos"));
  cookies.llega(token("tres", false));
  await s.alDia();
  assert.ok(!s.dura(), "si el portal deja de recordarla, se olvida");
  assert.equal(cookies.hay.get("sb-x-auth-token").value, "tres");
});

test("lo que caduca con la app abierta se quita", async () => {
  const cookies = new Cookies();
  const s = new Sesion({ cookies, portal: "https://portal.test", archivo: join(temporal(), "sesion.bin"), llavero: crearLlavero(falso()) });
  await s.restaurar();
  cookies.llega({ ...token("uno"), expirationDate: Date.now() / 1000 - 1 });
  cookies.llega(token("1", true, "ge-recordar"));
  s.caducar();
  await s.alDia();
  assert.deepEqual([...cookies.hay.keys()], ["ge-recordar"]);
  assert.ok(!s.dura());
});

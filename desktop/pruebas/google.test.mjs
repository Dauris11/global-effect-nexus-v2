import assert from "node:assert/strict";
import { test } from "node:test";

import { crearEntrada } from "../main/google.mjs";

const PORTAL = "https://portal.test";
const autorizar = (vuelta) => `https://abc.supabase.co/auth/v1/authorize?provider=google&code_challenge=xyz&redirect_to=${encodeURIComponent(vuelta)}`;

test("Google sale al navegador marcado para volver, sin perder el resto", () => {
  const u = new URL(crearEntrada(PORTAL).salida(autorizar(`${PORTAL}/auth/callback?next=%2Fcomida`)));
  assert.equal(u.searchParams.get("code_challenge"), "xyz");
  assert.equal(u.searchParams.get("redirect_to"), `${PORTAL}/auth/callback?next=%2Fcomida&app=1`);
});

test("otros enlaces no se tocan", () => {
  const g = crearEntrada(PORTAL);
  for (const url of ["https://ejemplo.com/", autorizar("https://otro.test/auth/callback"), autorizar(""), "no es una url"]) assert.equal(g.salida(url), null);
});

test("la vuelta termina de entrar, una vez y solo si la app la pidió", () => {
  let hora = 1;
  const g = crearEntrada(PORTAL, () => hora);
  const enlace = "globaleffect://entrar?code=a%26b&next=%2Fcomida";
  assert.equal(g.vuelta(enlace), null, "nadie la pidió");
  g.salida(autorizar(`${PORTAL}/auth/callback`));
  assert.equal(g.vuelta("globaleffect://otra?code=1"), null);
  assert.equal(g.vuelta(enlace), `${PORTAL}/auth/callback?code=a%26b&next=%2Fcomida`);
  assert.equal(g.vuelta(enlace), null, "ya se usó");
  g.salida(autorizar(`${PORTAL}/auth/callback`));
  hora += 11 * 60_000;
  assert.equal(g.vuelta(enlace), null, "venció");
});

test("si Google no confirmó, se vuelve al acceso con el aviso", () => {
  const g = crearEntrada(PORTAL);
  g.salida(autorizar(`${PORTAL}/auth/callback`));
  assert.equal(g.vuelta("globaleffect://entrar"), `${PORTAL}/login?error=oauth`);
});

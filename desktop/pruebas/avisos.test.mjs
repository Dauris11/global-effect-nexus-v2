import assert from "node:assert/strict";
import test from "node:test";
import { Avisos } from "../main/avisos.mjs";
import { idiomas } from "../main/textos.mjs";

const a = (id) => ({ id: String(id), titulo: `Aviso ${id}`, mensaje: "", enlace: null });

test("cada aviso sale una vez, y lo que llegó con la app cerrada también", async () => {
  const guardado = new Map();
  const base = { ajuste: (k) => guardado.get(k) ?? null, ponerAjuste: (k, v) => guardado.set(k, v) };
  let hora = 0;
  let respuesta;
  const salidos = [];
  const numeros = [];
  const nueva = () => new Avisos({ base, pedir: async () => respuesta, mostrar: (x) => salidos.push(x.titulo ?? x), insignia: (n) => numeros.push(n), ahora: () => (hora += 60_000) });
  const llega = (usuarioId, ...ids) => (respuesta = { codigo: 200, json: { usuarioId, sinLeer: ids.length, avisos: ids.map(a) } });

  let app = nueva();
  llega("ana", 1);
  await app.mirar();
  assert.deepEqual(salidos, [], "lo que ya estaba al instalar no es nuevo");
  llega("ana", 3, 2, 1);
  await app.mirar();
  await app.mirar();
  assert.deepEqual(salidos.splice(0), ["Aviso 2", "Aviso 3"], "del más viejo al más nuevo, una vez");

  app = nueva();
  llega("ana", 4, 3);
  await app.mirar();
  assert.deepEqual(salidos.splice(0), ["Aviso 4"], "al reabrir no se repiten");
  llega("ana", 9, 8, 7, 6, 4);
  await app.mirar();
  assert.deepEqual(salidos.splice(0), [4], "muchos a la vez van en uno");

  llega("luis", 20);
  await app.mirar();
  assert.deepEqual(salidos, [], "otra persona en el mismo equipo empieza de cero");
  respuesta = { codigo: 401, json: null };
  await app.mirar();
  assert.equal(numeros.at(-1), 0, "sin sesión no queda número");
});

test("los textos del sistema están en los dos idiomas", () => assert.deepEqual(Object.keys(idiomas.es), Object.keys(idiomas.en)));

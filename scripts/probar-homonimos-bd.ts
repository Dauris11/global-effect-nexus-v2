// Dos becados con el mismo nombre no chocan: cada uno tiene su plato, su estado y se distingue en las listas.
// Aplica la 0237 dentro de una transacción que se deshace.
// Uso: npx tsx scripts/probar-homonimos-bd.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { estudiantesSinInscribir, inscribirEnBase, inscribirEstudianteEnBase, inscribirPorNombreEnBase, inscripcionDeHoy, retirarPorIdEnBase } = await import("../src/server/comida/nucleo");
  const { comensalesDelDia } = await import("../src/server/comida/consultas");
  const { comidaDeHoy } = await import("../src/server/estudiantes/beca");
  const { consultar } = await import("../src/lib/db");
  const { becadosParaSancionar } = await import("../src/server/sanciones/consultas");
  const { becadosConGrupo } = await import("../src/server/bienestar/consultas");
  const { becadosParaRendicion } = await import("../src/server/colaborador/consultas");
  const { estudiantesParaSolicitud } = await import("../src/server/solicitudes/consultas");

  await consultar(readFileSync("db/migrations/0237_comida_por_estudiante.sql", "utf8"));

  const a = (await becadoDePrueba(una, "Zztocaya Pérez")).estudiante;
  const b = (await becadoDePrueba(una, "zztocaya  Pérez", false)).estudiante;
  const sola = (await becadoDePrueba(una, "Zzsola Pérez", false)).estudiante;
  await una("UPDATE estudiante SET matricula = '2099-0001' WHERE id = $1", [a]);
  await una("UPDATE estudiante SET cedula = '999-9999999-1' WHERE id = $1", [b]);

  const { buscarDuplicado } = await import("../src/server/expedientes/duplicado");
  await una("UPDATE estudiante SET cedula = '999-9999999-2' WHERE id = $1", [a]);
  assert.equal(await buscarDuplicado("999-9999999-3", "Zztocaya Pérez"), null, "misma cédula no, mismo nombre sí: es otra persona");
  assert.equal((await buscarDuplicado("99999999991", "Otro Nombre"))?.id, b);
  assert.ok(await buscarDuplicado(null, "zztocaya pérez"), "sin cédula en el papel, el nombre avisa");
  assert.equal((await buscarDuplicado("999-9999999-3", "Zzsola Pérez"))?.id, sola, "su expediente aún no tiene cédula");
  console.log("✓ un expediente en papel con otra cédula no se confunde con el de quien se llama igual");

  const etiqueta = (lista: { id: string; nombre: string }[], id: string) => lista.find((e) => e.id === id)?.nombre;
  const listas = [await estudiantesSinInscribir(), await becadosParaSancionar(), await becadosConGrupo(), await becadosParaRendicion(), await estudiantesParaSolicitud(false)];
  for (const lista of listas) {
    assert.equal(etiqueta(lista, a), "Zztocaya Pérez · 2099-0001");
    assert.match(etiqueta(lista, b)!, /9991$/);
    assert.equal(etiqueta(lista, sola), "Zzsola Pérez", "quien no comparte nombre no lleva nada más");
  }
  console.log("✓ donde se elige a un estudiante, los que se llaman igual se distinguen");

  assert.equal(await inscribirPorNombreEnBase("Zztocaya Pérez", "abierto"), "homonimo");
  assert.equal(await inscribirPorNombreEnBase("zzsola pérez", "abierto"), "inscrito");
  assert.ok(await inscripcionDeHoy(sola), "un solo becado con ese nombre: queda a su expediente");
  assert.equal(await inscribirEstudianteEnBase(sola, "abierto"), "duplicado");
  console.log("✓ la página pública no adivina cuál de los dos es");

  assert.equal(await inscribirEstudianteEnBase(a, "abierto"), "inscrito");
  assert.match(etiqueta(await estudiantesSinInscribir(), b)!, /9991$/, "sigue distinguida aunque la otra ya no esté en la lista");
  assert.equal(etiqueta(await comensalesDelDia(null), (await inscripcionDeHoy(a))!), "Zztocaya Pérez · 2099-0001", "sola en la lista de cocina, también");
  assert.equal((await comidaDeHoy(b)).estado, null, "una no ve el plato de la otra");
  assert.equal(await inscribirEstudianteEnBase(b, "abierto"), "inscrito");
  assert.equal(await inscribirEstudianteEnBase(b, "abierto"), "duplicado");
  const [filaA, filaB] = [(await inscripcionDeHoy(a))!, (await inscripcionDeHoy(b))!];
  assert.notEqual(filaA, filaB);
  const cocina = await comensalesDelDia(null);
  assert.notEqual(etiqueta(cocina, filaA)!.toLowerCase(), etiqueta(cocina, filaB)!.toLowerCase());
  console.log("✓ las dos comen el mismo día y la lista las distingue");

  assert.equal(await retirarPorIdEnBase(filaA, "abierto"), "ok");
  assert.equal((await comidaDeHoy(a)).estado, "retirado");
  assert.equal((await comidaDeHoy(b)).estado, "inscrito", "quitarse una no quita a la otra");
  assert.equal(await inscribirEstudianteEnBase(a, "abierto"), "inscrito");
  assert.equal(await inscripcionDeHoy(a), filaA, "vuelve a su propia fila");
  console.log("✓ quitarse y volver solo toca lo suyo");

  assert.equal(await inscribirEnBase("Zzvisita Gómez", null, "abierto"), "inscrito");
  assert.equal(await inscribirEnBase("zzvisita  gómez", null, "abierto"), "duplicado");
  console.log("✓ un visitante sigue sin poder apuntarse dos veces");
});

// Sanciones (0224) contra la base, en una transacción que se deshace. Uso: npx tsx scripts/probar-sanciones-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { crearSancionEnBase, anularSancionEnBase } = await import("../src/server/sanciones/nucleo");
  const { sancionesDelEstudiante, sancionesSinLeer } = await import("../src/server/sanciones/consultas");
  const { estadoSancion } = await import("../src/lib/sanciones");
  const textos = async (_i: string, clave: string, motivo: string) => ({ titulo: clave, mensaje: motivo });
  const con = await becadoDePrueba(una);
  const sin = await becadoDePrueba(una, "Zz sin cuenta", false);
  const avisos = async () => (await una("SELECT count(*)::int AS n FROM notificacion WHERE usuario_id = $1 AND tipo = 'sancion' AND enlace = '/portal/estudiante/sanciones'", [con.usuario])).n as unknown as number;

  for (const motivo of ["calificaciones", "servicio", "contrato"] as const) {
    assert.equal((await crearSancionEnBase({ estudianteId: con.estudiante, motivo, nota: "Nota Zz", autorId: con.usuario }, textos))?.avisado, true);
  }
  assert.equal(await avisos(), 3);
  console.log("✓ los tres motivos guardan la nota y avisan al estudiante");

  assert.deepEqual((await crearSancionEnBase({ estudianteId: sin.estudiante, motivo: "contrato", nota: "x", autorId: con.usuario }, textos))?.avisado, false);
  assert.equal(estadoSancion((await sancionesDelEstudiante(sin.estudiante))[0]), "sin_cuenta");
  console.log("✓ sin cuenta: queda en el expediente y dice que no se avisó");

  const [primera] = await sancionesDelEstudiante(con.estudiante);
  assert.equal((await sancionesSinLeer(con.estudiante)).length, 3);
  assert.ok(await anularSancionEnBase({ id: primera.id, motivo: "error", autorId: con.usuario }, textos));
  assert.equal(await anularSancionEnBase({ id: primera.id, motivo: "otra vez", autorId: con.usuario }, textos), null, "no se anula dos veces");
  assert.equal((await sancionesSinLeer(con.estudiante)).length, 2);
  assert.equal((await sancionesDelEstudiante(con.estudiante)).length, 3, "anulada sigue en el historial");
  assert.equal(await avisos(), 4);
  assert.equal((await una("SELECT estado FROM estudiante WHERE id = $1", [con.estudiante])).estado, "activo", "la situación no cambia");
  console.log("✓ anular: una vez, con motivo, avisa y no borra; la situación del estudiante no cambia");
});

// Prueba del reclutamiento desde una visita contra la base: la ficha queda enlazada a la visita y
// en el liceo de la visita; otro profesor no puede usar esa visita ni ver o editar la ficha; los
// obligatorios se exigen en el servidor; y la completitud («x/12») sale de la ficha cargada.
// Crea un liceo, una visita y un estudiante TEMPORALES y los borra al final (CASCADE se lleva lo demás).
// Uso: npx tsx scripts/probar-reclutamiento-visita-bd.ts
import assert from "node:assert/strict";

import { config } from "dotenv";

config({ path: ".env.local" });

const { consultar, consultarUna, pool } = await import("../src/lib/db");
const { cargarCandidatos, guardarReclutadoEnBase } = await import("../src/server/habitudes/reclutamiento-nucleo");
const { completitud } = await import("../src/lib/reclutamiento");

const usuarios = await consultar<{ id: string; nombre: string }>(`SELECT id, nombre FROM usuario ORDER BY created_at LIMIT 2`);
assert.equal(usuarios.length, 2, "hacen falta dos usuarios");
const profesorA = { usuarioId: usuarios[0].id, nombre: usuarios[0].nombre, esDirector: false };
const profesorB = { usuarioId: usuarios[1].id, nombre: `${usuarios[1].nombre} (prueba)`, esDirector: false };
const director = { usuarioId: usuarios[1].id, nombre: usuarios[1].nombre, esDirector: true };

const liceo = await consultarUna<{ id: string }>(
  `INSERT INTO habitudes_liceo (nombre, activo) VALUES ('Zzprueba Liceo Reclutamiento', true) RETURNING id`,
);
const otroLiceo = await consultarUna<{ id: string }>(
  `INSERT INTO habitudes_liceo (nombre, activo) VALUES ('Zzprueba Otro Liceo', true) RETURNING id`,
);
assert.ok(liceo && otroLiceo);
const visita = await consultarUna<{ id: string }>(
  `INSERT INTO habitudes_visita_evidencia (liceo_id, facilitador_id, fecha_visita, tema_impartido, tanda, estudiantes_impactados, estado)
   VALUES ($1, $2, '2026-12-01', 'Habitudes', 'matutina', 20, 'completada') RETURNING id`,
  [liceo.id, profesorA.usuarioId],
);
assert.ok(visita);

const ficha = (extra: Record<string, string> = {}) => {
  const d = new FormData();
  const base: Record<string, string> = {
    // Otro liceo a propósito: la visita manda y lo tiene que corregir.
    liceo_id: otroLiceo.id,
    nombre: "Zzprueba Reclutado Temporal",
    fecha_nacimiento: "2009-05-10",
    telefono: "809-555-0101",
    historia_de_vida: "Vive con su abuela y camina al liceo.",
    con_quien_vive: "Abuela",
    contacto_emergencia_nombre: "Abuela",
    contacto_emergencia_telefono: "809-555-0102",
    madre_nombre: "Madre Prueba",
    ...extra,
  };

  for (const [k, v] of Object.entries(base)) d.set(k, v);

  return d;
};

let estudianteId: string | undefined;
let fallo: unknown = null;

try {
  const sinDatos = await guardarReclutadoEnBase(profesorA, ficha({ historia_de_vida: "", telefono: "" }));
  assert.equal(sinDatos.estado, "invalido");
  assert.deepEqual(sinDatos.faltan, ["telefono", "historia_de_vida"]);
  console.log("✓ el servidor exige los obligatorios del reclutamiento y dice cuáles faltan");

  const ajena = await guardarReclutadoEnBase(profesorB, ficha({ visita_id: visita.id }));
  assert.equal(ajena.estado, "no_permitido", "otro profesor no recluta desde una visita ajena");
  console.log("✓ un profesor no puede reclutar desde la visita de otro");

  const r = await guardarReclutadoEnBase(profesorA, ficha({ visita_id: visita.id }));
  assert.equal(r.estado, "ok");
  assert.equal(r.esNuevo, true);
  assert.ok(r.id);
  estudianteId = r.id;
  const idCreado = r.id;

  const fila = await consultarUna<{ visita_reclutamiento_id: string; liceo_id: string; estado: string; reclutado_por: string }>(
    `SELECT visita_reclutamiento_id::text, liceo_id::text, estado::text, reclutado_por::text FROM estudiante WHERE id = $1`,
    [estudianteId],
  );
  assert.deepEqual(fila, { visita_reclutamiento_id: visita.id, liceo_id: liceo.id, estado: "reclutado", reclutado_por: profesorA.usuarioId });
  console.log("✓ la ficha queda enlazada a la visita, en el liceo de la visita y en «reclutado»");

  const [propia] = await cargarCandidatos(profesorA, estudianteId);
  assert.ok(propia, "el profesor ve su ficha");
  assert.equal(propia.visita_id, visita.id);
  assert.equal(propia.visita_fecha, "2026-12-01");
  assert.equal(propia.ficha.madre_nombre, "Madre Prueba");
  // Clave llenas: fecha, teléfono, historia, con quién vive, familia y contacto → 6 de 12.
  assert.deepEqual(
    { ...completitud(propia.ficha), faltan: undefined },
    { llenos: 6, total: 12, faltan: undefined },
  );
  console.log("✓ la ficha cargada trae la visita y la completitud es 6/12");

  assert.equal((await cargarCandidatos(profesorB, estudianteId)).length, 0, "otro profesor no la ve");
  assert.equal((await cargarCandidatos(director, estudianteId)).length, 1, "el director la ve");
  console.log("✓ el profesor ve solo sus reclutados; el director, todos");

  const edicionAjena = await guardarReclutadoEnBase(profesorB, ficha({ id: idCreado }));
  assert.equal(edicionAjena.estado, "no_permitido");
  // Al editar solo se exigen nombre y liceo: una ficha vieja se puede corregir sin rehacerla.
  const edicion = await guardarReclutadoEnBase(
    profesorA,
    ficha({ id: idCreado, liceo_id: liceo.id, telefono: "", historia_de_vida: "", motivo_beca: "Quiere ser ingeniera", genero: "femenino" }),
  );
  assert.equal(edicion.estado, "ok");
  const [editada] = await cargarCandidatos(profesorA, estudianteId);
  assert.equal(editada.visita_id, visita.id, "editar no borra el enlace a la visita");
  assert.equal(completitud(editada.ficha).llenos, 6, "−teléfono −historia +motivo +género");
  console.log("✓ editar conserva la visita, solo el dueño edita y la completitud se recalcula");
} catch (error) {
  fallo = error;
} finally {
  if (estudianteId) await consultarUna(`DELETE FROM estudiante WHERE id = $1`, [estudianteId]);
  await consultarUna(`DELETE FROM habitudes_visita_evidencia WHERE id = $1`, [visita.id]);
  await consultarUna(`DELETE FROM habitudes_liceo WHERE id = ANY($1::uuid[])`, [[liceo.id, otroLiceo.id]]);
  await pool.end();
}

if (fallo) {
  console.error(fallo);
  process.exit(1);
}
console.log("\n✓ Reclutamiento desde la visita: todas las pruebas pasan");

// Habitudes: cada facilitador con lo suyo (candidatos y visitas). Todo en una transacción que se deshace.
// Uso: npx tsx scripts/probar-habitudes-alcance-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

const { enTransaccion } = await import("../src/lib/db");
const { cargarCandidatos } = await import("../src/server/habitudes/reclutamiento-nucleo");
const { crearCandidatoMinimo, estudiantesParaSolicitud, puedeNombrarEstudiante } = await import("../src/server/solicitudes/consultas");
const { guardarVisitaPropia, visitaPropiaAbierta } = await import("../src/server/habitudes/visita-propia");
const { proveedorHabitudes } = await import("../src/server/prioridades/providers/habitudes");

await enPrueba(async (una) => {
  const persona = async (rol: "habitudes" | "dir_habitudes" | "admin", nombre: string) => ({
    id: String((await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', $1, id FROM rol WHERE nombre = $2 RETURNING id", [nombre, rol])).id),
    nombre,
    rol,
  });
  const ana = await persona("habitudes", "Zz Ana");
  const beto = await persona("habitudes", "Zz Beto");
  const dirige = await persona("dir_habitudes", "Zz Dirige");
  const admin = await persona("admin", "Zz Admin");
  const ficha = async (estado: string, de: string | null) => String((await una("INSERT INTO estudiante (nombre, estado, reclutado_por) VALUES ('Zz Ficha', $1::estado_estudiante, $2) RETURNING id", [estado, de])).id);

  const deAna = await enTransaccion((c) => crearCandidatoMinimo(c, "Zz Nueva", ana));
  const deBeto = await ficha("reclutado", beto.id);
  const suelto = await ficha("reclutado", null);
  const ids = async (q: typeof ana) => new Set((await estudiantesParaSolicitud(true, q)).map((e) => e.id));

  const veAna = await ids(ana);
  assert.deepEqual([veAna.has(deAna), veAna.has(deBeto), veAna.has(suelto)], [true, false, false]);
  const veDirige = await ids(dirige);
  assert.ok(veDirige.has(deAna) && veDirige.has(deBeto) && veDirige.has(suelto));
  console.log("✓ la lista para postular: cada facilitador los suyos, la dirección todos");
  assert.ok((await cargarCandidatos({ usuarioId: ana.id, nombre: ana.nombre, esDirector: false })).some((f) => f.id === deAna));
  console.log("✓ el candidato creado al postular queda en Reclutamiento de quien lo trajo");
  const nombra = (id: string, q: typeof ana) => enTransaccion((c) => puedeNombrarEstudiante(c, id, q));
  assert.deepEqual([await nombra(deAna, ana), await nombra(deBeto, ana), await nombra(deBeto, dirige), await nombra(deBeto, admin)], [true, false, true, true]);
  console.log("✓ y el servidor rechaza nombrar al de otro aunque llegue su id");

  const retirado = await ficha("retirado", null);
  const retiradoSuyo = await ficha("retirado", ana.id);
  const director = new Set((await cargarCandidatos({ usuarioId: dirige.id, nombre: dirige.nombre, esDirector: true })).map((f) => f.id));
  assert.deepEqual([director.has(retirado), director.has(retiradoSuyo)], [false, true]);
  console.log("✓ un retirado que no vino por Habitudes no aparece en Reclutamiento");

  const liceo = String((await una("INSERT INTO habitudes_liceo (nombre) VALUES ('Zz Liceo') RETURNING id")).id);
  const visita = async (estado: string, de = ana.id) => String((await una("INSERT INTO habitudes_visita_evidencia (liceo_id, facilitador_id, fecha_visita, tema_impartido, estudiantes_impactados, estado) VALUES ($1, $2, '2026-12-01', 'Zz', 5, $3) RETURNING id", [liceo, de, estado])).id);
  const borrador = await visita("borrador");
  const hecha = await visita("completada");
  const auditada = await visita("auditada");
  const cambios = { liceoId: liceo, fecha: "2026-12-02", tema: "Zz tema", tanda: "matutina", estudiantes: 9, observaciones: "", latitud: null, longitud: null };

  const tarjetas = await proveedorHabitudes.getItems({ userId: ana.id, rol: "habitudes", hoy: "2026-12-03" } as never);
  const destino = (id: string) => tarjetas.find((t) => t.id.endsWith(id))?.href;
  assert.equal(destino(borrador), `/habitudes/visitas/registrar?visita=${borrador}`);
  assert.equal(destino(hecha), `/habitudes/visitas/registrar?visita=${hecha}`);
  assert.equal(destino(auditada), undefined);
  console.log("✓ las tarjetas de Inicio llevan a la visita que hay que terminar; la auditada no molesta");

  assert.equal((await visitaPropiaAbierta(borrador, ana.id))?.estado, "borrador");
  assert.equal(await visitaPropiaAbierta(borrador, beto.id), null);
  assert.equal(await visitaPropiaAbierta(auditada, ana.id), null);
  assert.equal(await guardarVisitaPropia(borrador, beto.id, [], cambios), false);
  assert.equal(await guardarVisitaPropia(borrador, ana.id, ["zz/1"], cambios), true);
  const v = await una("SELECT estado, estudiantes_impactados AS n, cardinality(fotos_urls) AS f FROM habitudes_visita_evidencia WHERE id = $1", [borrador]);
  assert.deepEqual({ ...v }, { estado: "completada", n: 9, f: 1 });
  assert.equal(await guardarVisitaPropia(hecha, ana.id, ["zz/1"], cambios), false);
  assert.equal(await guardarVisitaPropia(hecha, ana.id, [], null), false);
  assert.equal(await guardarVisitaPropia(hecha, ana.id, Array(8).fill("zz/1"), null), true);
  assert.equal(await guardarVisitaPropia(hecha, ana.id, ["zz/9"], null), false);
  assert.equal(await guardarVisitaPropia(auditada, ana.id, ["zz/1"], null), false);
  console.log("✓ el borrador se termina, la registrada solo gana fotos (hasta 8) y la auditada no se toca");
});

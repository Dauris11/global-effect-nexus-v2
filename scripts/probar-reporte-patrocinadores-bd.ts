// Reporte de Patrocinadores y cobertura de becas, en una transacción que se deshace.
// Uso: npx tsx scripts/probar-reporte-patrocinadores-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const r = await import("../src/server/reportes/patrocinadores");
  const { claveDia } = await import("../src/lib/fechas");
  const hoy = claveDia();
  const mas = (n: number) => new Date(Date.parse(`${hoy}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const deTipo = async () => (await r.patrocinioPorTipo()).find((x) => x.tipo === "otro") ?? { patrocinadores: 0, conBecados: 0, becados: 0 };

  const [antes, tipoAntes] = [await r.cifrasDePatrocinio(), await deTipo()];
  const patrocinador = async (nombre: string) => (await una("INSERT INTO patrocinador (nombre, tipo, estado) VALUES ($1, 'otro', 'activo') RETURNING id", [nombre])).id;
  const estudiante = async (nombre: string, estado: string) => (await una("INSERT INTO estudiante (nombre, tipo, estado, universidad) VALUES ($1, 'becado', $2::estado_estudiante, 'Zz Universidad') RETURNING id", [nombre, estado])).id;
  const asignar = (e: string, p: string, estado: string, fin: string | null) =>
    una("INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto, fecha_inicio, fecha_fin, estado) VALUES ($1, $2, 0, '2020-01-01', $3::date, $4)", [e, p, fin, estado]);

  const p = await patrocinador("Zz con becados");
  await patrocinador("Zz sin becados");
  await asignar(await estudiante("Zz vencido", "activo"), p, "activo", mas(-1));
  await asignar(await estudiante("Zz pronto", "activo"), p, "activo", mas(30));
  await asignar(await estudiante("Zz vigente", "activo"), p, "activo", mas(31));
  await asignar(await estudiante("Zz pausado", "activo"), p, "pausado", mas(5)); // no cuenta: lo beca la Fundación sola
  await asignar(await estudiante("Zz graduado", "graduado"), p, "activo", mas(5)); // no es becado activo

  const c = await r.cifrasDePatrocinio();
  assert.deepEqual([c.activos - antes.activos, c.conBecados - antes.conBecados, c.becadosPatrocinados - antes.becadosPatrocinados, c.soloFundacion - antes.soloFundacion], [2, 1, 3, 1]);
  const t = await deTipo();
  assert.deepEqual([t.patrocinadores - tipoAntes.patrocinadores, t.conBecados - tipoAntes.conBecados, t.becados - tipoAntes.becados], [2, 1, 3], "quien no acompaña a nadie también sale en su tipo");
  assert.equal((await r.patrocinioPorTipo()).reduce((n, x) => n + x.patrocinadores, 0), c.activos);
  assert.equal((await r.patrocinadoresPorEstado()).find((x) => x.estado === "activo")!.total, c.activos);

  const uni = await r.coberturaPorUniversidad();
  assert.deepEqual(uni.find((u) => u.nombre === "Zz Universidad"), { nombre: "Zz Universidad", becados: 4, conPatrocinador: 3 });
  assert.equal(uni.reduce((n, u) => n + u.conPatrocinador, 0), c.becadosPatrocinados);
  assert.equal(uni.reduce((n, u) => n + u.becados, 0), c.becadosPatrocinados + c.soloFundacion, "con patrocinador + solo la Fundación = becados activos");

  const fin = (await r.patrociniosConFin()).filter((f) => f.estudiante.startsWith("Zz"));
  assert.deepEqual(fin.map((f) => [f.estudiante, f.situacion]), [["Zz vencido", "vencido"], ["Zz pronto", "pronto"], ["Zz vigente", "vigente"]]);
  assert.deepEqual((await r.patrociniosDeNoActivos()).filter((f) => f.estudiante.startsWith("Zz")).map((f) => f.estado), ["graduado"]);
  console.log("✓ reporte de Patrocinadores: tipos, cobertura y vencimientos cuadran, nada guardado");
});

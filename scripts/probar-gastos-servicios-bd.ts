// Gastos, topes y avisos de los servicios, en una transacción que se deshace.
// Uso: npx tsx scripts/probar-gastos-servicios-bd.ts
import assert from "node:assert/strict";

import { avisosDeGasto, cifraDeMedida, costoAlMes, esPlanPro, totalDelMes, type GastoServicio } from "../src/lib/gastos-servicios";
import { enPrueba } from "./base-en-transaccion";

const s = (clave: GastoServicio["clave"], gasto: number | null, tope: number | null, medidas: GastoServicio["medidas"] = []): GastoServicio => ({ clave, gasto, origen: "medido", tope, medidas });

assert.equal(costoAlMes(120, "anual"), 10);
assert.equal(costoAlMes(25, "ninguna"), null, "por uso no tiene precio fijo");
assert.equal(esPlanPro({ clave: "supabase", plan: "Plan Pro", pagador: null, cada: "mensual", renueva_en: null }), true);
assert.equal(esPlanPro({ clave: "supabase", plan: "Provisional", pagador: null, cada: "ninguna", renueva_en: null }), false);
assert.equal(cifraDeMedida("base", 57_265_299, "es-DO"), "57.3 MB");
assert.deepEqual(avisosDeGasto([s("cloudflare", 3.99, 5)], null), [], "a menos del 80 % calla");
assert.deepEqual(avisosDeGasto([s("cloudflare", 4, 5)], null).map((a) => a.nivel), ["cerca"], "al 80 % avisa");
assert.deepEqual(avisosDeGasto([s("cloudflare", 5, 5)], null).map((a) => a.nivel), ["alcanzado"]);
assert.deepEqual(avisosDeGasto([s("vercel", null, 5)], 10), [], "sin gasto anotado no se inventa uno");
assert.deepEqual(
  avisosDeGasto([s("cloudflare", 4, 5), s("resend", null, null, [{ clave: "correosHoy", valor: 100, limite: 100 }, { clave: "correosFallidos", valor: 900, limite: null }])], 4).map((a) => `${a.servicio}:${a.medida}:${a.nivel}`),
  ["total:gasto:alcanzado", "resend:correosHoy:alcanzado", "cloudflare:gasto:cerca"],
  "lo más lleno primero; lo que no tiene cuota no avisa",
);

await enPrueba(async (una) => {
  const { gastosPorAvisar } = await import("../src/server/prioridades/providers/servicios-externos");
  const { filtrarVisibles } = await import("../src/lib/prioridades/visibilidad");
  const { responsabilidadesPorDefecto } = await import("../src/lib/prioridades/defaults");
  const { calcular } = await import("../src/lib/prioridades/score");
  const { diaEnRD } = await import("../src/lib/fechas");
  const hoy = "2026-12-24";
  const items = gastosPorAvisar(avisosDeGasto([s("cloudflare", 4.5, 5), s("resend", null, null, [{ clave: "correosHoy", valor: 100, limite: 100 }])], null), hoy);

  assert.deepEqual(items.map((i) => i.id), ["gasto_servicio:2026-12-24:alcanzado:resend:correosHoy", "gasto_servicio:2026-12:cerca:cloudflare:gasto"]);
  assert.equal(items[1].contexto, "Gasto: US$4.50 de US$5.00 (90 %)");
  for (const rol of ["owner", "developer", "admin", "contabilidad", "docente"] as const)
    assert.equal(
      filtrarVisibles(items.map((i) => calcular(i, hoy, diaEnRD)), { userId: "x", rol, responsabilidades: responsabilidadesPorDefecto(rol), hoy }, diaEnRD).length,
      rol === "owner" || rol === "developer" ? 2 : 0,
      rol,
    );

  const { guardarMontosEn, historialDeUso, leerMontos, montosDeServicios, panelDeGastos } = await import("../src/server/servicios/gastos");
  const { guardarPlanEn } = await import("../src/server/servicios/planes");
  const { enTransaccion } = await import("../src/lib/db");
  const por = (await una("SELECT id FROM usuario LIMIT 1")).id as string;
  const leer = (clave: string, costo: string, tope: string) => {
    const f = new FormData();
    f.set("costo", costo);
    f.set("tope", tope);
    return leerMontos(clave, f);
  };

  assert.deepEqual(leer("vercel", "20", ""), { costo: 20, tope: null });
  assert.deepEqual(leer("vercel", "12,5", "30"), { costo: 12.5, tope: 30 }, "coma decimal");
  for (const malo of ["-1", "abc", "1e3", "99999"]) assert.equal(leer("vercel", malo, ""), "monto", malo);
  assert.equal(leer("vercel", "", "0"), "monto", "un tope de cero avisaría siempre");

  await enTransaccion(async (c) => {
    for (const x of ["cloudflare", "supabase", "vercel", "total"]) await guardarMontosEn(c, x, { costo: null, tope: null }, por);
    await guardarPlanEn(c, { clave: "supabase", plan: "Pro", pagador: null, cada: "mensual", renueva_en: "2027-01-05" }, por);
    await guardarMontosEn(c, "supabase", { costo: 25, tope: 26 }, por);
    await guardarMontosEn(c, "total", { tope: 60 }, por);
    await guardarPlanEn(c, { clave: "vercel", quitar: true }, por);
  });
  assert.equal((await montosDeServicios()).cloudflare.tope, 5, "sin guardar nada, el de fábrica");
  await una(`INSERT INTO ai_uso (usuario_id, rol, agente_clave, modelo, tokens_entrada, tokens_salida) VALUES ($1, 'owner', 'agente_admin', 'claude-haiku-5-5', 1000000, 1000000)`, [por]);
  const panel = await panelDeGastos();
  const de = (clave: string) => panel.servicios.find((x) => x.clave === clave)!;

  assert.deepEqual([de("supabase").gasto, de("supabase").origen, de("supabase").tope, panel.topeTotal], [25, "anotado", 26, 60]);
  assert.equal(de("supabase").medidas.find((m) => m.clave === "base")!.limite, 8e9, "con plan Pro, el límite de Pro");
  assert.ok(de("supabase").medidas.every((m) => m.valor > 0), "la base responde de verdad");
  const medida = (clave: string) => de("cloudflare").medidas.find((m) => m.clave === clave)!.valor;
  assert.ok(medida("gastoClaude") >= 0.6 && medida("gastoClaude") < 1, "1 M de entrada y 1 M de salida de Haiku son US$0.60");
  assert.equal(de("cloudflare").gasto, medida("gastoClaude") + medida("gastoVoz"), "una sola factura");
  assert.equal(new Set(panel.servicios.map((x) => x.clave)).size, 5, "cinco proveedores, sin repetir");
  assert.equal(de("vercel").gasto, null, "sin anotar no es cero");
  assert.equal(totalDelMes(panel.servicios), panel.servicios.reduce((a, x) => a + (x.gasto ?? 0), 0));
  const historial = await historialDeUso();

  assert.equal(historial.length, 6);
  assert.equal(historial.at(-1)!.ia, medida("gastoClaude"), "el mes en curso coincide con el panel");
  console.log("✓ gastos, topes, cuotas y avisos; nada guardado");
});

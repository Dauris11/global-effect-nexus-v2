// Plan contratado de los servicios externos, en una transacción que se deshace.
// Uso: npx tsx scripts/probar-plan-servicio-bd.ts
import assert from "node:assert/strict";

import { proximaRenovacion } from "../src/lib/servicios-externos";
import { enPrueba } from "./base-en-transaccion";

assert.equal(proximaRenovacion("2026-01-31", "mensual", "2026-02-10"), "2026-02-28");
assert.equal(proximaRenovacion("2026-01-31", "mensual", "2026-03-01"), "2026-03-31", "vuelve al 31");
assert.equal(proximaRenovacion("2026-01-15", "mensual", "2026-12-15"), "2026-12-15", "el mismo día cuenta");
assert.equal(proximaRenovacion("2026-01-15", "mensual", "2026-12-16"), "2027-01-15");
assert.equal(proximaRenovacion("2024-02-29", "anual", "2026-12-24"), "2027-02-28");
assert.equal(proximaRenovacion("2027-05-01", "anual", "2026-12-24"), "2027-05-01", "una futura no se toca");
assert.equal(proximaRenovacion(null, "ninguna", "2026-12-24"), null);

await enPrueba(async (una) => {
  const { renovacionesPorAvisar } = await import("../src/server/prioridades/providers/servicios-externos");
  const { filtrarVisibles } = await import("../src/lib/prioridades/visibilidad");
  const { responsabilidadesPorDefecto } = await import("../src/lib/prioridades/defaults");
  const { calcular } = await import("../src/lib/prioridades/score");
  const { diaEnRD } = await import("../src/lib/fechas");
  const planes = {
    vercel: { clave: "vercel", plan: "Pro", pagador: "Ana", cada: "mensual", renueva_en: "2026-01-15" },
    ionos: { clave: "ionos", plan: "Dominio", pagador: null, cada: "anual", renueva_en: "2026-03-10" },
    cloudflare: { clave: "cloudflare", plan: "Por uso", pagador: null, cada: "ninguna", renueva_en: null },
  } as const;
  const ids = (hoy: string) => renovacionesPorAvisar(planes, hoy).map((i) => i.id);

  assert.deepEqual(ids("2027-01-07"), [], "a 8 días lo mensual aún no avisa");
  assert.deepEqual(ids("2027-01-08"), ["renovacion_servicio:2027-01-15:vercel"], "a 7 días sí");
  assert.deepEqual(ids("2027-01-15"), ["renovacion_servicio:2027-01-15:vercel"], "y el mismo día");
  assert.deepEqual(ids("2027-01-16"), [], "al día siguiente se va solo");
  assert.deepEqual(ids("2027-02-07"), [], "a 31 días lo anual no avisa");
  assert.deepEqual(ids("2027-02-08"), ["renovacion_servicio:2027-02-15:vercel", "renovacion_servicio:2027-03-10:ionos"], "a 30 días sí");
  const [aviso] = renovacionesPorAvisar(planes, "2027-01-08").map((i) => calcular(i, "2027-01-08", diaEnRD));
  assert.equal(aviso.contexto, "Plan Pro · Lo paga Ana");
  for (const rol of ["owner", "developer", "admin", "contabilidad", "docente"] as const)
    assert.equal(filtrarVisibles([aviso], { userId: "x", rol, responsabilidades: responsabilidadesPorDefecto(rol), hoy: "2027-01-08" }, diaEnRD).length, rol === "owner" || rol === "developer" ? 1 : 0, rol);

  const { guardarPlanEn, leerPlan, planesDeServicios } = await import("../src/server/servicios/planes");
  const { enTransaccion } = await import("../src/lib/db");
  const por = (await una("SELECT id FROM usuario LIMIT 1")).id as string;
  const leer = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ clave: "supabase", plan: "Pro", pagador: "", cada: "ninguna", renueva_en: "", ...o })) f.set(k, v);
    return leerPlan(f);
  };
  const guardar = async (o: Record<string, string>) => {
    const r = leer(o);
    assert.ok("ok" in r, JSON.stringify(r));
    return enTransaccion((c) => guardarPlanEn(c, r.ok, por));
  };

  assert.deepEqual(leer({ clave: "inventado" }), { error: "invalido" });
  assert.deepEqual(leer({ clave: "esri" }), { error: "invalido" }, "sin panel no hay plan");
  assert.deepEqual(leer({ plan: "", pagador: "Ana" }), { error: "falta_plan" });
  assert.deepEqual(leer({ cada: "mensual" }), { error: "falta_fecha" });
  assert.deepEqual(leer({ cada: "anual", renueva_en: "2027-02-31" }), { error: "falta_fecha" });
  assert.deepEqual(leer({ pagador: "Visa 4242 4242-4242 4242" }), { error: "tarjeta" });

  await guardar({ plan: "", cada: "ninguna" }); // se parte de cero, aunque ya haya algo anotado
  assert.equal(await guardar({ pagador: " La  Fundación ", cada: "mensual", renueva_en: "2027-01-05" }), null);
  const esperado = { clave: "supabase", plan: "Pro", pagador: "La Fundación", cada: "mensual", renueva_en: "2027-01-05" };
  assert.deepEqual((await planesDeServicios()).supabase, esperado);
  assert.deepEqual(await guardar({ plan: "Free", renueva_en: "2027-01-05" }), esperado, "devuelve lo de antes");
  assert.equal((await planesDeServicios()).supabase!.renueva_en, null, "sin renovación no guarda fecha");
  await guardar({ plan: "" });
  assert.equal((await planesDeServicios()).supabase, undefined, "vaciarlo lo quita");
  console.log("✓ plan de los servicios: guarda, valida y quita; nada guardado");
});

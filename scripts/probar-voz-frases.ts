// Cortes por pausa y orden de lo transcrito, sin micrófono. Uso: npx tsx scripts/probar-voz-frases.ts
import assert from "node:assert/strict";

import { colaEnOrden, detectorDeFrases } from "../src/lib/deteccion-voz";
import { RESPUESTA_BORRADA, esPregunta, posicionesPreguntas, textoParaCerrar } from "../src/lib/guia-entrevista";

const PASO = 60;
const ajustes = { silencioMs: 600, maximoMs: 10_000, vacioMs: 4_000 };
/** Pasa tramos [volumen, ms] y devuelve en qué momento hubo cada corte. */
function pasar(tramos: [number | null, number][], a = ajustes) {
  const d = detectorDeFrases(a);
  const cortes: { en: number; tipo: string }[] = [];
  let en = 0;

  for (const [volumen, ms] of tramos)
    for (let i = 0; i < ms; i += PASO) {
      en += PASO;
      const tipo = d.medir(volumen, PASO);

      if (tipo) {
        cortes.push({ en, tipo });
        d.reiniciar();
      }
    }

  return cortes;
}

const dos = pasar([[0.001, 600], [0.1, 1800], [0.001, 900], [0.1, 1200], [0.001, 900]]);
assert.deepEqual(dos.map((c) => c.tipo), ["frase", "frase"]);
assert.ok(dos[0].en >= 3000 && dos[0].en <= 3120, `la frase se cierra a los 0.6 s de callar: ${dos[0].en}`);
assert.deepEqual(pasar([[0.1, 900], [0.001, 300], [0.1, 900], [0.001, 700]]).length, 1, "una pausa corta no parte la frase");
assert.deepEqual(pasar([[0.001, 8400]]).map((c) => c.tipo), ["vacio", "vacio"], "el silencio no se transcribe");
assert.deepEqual(pasar([[0.001, 1200], [0.2, 60], [0.001, 1500]]), [], "un golpe no es una frase");
assert.equal(pasar([[0.1, 10_500]])[0].tipo, "frase", "sin pausas se corta al máximo");
assert.equal(pasar([[null, 10_500]])[0].tipo, "frase", "sin poder medir el volumen también se transcribe");
assert.deepEqual(pasar([[0.02, 12_000], [0.12, 1800], [0.02, 900]]).at(-1)?.tipo, "frase", "con un abanico de fondo también se oye la pausa");
console.log("✓ las frases se cortan en las pausas, sin golpes ni silencios");

const salida: string[] = [];
const cola = colaEnOrden((t) => salida.push(t));
const [a, b, c] = [cola.turno(), cola.turno(), cola.turno()];

cola.poner(c, "tres");
cola.poner(b, "");
assert.deepEqual(salida, []);
cola.poner(a, "uno");
assert.deepEqual(salida, ["uno", "tres"]);
console.log("✓ el texto sale en el orden en que se dijo, aunque una frase falle");

const dicho = "¿Cuántas personas viven en tu casa? Vivimos cinco: mis padres y mis dos hermanos. ¿Cuál es tu materia favorita?";
const pos = posicionesPreguntas(dicho);
assert.ok(esPregunta(dicho, pos.get("personas_casa")!) && esPregunta(dicho, pos.get("materia_favorita")!));
assert.ok(!esPregunta(dicho, pos.get("hermanos")!), "mencionar a los hermanos no es preguntar por ellos");
const sinPunto = "¿Cuántas personas viven en tu casa? vivimos mis padres y mis dos hermanos ¿Cuál es tu materia favorita?";
assert.ok(!esPregunta(sinPunto, posicionesPreguntas(sinPunto).get("hermanos")!), "tampoco sin punto al final");
const luego = `${dicho} Matemáticas. ¿Tus hermanos estudian?`;
assert.ok(esPregunta(luego, posicionesPreguntas(luego).get("hermanos")!), "si después se pregunta, manda la pregunta");
assert.ok(esPregunta("cuantos viven en tu casa", 0), "sin signos vale como pregunta");
console.log("✓ lo mencionado en una respuesta no corta la respuesta");

const cierre = textoParaCerrar({ nombre: RESPUESTA_BORRADA, madre: "Ana" }, "me llamo Zz", 5000);
assert.ok(cierre.includes(RESPUESTA_BORRADA) && cierre.indexOf(RESPUESTA_BORRADA) < cierre.indexOf("me llamo Zz"));
console.log("✓ una respuesta que el profesor vació no se vuelve a sacar de lo transcrito");

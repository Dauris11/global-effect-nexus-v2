// Calificación de exámenes (src/lib/examenes.ts), sin base de datos.
// Uso: npx tsx scripts/probar-examenes.ts
export {};

const ex = await import("../src/lib/examenes");
type P = import("../src/lib/examenes").Pregunta;

let fallos = 0;
const prueba = (nombre: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "✓" : "✗"} ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallos++;
};
const p = (tipo: P["tipo"], datos: P["datos"], clave: P["clave"], puntos = 4): P => ({
  id: "p", tipo, enunciado: "¿?", puntos, datos, clave, explicacion: null,
});

const vf = p("verdadero_falso", {}, { valor: true });
prueba("V/F correcta", ex.calificar(vf, { valor: true }).puntos === 4);
prueba("V/F incorrecta", ex.calificar(vf, { valor: false }).puntos === 0);
prueba("V/F sin responder", ex.calificar(vf, null).puntos === 0);

const opciones = [{ id: "a", texto: "A" }, { id: "b", texto: "B" }, { id: "c", texto: "C" }, { id: "d", texto: "D" }];
const unica = p("seleccion_unica", { opciones }, { correctas: ["b"] });
prueba("única correcta", ex.calificar(unica, { elegidas: ["b"] }).correcta === true);
prueba("única con dos marcadas no vale", ex.calificar(unica, { elegidas: ["b", "a"] }).puntos === 0);

const multiple = p("seleccion_multiple", { opciones }, { correctas: ["a", "c"] });
prueba("múltiple completa", ex.calificar(multiple, { elegidas: ["a", "c"] }).puntos === 4);
prueba("múltiple a medias", ex.calificar(multiple, { elegidas: ["a"] }).puntos === 2);
prueba("múltiple marcar todas no regala", ex.calificar(multiple, { elegidas: ["a", "b", "c", "d"] }).puntos === 0);
prueba("múltiple una bien y una mal = 0", ex.calificar(multiple, { elegidas: ["a", "b"] }).puntos === 0);

const completar = p("completar", {}, { aceptadas: ["Juan Pablo Duarte", "Duarte"] });
prueba("completar sin tildes ni mayúsculas", ex.calificar(completar, { texto: "  duarte. " }).correcta === true);
prueba("completar con tilde", ex.calificar(p("completar", {}, { aceptadas: ["corazón"] }), { texto: "Corazon" }).correcta === true);
prueba("completar vacío", ex.calificar(completar, { texto: "   " }).puntos === 0);

const frase = ex.parsearFrase("La capital es [Santo Domingo|SD] y el río es [Ozama].");
prueba("frase con dos huecos", frase?.huecos.length === 2 && frase?.partes.length === 3);
prueba("frase ida y vuelta", !!frase && ex.fraseConHuecos(frase.partes, frase.huecos) === "La capital es [Santo Domingo|SD] y el río es [Ozama].");
prueba("frase sin huecos es inválida", ex.parsearFrase("sin huecos") === null);
const llenar = p("llenar_frase", { partes: frase!.partes }, { huecos: frase!.huecos }, 3);
prueba("frase un hueco de dos", ex.calificar(llenar, { huecos: ["sd", "Yaque"] }).puntos === 1.5);
prueba("frase completa", ex.calificar(llenar, { huecos: ["Santo domingo", "ozama"] }).correcta === true);

const ejercicio = p("ejercicio", {}, { numero: 3.5, tolerancia: 0.1 });
prueba("ejercicio con coma", ex.calificar(ejercicio, { texto: "3,55" }).correcta === true);
prueba("ejercicio fuera de tolerancia", ex.calificar(ejercicio, { texto: "3.7" }).puntos === 0);
prueba("ejercicio texto basura", ex.calificar(ejercicio, { texto: "tres" }).puntos === 0);
prueba("ejercicio sin número es manual", ex.calificar(p("ejercicio", {}, {}), { texto: "x" }).puntos === null);
prueba("archivo es manual", ex.esManual(p("archivo", {}, {})));

prueba("paraEstudiante quita la clave", !("clave" in ex.paraEstudiante(unica)));

prueba("validar: única con dos correctas", ex.validarPregunta({ ...unica, clave: { correctas: ["a", "b"] } }) === "una_correcta");
prueba("validar: opción vacía", ex.validarPregunta({ ...unica, datos: { opciones: [{ id: "a", texto: " " }, { id: "b", texto: "B" }] } }) === "opciones");
prueba("validar: correcta que no existe", ex.validarPregunta({ ...unica, clave: { correctas: ["z"] } }) === "sin_correcta");
prueba("validar: V/F sin clave", ex.validarPregunta(p("verdadero_falso", {}, {})) === "sin_correcta");
prueba("validar: buena", ex.validarPregunta(multiple) === null);

const intentos = [
  { numero: 1, puntos: 8, puntosPosibles: 10, entregado: true },
  { numero: 2, puntos: 6, puntosPosibles: 10, entregado: true },
  { numero: 3, puntos: null, puntosPosibles: 10, entregado: false },
];
prueba("cuenta el mejor", ex.intentoQueCuenta(intentos, "mejor")?.numero === 1);
prueba("cuenta el último entregado", ex.intentoQueCuenta(intentos, "ultimo")?.numero === 2);
prueba("escala a 100", ex.escalarNota(7, 10, 100) === 70);
prueba("escala sin posibles", ex.escalarNota(7, 0, 100) === 0);

const ahora = new Date("2026-12-08T12:00:00Z");
prueba("revisión al cerrar, antes", !ex.puedeVerRevision("al_cerrar", new Date("2026-12-09T00:00:00Z"), ahora));
prueba("revisión al cerrar, después", ex.puedeVerRevision("al_cerrar", new Date("2026-12-08T00:00:00Z"), ahora));
prueba("revisión nunca", !ex.puedeVerRevision("nunca", null, ahora));

const orden = ex.barajar([1, 2, 3, 4, 5, 6], "intento-1");
prueba("barajar es estable", JSON.stringify(orden) === JSON.stringify(ex.barajar([1, 2, 3, 4, 5, 6], "intento-1")));
prueba("barajar conserva todo", [...orden].sort().join() === "1,2,3,4,5,6");

const escrita = p("respuesta_escrita", {}, { modelo: "La fotosíntesis…" });
prueba("respuesta escrita se califica a mano", ex.esManual(escrita) && ex.calificar(escrita, { texto: "algo" }).puntos === null);
prueba("respuesta escrita es válida sin modelo", ex.validarPregunta({ ...p("respuesta_escrita", {}, {}), id: undefined } as never) === null);

const cfg = ex.configDePlantilla({ navegacion: "secuencial", presentacion: "todas", revision: "al_cerrar", intentosMax: 99, duracionMin: 45 });
prueba("plantilla: «solo adelante» fuerza paso a paso", cfg.presentacion === "una");
prueba("plantilla: «al cerrar» pasa a «al entregar» (no trae fecha)", cfg.revision === "al_entregar");
prueba("plantilla: intentos fuera de rango vuelven a 1", cfg.intentosMax === 1 && cfg.duracionMin === 45);
prueba("plantilla: basura da los valores por defecto", ex.configDePlantilla("x").navegacion === "libre" && ex.configDePlantilla(null).mostrarNota);
const varias = ex.configDePlantilla({ navegacion: "secuencial", presentacion: "varias", porPagina: 5 });
prueba("plantilla: «varias» vale con «solo adelante»", varias.presentacion === "varias" && varias.porPagina === 5);
prueba("plantilla: «varias» sin número pasa a una", ex.configDePlantilla({ presentacion: "varias", porPagina: 99 }).presentacion === "una");
prueba("tamaño de pantalla", ex.tamanoDePagina("una", 5, 12) === 1 && ex.tamanoDePagina("varias", 5, 12) === 5 && ex.tamanoDePagina("todas", null, 12) === 12);
prueba("inicio de pantalla", [0, 4, 5, 11].map((n) => ex.inicioDePagina(n, 5)).join() === "0,0,5,10" && ex.inicioDePagina(-1, 5) === 0);
const leidas = ex.preguntasDePlantilla([
  { tipo: "verdadero_falso", enunciado: "¿?", puntos: 2, datos: {}, clave: { valor: false }, explicacion: null },
  { tipo: "verdadero_falso", enunciado: "", puntos: 2, datos: {}, clave: { valor: false } },
  { tipo: "inventado", enunciado: "¿?", puntos: 2 },
  { tipo: "respuesta_escrita", enunciado: "Explica", puntos: 5, datos: {}, clave: {} },
]);
prueba("plantilla: se descartan las preguntas inválidas", leidas.length === 2 && leidas[1].tipo === "respuesta_escrita");
prueba("plantilla: lo que no es lista no trae preguntas", ex.preguntasDePlantilla({}).length === 0);

console.log(fallos === 0 ? "\n✓ exámenes en orden" : `\n✗ ${fallos} fallo(s)`);
process.exit(fallos === 0 ? 0 : 1);

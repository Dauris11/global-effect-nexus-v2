import assert from "node:assert/strict";
import test from "node:test";

import { calcularIndice, intentosDelIndice, leerPuntosPorLetra, minimoParaIndice, textoIndice } from "../src/lib/indice-academico.ts";

const ucateci = { puntosPorLetra: { A: 4, B: 3, C: 2, D: 1, F: 0 }, retiradaCuentaEnDivisor: true, redondeo: "truncar", decimales: 2, repetidas: "ultima", notaAprobatoria: 70, notaRetiradaMaxima: 30 };

test("caso real UCATECI: 746 puntos sobre 209 créditos (206 + 3 de una R) da 3,56", () => {
  // 206 créditos con 746 puntos: 182 cr en A (728) + 6 cr en C (12)… se arma con
  // letras para ejercitar la regla completa.
  const cursadas = [
    { creditos: 182, resultado: "A" }, // 728
    { creditos: 6, resultado: "B" }, // 18  → 746
    { creditos: 18, resultado: "F" }, // 0 puntos, pesa en el divisor
    { creditos: 3, resultado: "R" },
  ];
  const r = calcularIndice(cursadas, ucateci);
  assert.equal(r.puntos, 746);
  assert.equal(r.creditosDivisor, 209);
  assert.equal(r.indice, 3.56);
});

test("sin contar la retirada en el divisor el mismo historial da 3,62", () => {
  const r = calcularIndice(
    [{ creditos: 182, resultado: "A" }, { creditos: 6, resultado: "B" }, { creditos: 18, resultado: "F" }, { creditos: 3, resultado: "R" }],
    { ...ucateci, retiradaCuentaEnDivisor: false },
  );
  assert.equal(r.indice, 3.62);
});

test("redondear en vez de truncar", () => {
  const r = calcularIndice([{ creditos: 209, resultado: "A" }], ucateci);
  assert.equal(r.indice, 4);
  const r2 = calcularIndice([{ creditos: 3, resultado: "A" }, { creditos: 3, resultado: "B" }, { creditos: 3, resultado: "B" }], ucateci);
  assert.equal(r2.indice, 3.33);
  assert.equal(calcularIndice([{ creditos: 3, resultado: "A" }, { creditos: 3, resultado: "A" }, { creditos: 3, resultado: "B" }], { ...ucateci, redondeo: "redondear" }).indice, 3.67);
  assert.equal(calcularIndice([{ creditos: 3, resultado: "A" }, { creditos: 3, resultado: "A" }, { creditos: 3, resultado: "B" }], ucateci).indice, 3.66);
});

test("seminario P con 0 créditos no pesa y una letra desconocida con créditos se avisa", () => {
  const r = calcularIndice([{ creditos: 0, resultado: "P" }, { creditos: 3, resultado: "Z" }, { creditos: 3, resultado: "A" }], ucateci);
  assert.equal(r.indice, 4);
  assert.deepEqual(r.sinRegla, ["Z"]);
});

test("sin créditos no hay índice", () => {
  assert.equal(calcularIndice([], ucateci).indice, null);
});

test("lee la escala de un formulario y rechaza lo raro", () => {
  assert.deepEqual(leerPuntosPorLetra("a=4, B=3,C=2,D=1,F=0"), { A: 4, B: 3, C: 2, D: 1, F: 0 });
  assert.equal(leerPuntosPorLetra("A=cuatro"), null);
  assert.equal(leerPuntosPorLetra("R=1"), null);
  assert.equal(leerPuntosPorLetra(""), null);
});

test("reglamento UCATECI 2025: FI=0 pesa, I/IT/P/NP/R no pesan, redondeo >= 5 sube centésima", () => {
  const ucateci2025 = {
    ...ucateci,
    puntosPorLetra: { A: 4, B: 3, C: 2, D: 1, F: 0, FI: 0 },
    retiradaCuentaEnDivisor: false,
    redondeo: "redondear",
  };
  const r = calcularIndice(
    [
      { creditos: 3, resultado: "A" }, // 12 pts
      { creditos: 3, resultado: "FI" }, // 0 pts, pesa 3 cr
      { creditos: 3, resultado: "R" }, // excluida
      { creditos: 3, resultado: "I" }, // excluida
      { creditos: 3, resultado: "IT" }, // excluida
      { creditos: 3, resultado: "NP" }, // excluida
      { creditos: 0, resultado: "P" }, // excluida
    ],
    ucateci2025,
  );
  assert.equal(r.puntos, 12);
  assert.equal(r.creditosDivisor, 6);
  assert.equal(r.indice, 2);
  assert.deepEqual(r.sinRegla, []);

  // 2.675 → 2.68 (tercera cifra decimal = 5)
  const exacto = calcularIndice(
    [
      { creditos: 27, resultado: "A" }, // 108
      { creditos: 13, resultado: "B" }, // ... Wait: 40 cr, 107 pts => 2.675
    ].slice(0, 0).concat([{ creditos: 27, resultado: "B" }, { creditos: 13, resultado: "C" }]),
    ucateci2025,
  );
  // (27*3 + 13*2) / 40 = (81 + 26) / 40 = 107 / 40 = 2.675 -> 2.68
  assert.equal(exacto.indice, 2.68);
});

test("UASD (0 a 100): un decimal, 30 o menos no pesa y las letras siguen a dos", () => {
  const uasd = { ...ucateci, retiradaCuentaEnDivisor: false, redondeo: "redondear", decimales: 1 };
  // (85×4 + 72×3 + 68×3) / 10 = 76; con 73 en vez de 72: 76,3
  assert.equal(calcularIndice([{ creditos: 4, resultado: "85" }, { creditos: 3, resultado: "73" }, { creditos: 3, resultado: "68" }, { creditos: 5, resultado: "20" }], uasd).indice, 76.3);
  // 235 / 3 = 78,333… → 78,3 y 236 / 3 = 78,666… → 78,7
  assert.equal(calcularIndice(["80", "80", "75"].map((resultado) => ({ creditos: 1, resultado })), uasd).indice, 78.3);
  assert.equal(calcularIndice(["80", "80", "76"].map((resultado) => ({ creditos: 1, resultado })), uasd).indice, 78.7);
  assert.equal(textoIndice(78), "78.0");
  assert.equal(textoIndice(3.5), "3.50");
  assert.equal(minimoParaIndice(62, 3, 60), 60);
  assert.equal(minimoParaIndice(2.5, 3, 2), 2, "manda el de la universidad");
  assert.equal(minimoParaIndice(2.5, 3, null), 3);
  assert.equal(minimoParaIndice(62, 3, null), 70);
  assert.equal(textoIndice(78.33), "78.33");
});

test("repetidas: última, todas y la mejor aprobada", () => {
  const intentos = [
    { codigo: "m1", letra: "C" }, // la más reciente
    { codigo: "M1", letra: "A" },
    { codigo: "M1", letra: "F" },
    { codigo: "M2", letra: "R" },
  ];
  const con = (repetidas) => intentosDelIndice(intentos, { ...ucateci, retiradaCuentaEnDivisor: false, letraMinima: "C", repetidas }).map((i) => i.letra).join("");
  assert.equal(con("ultima"), "C");
  assert.equal(con("todas"), "CAF");
  assert.equal(con("mejor_aprobada"), "AF");
});

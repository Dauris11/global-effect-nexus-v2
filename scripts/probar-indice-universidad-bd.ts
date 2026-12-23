// El índice de cada universidad según su ficha: SQL (`indice_estudiante`) y código tienen que dar lo mismo.
// Se deshace todo. Uso: npx tsx scripts/probar-indice-universidad-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

type Fila = [codigo: string, creditos: number, anio: number, letra: string];

await enPrueba(async (una) => {
  const { catalogoDelEstudiante, recordNativoDelEstudiante } = await import("../src/server/universidades/consultas");
  const { umbralesDeUniversidad } = await import("../src/server/academico/indice");
  const { estudiante } = await becadoDePrueba(una, "Zzindice", false);
  const uni = (await una(`INSERT INTO universidad (siglas, nombre) VALUES ('ZZIND', 'Zz') RETURNING id`)).id;
  const carrera = (await una(`INSERT INTO carrera (universidad_id, nombre) VALUES ($1, 'Zz') RETURNING id`, [uni])).id;
  const pensum = (await una(`INSERT INTO pensum (carrera_id, version) VALUES ($1, 'zz') RETURNING id`, [carrera])).id;

  await una(`UPDATE estudiante SET universidad_id = $2, carrera_id = $3, pensum_id = $4 WHERE id = $1`, [estudiante, uni, carrera, pensum]);

  const caso = async (nombre: string, reglas: string, filas: Fila[], esperado: number) => {
    await una(`UPDATE universidad SET ${reglas} WHERE id = $1`, [uni]);
    await una(`DELETE FROM resultado_materia WHERE estudiante_id = $1`, [estudiante]);
    for (const [codigo, creditos, anio, letra] of filas) {
      await una(`INSERT INTO resultado_materia (estudiante_id, codigo, nombre, creditos, anio, ronda, letra, fuente) VALUES ($1, $2, $2, $3, $4, 1, $5, 'manual')`, [estudiante, codigo, creditos, anio, letra]);
    }
    const sql = Number((await una(`SELECT indice_estudiante($1) AS i`, [estudiante])).i);

    assert.equal(sql, esperado, `${nombre}: SQL`);
    assert.equal((await catalogoDelEstudiante(estudiante)).indice?.indice, esperado, `${nombre}: código`);
    assert.ok(await recordNativoDelEstudiante(estudiante), nombre);
  };

  const LETRAS = `puntos_por_letra = '{"A":4,"B":3,"C":2,"D":1,"F":0}', letra_minima_aprobar = 'C', indice_maximo = 4`;
  // F de 3 créditos repetida con B, más una A de 4 y una retirada.
  const repetida: Fila[] = [["M1", 3, 2025, "F"], ["M1", 3, 2026, "B"], ["M2", 4, 2026, "A"], ["M3", 2, 2026, "R"]];

  await caso("solo la última", `${LETRAS}, retirada_cuenta_en_divisor = false, redondeo_indice = 'redondear', repetidas_indice = 'ultima', decimales_indice = 2`, repetida, 3.57);
  await caso("cuentan todas", `repetidas_indice = 'todas'`, repetida, 2.5);
  await caso("todas, con la retirada en el divisor", `retirada_cuenta_en_divisor = true`, repetida, 2.08);
  await caso("un decimal, cortado", `retirada_cuenta_en_divisor = false, repetidas_indice = 'ultima', redondeo_indice = 'truncar', decimales_indice = 1`, repetida, 3.5);

  // UNPHU, Art. 32: F y D siempre pesan; de las aprobadas, la mejor aunque no sea la última. (0 + 12 + 6 + 4) / 13.
  const nivelada: Fila[] = [["M1", 3, 2023, "F"], ["M1", 3, 2024, "A"], ["M1", 3, 2025, "C"], ["M2", 3, 2025, "C"], ["M2", 3, 2024, "C"], ["M3", 4, 2026, "R"], ["M4", 4, 2026, "D"]];

  await caso("reprobadas y la mejor aprobada", `repetidas_indice = 'mejor_aprobada', decimales_indice = 2`, nivelada, 1.69);
  await caso("mejor aprobada, con la retirada en el divisor", `retirada_cuenta_en_divisor = true`, nivelada, 1.29);
  await caso("UTESA: una décima redondeada", `retirada_cuenta_en_divisor = false, repetidas_indice = 'ultima', redondeo_indice = 'redondear', decimales_indice = 1`, repetida, 3.6);
  await caso("mejor aprobada de 0 a 100", `repetidas_indice = 'mejor_aprobada', nota_retirada_maxima = 30, nota_aprobatoria = 70`, [["M1", 2, 2024, "50"], ["M1", 2, 2025, "90"], ["M1", 2, 2026, "70"]], 70);
  await una(`UPDATE universidad SET repetidas_indice = 'ultima' WHERE id = $1`, [uni]);

  const notas: Fila[] = [["M1", 4, 2026, "85"], ["M2", 3, 2026, "73"], ["M3", 3, 2026, "68"], ["M4", 5, 2026, "35"]];

  // 340 + 219 + 204 = 763; con la de 35 (5 créditos) = 938 entre 15.
  await caso("0 a 100", `redondeo_indice = 'redondear', indice_maximo = 100, nota_retirada_maxima = 30, nota_aprobatoria = 70`, notas, 62.5);
  await caso("0 a 100, retirada hasta 40", `nota_retirada_maxima = 40`, notas, 76.3);
  await una(`UPDATE universidad SET nota_aprobatoria = 65 WHERE id = $1`, [uni]);
  const m3 = (await recordNativoDelEstudiante(estudiante))?.periodos[0].intentos.find((i) => i.codigo === "M3");
  assert.equal(m3?.estado, "aprobada", "68 aprueba si la universidad pide 65");

  // Cargar notas en una universidad de 0 a 100: se guarda el número, nunca la letra.
  const { guardarCalificacionesDe } = await import("../src/server/universidades/calificaciones-nucleo");
  const { leerCalificaciones } = await import("../src/lib/calificaciones");
  const autor = String((await una(`SELECT id FROM usuario ORDER BY created_at LIMIT 1`)).id);
  await una(`DELETE FROM resultado_materia WHERE estudiante_id = $1`, [estudiante]);
  await una(`INSERT INTO pensum_materia (pensum_id, codigo, nombre, creditos) VALUES ($1, 'ZZA101', 'A', 4), ($1, 'ZZA102', 'B', 4), ($1, 'ZZA103', 'C', 4)`, [pensum]);
  const guardar = (lista: string) => guardarCalificacionesDe({ usuarioId: autor, estudianteId: estudiante, periodo: { anio: 2026, ronda: 1 }, items: leerCalificaciones(lista).items });
  assert.equal((await guardar("ZZA101;B")).estado, "invalido", "una letra sola no entra");
  assert.equal((await guardar("ZZA101;N;85\nZZA102;72.5\nZZA103;R")).estado, "ok");
  assert.equal(Number((await una(`SELECT indice_estudiante($1) AS i`, [estudiante])).i), 78.8);

  await una(`UPDATE universidad SET indice_minimo_acumulado = 2.2 WHERE id = $1`, [uni]);
  assert.equal((await umbralesDeUniversidad(estudiante)).acumulado, 2.2);

  await una("SAVEPOINT intento");
  await assert.rejects(una(`UPDATE universidad SET nota_retirada_maxima = 80 WHERE id = $1`, [uni]), /check constraint/);
  await una("ROLLBACK TO SAVEPOINT intento");
});
if (!process.exitCode) console.log("✓ Índice por universidad: base y código dan lo mismo con cada regla");

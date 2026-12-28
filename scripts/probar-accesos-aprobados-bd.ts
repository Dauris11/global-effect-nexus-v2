// Lo que cada quien ve de un estudiante fuera de su expediente: notas (dirección de Habitudes), aviso de riesgo (su profesor),
// contacto (el docente de su clase) y situación (contabilidad). En una transacción que se deshace.
// Uso: npx tsx --env-file=.env.local scripts/probar-accesos-aprobados-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { entrar, reglas } from "./dobles-de-acciones";

const { academicoDelReclutado } = await import("../src/server/habitudes/academico-reclutado");
const { datosDeClase } = await import("../src/server/profesor/detalle-clase");

await enPrueba(async (una) => {
  const regla = reglas(una);
  const cuenta = async (rol: string) => String((await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz', id FROM rol WHERE nombre = $1 RETURNING id", [rol])).id);
  const [ana, beto, dirige] = [await cuenta("habitudes"), await cuenta("habitudes"), await cuenta("dir_habitudes")];
  const uni = String((await una("SELECT id FROM universidad ORDER BY siglas LIMIT 1")).id);
  const { estudiante } = await becadoDePrueba(una, "Zz De Ana");

  await una("UPDATE estudiante SET reclutado_por = $2, universidad_id = $3, email = 'zz@prueba.invalid', telefono = '809-000-0000' WHERE id = $1", [estudiante, ana, uni]);

  await regla("sin notas no se afirma que va bien ni mal", async () => {
    entrar(ana, "habitudes");
    assert.deepEqual(await academicoDelReclutado(estudiante), { enRiesgo: null, notas: null });
  });
  await una("INSERT INTO resultado_materia (estudiante_id, codigo, nombre, creditos, anio, ronda, letra, nota_numerica, fuente) VALUES ($1, 'ZZ-1', 'Zz', 4, 2026, 1, 'F', 40, 'manual')", [estudiante]);
  await regla("la dirección ve las cifras; el profesor, solo que necesita apoyo; otro profesor, nada", async () => {
    entrar(dirige, "dir_habitudes");
    const d = await academicoDelReclutado(estudiante);
    assert.equal(d?.enRiesgo, true);
    assert.equal(d?.notas?.reprobadas, 1);
    entrar(ana, "habitudes");
    assert.deepEqual(await academicoDelReclutado(estudiante), { enRiesgo: true, notas: null });
    entrar(beto, "habitudes");
    assert.equal(await academicoDelReclutado(estudiante), null);
  });
  await regla("el docente ve contacto y situación en su clase, y en la de otro nada", async () => {
    const [doc, otro] = [await cuenta("docente"), await cuenta("docente")];
    const materia = String((await una("INSERT INTO materia_360 (nombre, docente_id) VALUES ('Zz Clase', $1) RETURNING id", [doc])).id);
    const periodo = String((await una("SELECT id FROM periodo ORDER BY fecha_fin DESC NULLS LAST LIMIT 1")).id);
    await una("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'cursando')", [estudiante, materia, periodo]);
    const [e] = (await datosDeClase(doc, "g360", materia))!.estudiantes;
    assert.deepEqual([e.situacion, e.email, e.telefono], ["activo", "zz@prueba.invalid", "809-000-0000"]);
    await una("UPDATE inscripcion_360 SET estado = 'aprobada', nota = 90 WHERE materia_id = $1", [materia]);
    assert.equal((await datosDeClase(doc, "g360", materia))!.estudiantes[0].telefono, null);
    assert.equal(await datosDeClase(otro, "g360", materia), null);
  });
});
process.exit(process.exitCode ?? 0);

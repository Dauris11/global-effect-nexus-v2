// La misma cuenta en cada pantalla: becas, liceos, «en proceso», clases de 360 y pendientes de Inicio.
// Uso: npx tsx --env-file=.env.local scripts/probar-cifras-iguales-bd.ts (todo en una transacción que se deshace)
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { entrar, reglas } from "./dobles-de-acciones";

const { becadosConPatrocinio, resumenDeBecas } = await import("../src/server/patrocinadores/consultas");
const { listarLiceosHabitudes } = await import("../src/server/habitudes/consultas");
const { cifrasExpedientes } = await import("../src/server/expedientes/consultas");
const { catalogo } = await import("../src/server/global360/consultas");
const { proveedorExpedientes } = await import("../src/server/prioridades/providers/expedientes");

await enPrueba(async (una) => {
  const regla = reglas(una);
  const dueno = String((await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Dueño', id FROM rol WHERE nombre = 'owner' RETURNING id")).id);

  entrar(dueno, "owner");
  await regla("Becas: la cifra «sin asignar» es la misma que la lista, y lo comprometido incluye a quien salió con la beca abierta", async () => {
    const antes = await resumenDeBecas();
    const { estudiante } = await becadoDePrueba(una, "Zz Suspendido");
    const p = String((await una("INSERT INTO patrocinador (nombre) VALUES ('Zz Patro') RETURNING id")).id);

    await una("INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto, estado, fecha_inicio) VALUES ($1, $2, 100, 'activo', '2026-01-01')", [estudiante, p]);
    await una("UPDATE estudiante SET estado = 'suspendido' WHERE id = $1", [estudiante]);
    await una("INSERT INTO estudiante (nombre, estado) VALUES ('Zz Postula', 'postulado')");
    const [r, lista] = [await resumenDeBecas(), await becadosConPatrocinio()];

    assert.equal(r.sin_asignar, antes.sin_asignar, "un postulado no espera patrocinio");
    assert.equal(r.sin_asignar, lista.filter((b) => !b.asignacion_id).length);
    assert.equal(Math.round(r.comprometido! - antes.comprometido!), 100);
    assert.ok(lista.some((b) => b.estudiante_id === estudiante), "sigue a la vista para decidir");
  });
  await regla("«En proceso» cuenta también al entrevistado", async () => {
    const antes = (await cifrasExpedientes()).en_proceso;

    await una("INSERT INTO estudiante (nombre, estado) VALUES ('Zz Entrevistado', 'entrevistado')");
    assert.equal((await cifrasExpedientes()).en_proceso, antes + 1);
  });
  await regla("un liceo cuenta a sus estudiantes por la ficha, tengan o no la inscripción de antes", async () => {
    const l = String((await una("INSERT INTO habitudes_liceo (nombre) VALUES ('Zz Liceo') RETURNING id")).id);
    const porInscripcion = String((await una("INSERT INTO estudiante (nombre, estado) VALUES ('Zz Uno', 'activo') RETURNING id")).id);

    await una("INSERT INTO estudiante (nombre, estado, liceo_id) VALUES ('Zz Dos', 'activo', $1)", [l]);
    await una("INSERT INTO habitudes_liceo_estudiante (liceo_id, estudiante_id, activo) VALUES ($1, $2, true)", [l, porInscripcion]);
    assert.equal((await listarLiceosHabitudes()).find((x) => x.id === l)?.totalEstudiantes, 2);
  });
  await regla("el catálogo de 360 no cuenta a los de un período terminado", async () => {
    const m = String((await una("INSERT INTO materia_360 (nombre, creditos) VALUES ('Zz Clase', 1) RETURNING id")).id);
    const periodo = async (desde: string, hasta: string) =>
      String((await una("INSERT INTO periodo (nombre, fecha_inicio, fecha_fin, estado) VALUES ('Zz ' || $1, $1::date, $2::date, 'en_curso') RETURNING id", [desde, hasta])).id);
    const [viejo, actual] = [await periodo("2020-01-01", "2020-04-01"), await periodo("2026-01-01", "2099-01-01")];

    for (const [per, nombre] of [[viejo, "Zz A"], [actual, "Zz B"]]) {
      const { estudiante } = await becadoDePrueba(una, nombre);
      await una("INSERT INTO inscripcion_360 (materia_id, estudiante_id, periodo_id, estado, ronda) VALUES ($1, $2, $3, 'cursando', 1)", [m, estudiante, per]);
    }
    assert.equal((await catalogo()).find((x) => x.id === m)?.inscritos, 1);
  });
  await regla("Inicio no pide universidad ni cuenta a quien todavía no es becado", async () => {
    const nuevo = String((await una("INSERT INTO estudiante (nombre, estado, created_at) VALUES ('Zz Postula', 'postulado', '2000-01-01') RETURNING id")).id);
    const activo = String((await una("INSERT INTO estudiante (nombre, estado, created_at) VALUES ('Zz Activo', 'activo', '2000-01-01') RETURNING id")).id);
    const items = await proveedorExpedientes.getItems({} as never);
    const incompletos = items.filter((i) => i.tipo === "expediente_incompleto").map((i) => i.id);

    assert.ok(incompletos.some((i) => i.includes(activo)));
    assert.ok(!incompletos.some((i) => i.includes(nuevo)));
  });
});
process.exit(process.exitCode ?? 0);

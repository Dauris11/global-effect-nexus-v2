// A quién alcanza cada quien: la lista de una clase de 360, los estudiantes que se pueden convocar, las tareas que se
// pueden mover y las visitas que se pueden auditar. En una transacción que se deshace.
// Uso: npx tsx --env-file=.env.local scripts/probar-alcance-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { entrar, formulario, reglas } from "./dobles-de-acciones";

await enPrueba(async (una) => {
  const regla = reglas(una);
  const id = async (sql: string, v: unknown[] = []) => String((await una(sql, v) as Record<string, string>).id);
  const { EXPORTACIONES } = await import("../src/server/exportar/catalogo");
  const { listarCandidatosParticipantes } = await import("../src/server/reuniones/consultas");
  const { agendarReunionAction } = await import("../src/server/reuniones/acciones");
  const { cambiarEstadoTareaColaboradorAction } = await import("../src/server/colaborador/acciones");
  const { auditarVisitaHabitudesAction } = await import("../src/server/habitudes/acciones");
  const persona = (rol: string) => id("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1, id FROM rol WHERE nombre = $1 RETURNING id", [rol]);
  const [dueño, otro, chofer, director] = [await persona("docente"), await persona("docente"), await persona("chofer"), await persona("dir_habitudes")];
  const [suyo, ajeno] = [await becadoDePrueba(una, "Zz Suyo"), await becadoDePrueba(una, "Zz Ajeno")];
  const periodo = await id("SELECT id FROM periodo LIMIT 1");
  const materia = await id("INSERT INTO materia_360 (nombre, docente_id) VALUES ('Zz Clase', $1) RETURNING id", [dueño]);
  await una("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, ronda, estado) VALUES ($1, $2, $3, 1, 'cursando')", [suyo.estudiante, materia, periodo]);
  const como = (u: string, rol: string, permisosRol: string[]) => ({ id: u, nombre: `Zz ${rol}`, rol, rolReal: rol, permisosRol }) as never;
  const DOCENTE = ["docencia.impartir", "reuniones.leer", "reuniones.agendar"];

  await regla("La lista de una clase de 360 la baja su docente, no otro", async () => {
    const p = new URLSearchParams({ materia, periodo });
    for (const tipo of ["clase-360", "asistencia-360"]) {
      assert.deepEqual([...EXPORTACIONES[tipo].permisos], ["expedientes.leer"]);
      assert.equal(await EXPORTACIONES[tipo].puede!(como(dueño, "docente", DOCENTE), p), true);
      assert.equal(await EXPORTACIONES[tipo].puede!(como(otro, "docente", DOCENTE), p), false);
    }
  });

  await regla("Los reportes académicos son del equipo: un estudiante no los abre ni los baja", async () => {
    const { reportesDeUsuario } = await import("../src/lib/reportes");
    const [alumno, docente] = [como(ajeno.usuario, "estudiante", ["academico.leer"]), como(dueño, "docente", ["academico.leer"])];
    assert.deepEqual(reportesDeUsuario(alumno), []);
    assert.ok(reportesDeUsuario(docente).length > 0);
    for (const tipo of ["reporte-academico", "reporte-g360"]) {
      assert.deepEqual([...EXPORTACIONES[tipo].permisos], []);
      assert.equal(await EXPORTACIONES[tipo].puede!(alumno, new URLSearchParams()), false);
      assert.equal(await EXPORTACIONES[tipo].puede!(docente, new URLSearchParams()), true);
    }
  });

  await regla("Convocar: sin permiso de agendar no viaja nadie; un docente, solo los suyos y sin correo", async () => {
    assert.deepEqual(await listarCandidatosParticipantes(como(chofer, "chofer", ["reuniones.leer"])), []);
    const lista = (await listarCandidatosParticipantes(como(dueño, "docente", DOCENTE))).filter((c) => c.tipo === "estudiante");
    assert.ok(lista.some((c) => c.id === suyo.estudiante));
    assert.ok(!lista.some((c) => c.id === ajeno.estudiante));
    assert.ok(lista.every((c) => c.email === ""));
  });

  await regla("Convocar a otro cambiando el id tampoco pasa", async () => {
    entrar(dueño, "docente", DOCENTE);
    const agendar = (e: string) => agendarReunionAction({}, formulario({ titulo: "Zz", fecha: "2031-03-10", hora_inicio: "10:00", hora_fin: "11:00", modalidad: "presencial", participantes: JSON.stringify([{ id: e, tipo: "estudiante" }]) }));
    assert.equal((await agendar(ajeno.estudiante)).error, "no_permitido");
    assert.equal((await agendar(suyo.estudiante)).exito, true);
  });

  await regla("Una tarea a la vista de todos la mueve quien la tiene asignada o gestiona tareas", async () => {
    const tarea = await id("INSERT INTO tarea (titulo, visibilidad) VALUES ('Zz tarea', 'todos') RETURNING id");
    entrar(otro, "docente", ["operaciones.leer"]);
    assert.equal((await cambiarEstadoTareaColaboradorAction(tarea, "completada")).ok, false);
    await una("INSERT INTO tarea_asignado (tarea_id, usuario_id) VALUES ($1, $2)", [tarea, otro]);
    assert.equal((await cambiarEstadoTareaColaboradorAction(tarea, "completada")).ok, true);
  });

  await regla("Nadie audita su propia visita si otra persona puede", async () => {
    const liceo = await id("SELECT id FROM habitudes_liceo LIMIT 1");
    const visita = await id("INSERT INTO habitudes_visita_evidencia (liceo_id, facilitador_id, tema_impartido, estado) VALUES ($1, $2, 'Zz', 'completada') RETURNING id", [liceo, director]);
    entrar(director, "dir_habitudes", ["habitudes.evidencias.auditar"]);
    assert.equal((await auditarVisitaHabitudesAction(visita)).ok, false);
    entrar(await persona("admin"), "admin", ["habitudes.evidencias.auditar"]);
    assert.equal((await auditarVisitaHabitudesAction(visita)).ok, true);
  });
});

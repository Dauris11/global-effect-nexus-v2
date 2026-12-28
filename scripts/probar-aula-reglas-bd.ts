// Reglas del aula: plazos en hora de la Fundación, entregas, puntajes, exámenes, períodos y comedor. Llama a las acciones
// reales con una sesión prestada, en una transacción que se deshace y sin red.
// Uso: npx tsx scripts/probar-aula-reglas-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { entrar, formulario, red, reglas } from "./dobles-de-acciones";

await enPrueba(async (una) => {
  const fila = async (sql: string, v: unknown[] = []) => (await una(sql, v)) as unknown as Record<string, string | null>;
  const id = async (sql: string, v: unknown[] = []) => String((await fila(sql, v)).id);
  const regla = reglas(una);

  const { entregarTareaMoodleAction } = await import("../src/server/moodle/acciones");
  const { editarTareaClase } = await import("../src/server/profesor/acciones-tareas");
  const { borrarAsignacionMateria, calificarInscripcionMateria, guardarEnlaceClase, publicarTareaMateria, revisarEntrega } = await import("../src/server/profesor/acciones");
  const { guardarAsistenciaDelDia, publicarMaterialDeClase } = await import("../src/server/profesor/acciones-clase");
  const { clasesDelDocente } = await import("../src/server/profesor/clases");
  const { datosDeClase } = await import("../src/server/profesor/detalle-clase");
  const { entregasDelDocente } = await import("../src/server/profesor/consultas");
  const { detalleMateriaPeriodo, materiasPorPeriodo } = await import("../src/server/reportes/materias");
  const { deEntrega } = await import("../src/server/ia/herramientas/sujetos");
  const { guardarMateria } = await import("../src/server/academico/acciones");
  const { entregarIntentoExamen, guardarConfigExamen, iniciarIntentoExamen } = await import("../src/server/examenes/acciones");
  const { agendaDelEstudiante, mesesConAgenda } = await import("../src/server/estudiantes/agenda");
  const { calendarioDelMes } = await import("../src/server/calendario/consultas");
  const { familiaTareas } = await import("../src/server/calendario/gantt");
  const { materiasConTareasPorCuatrimestre } = await import("../src/server/estudiantes/calificaciones");
  const { inscribirmeAComida } = await import("../src/server/comida/acciones");

  const docente = await id("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Docente', id FROM rol WHERE nombre = 'docente' RETURNING id");
  const alumno = await becadoDePrueba(una, "Zz Alumno");
  const periodo = (nombre: string, desde: string, hasta: string) => id("INSERT INTO periodo (nombre, tipo, estado, fecha_inicio, fecha_fin) VALUES ($1, 'cuatrimestre', 'planificado', $2, $3) RETURNING id", [nombre, desde, hasta]);
  const viejo = await periodo("Zz-viejo", "2031-01-01", "2031-04-30");
  const nuevo = await periodo("Zz-nuevo", "2031-05-01", "2031-08-31");
  const clase = await id("INSERT INTO materia_360 (nombre, docente_id) VALUES ('Zz Clase', $1) RETURNING id", [docente]);
  await una("INSERT INTO inscripcion_360 (materia_id, estudiante_id, periodo_id, estado) VALUES ($1, $2, $3, 'reprobada'), ($1, $2, $4, 'cursando')", [clase, alumno.estudiante, viejo, nuevo]);
  const asignacion = (campos: { tipo?: string; vence?: string | null; periodo?: string; tardias?: boolean; titulo?: string }) =>
    id(
      `INSERT INTO asignacion (titulo, tipo, materia_360_id, periodo_id, puntaje_maximo, creada_por_id, fecha_publicacion, fecha_vencimiento, permite_entregas_tardias, formatos_permitidos)
       VALUES ($1, $2, $3, $4, 100, $5, '2031-05-02T12:00:00Z', $6::timestamp AT TIME ZONE 'America/Santo_Domingo', $7, ARRAY['pdf']) RETURNING id`,
      [campos.titulo ?? "Zz tarea", campos.tipo ?? "tarea", clase, campos.periodo ?? nuevo, docente, campos.vence ?? null, campos.tardias ?? true],
    );
  const nota = (asignacionId: string, calificacion: number | null, archivo: string | null = null) =>
    una("INSERT INTO entrega_estudiante (asignacion_id, estudiante_id, estado, calificacion, archivo_url, fecha_entrega) VALUES ($1, $2, $3, $4, $5, now())", [asignacionId, alumno.estudiante, calificacion === null ? "entregado" : "calificado", calificacion, archivo]);
  const pdf = () => new File(["%PDF-1.4 zz"], "zz.pdf", { type: "application/pdf" });
  const alEstudiante = () => entrar(alumno.usuario, "estudiante");
  const alDocente = () => entrar(docente, "docente");

  await regla("A1 · con el plazo cerrado no se sube nada", async () => {
    alEstudiante();
    const a = await asignacion({ vence: "2020-01-01T10:00", tardias: false });
    await nota(a, 90, `entregas/${a}/${alumno.estudiante}.pdf`);
    red.length = 0;
    assert.equal((await entregarTareaMoodleAction(formulario({ asignacion_id: a, archivo: pdf() }))).mensaje, "plazo_vencido");
    assert.deepEqual(red.map((p) => p.metodo), []);
  });

  await regla("A1 · cada entrega tiene su archivo y el anterior se borra al quedar guardada", async () => {
    alEstudiante();
    const a = await asignacion({});
    const anterior = `entregas/${a}/${alumno.estudiante}.pdf`;
    await nota(a, null, anterior);
    red.length = 0;
    assert.equal((await entregarTareaMoodleAction(formulario({ asignacion_id: a, archivo: pdf() }))).ok, true);
    const { archivo_url: ruta } = await fila("SELECT archivo_url FROM entrega_estudiante WHERE asignacion_id = $1", [a]);
    assert.notEqual(ruta, anterior);
    assert.ok(ruta?.startsWith(`entregas/${a}/${alumno.estudiante}`));
    assert.ok(red.some((p) => p.metodo === "POST" && p.url.endsWith(ruta!)));
    assert.deepEqual(red.filter((p) => p.metodo === "DELETE").map((p) => p.url.endsWith(anterior)), [true]);
  });

  await regla("A8 · el aviso de una entrega abre la tarea en «Por calificar»", async () => {
    alEstudiante();
    const a = await asignacion({});
    assert.equal((await entregarTareaMoodleAction(formulario({ asignacion_id: a, archivo: pdf() }))).ok, true);
    assert.equal((await fila("SELECT enlace FROM notificacion WHERE usuario_id = $1", [docente])).enlace, `/portal/profesor/por-calificar?tarea=${a}`);
  });

  await regla("A2 · lo que vence a las 23:59 sale ese día, en los tres calendarios", async () => {
    const a = await asignacion({ vence: "2031-05-31T23:59" });
    const dia = (l: readonly { id: string; dia: string; hora: string | null }[]) => l.filter((e) => e.id === a).map((e) => `${e.dia} ${e.hora}`);
    const yo = { imparteDocencia: false, verReuniones: false, atiendeCitas: false };
    assert.deepEqual(dia(await agendaDelEstudiante(alumno.estudiante, "2031-05", alumno.usuario)), ["2031-05-31 23:59"]);
    assert.ok((await mesesConAgenda(alumno.estudiante, alumno.usuario)).includes("2031-05"));
    assert.deepEqual(dia(await calendarioDelMes({ ...yo, usuarioId: alumno.usuario, rol: "estudiante", mes: "2031-05" })), ["2031-05-31 23:59"]);
    assert.deepEqual(dia(await calendarioDelMes({ ...yo, imparteDocencia: true, usuarioId: docente, rol: "docente", mes: "2031-05" })), ["2031-05-31 23:59"]);
    assert.equal((await familiaTareas("2031-05-01", "2031-05-31")).barras.find((b) => b.id === a)?.fin, "2031-05-31");
  });

  const examen = async (vence: string | null, config = "'al_entregar'", abre = "NULL") => {
    const a = await asignacion({ tipo: "examen", vence });
    await una(`INSERT INTO examen_config (asignacion_id, revision, abre_en) VALUES ($1, ${config}, ${abre})`, [a]);
    await una("INSERT INTO examen_pregunta (asignacion_id, tipo, enunciado, puntos, datos, clave) VALUES ($1, 'verdadero_falso', '¿?', 2, '{}', '{\"valor\": true}')", [a]);
    return a;
  };
  const vence = async (i: string) => (await fila("SELECT to_char(vence_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD HH24:MI') AS v FROM examen_intento WHERE id = $1", [i])).v;
  const empezar = async (a: string) => {
    alEstudiante();
    const r = await iniciarIntentoExamen(a);
    assert.ok(r.ok && r.id, JSON.stringify(r));
    alDocente();
    return r.id;
  };
  const editar = (a: string, campos: Record<string, string>) => editarTareaClase(formulario({ id: a, titulo: "Zz", puntaje_maximo: "100", vence: "", ...campos }));

  await regla("A3 · el cierre y la duración vigentes valen también para quien ya empezó", async () => {
    const a = await examen(null);
    const i = await empezar(a);
    assert.equal(await vence(i), null);
    assert.equal((await guardarConfigExamen(a, formulario({ cierra: "2031-06-01T10:00" }))).ok, true);
    assert.equal(await vence(i), "2031-06-01 10:00");
    assert.equal((await editar(a, { vence: "2031-06-02T10:00" })).estado, "ok");
    assert.equal(await vence(i), "2031-06-02 10:00");
    assert.equal((await guardarConfigExamen(a, formulario({ cierra: "2031-06-02T10:00", duracion: "30" }))).ok, true);
    assert.equal((await fila("SELECT (vence_en = iniciado_en + interval '30 minutes')::text AS v FROM examen_intento WHERE id = $1", [i])).v, "true");
  });

  await regla("A3 · alargar el plazo no reabre un intento cuyo tiempo ya había pasado", async () => {
    const a = await examen("2031-06-01T10:00");
    const i = await empezar(a);
    await una("UPDATE examen_intento SET vence_en = now() - interval '1 hour' WHERE id = $1", [i]);
    assert.equal((await editar(a, { vence: "2031-06-02T10:00" })).estado, "ok");
    assert.notEqual((await fila("SELECT estado FROM examen_intento WHERE id = $1", [i])).estado, "en_curso");
  });

  await regla("A3 · al llegar a cero el reloj de la pantalla, solo se entrega si el plazo vigente pasó", async () => {
    const a = await examen("2031-06-01T10:00");
    const i = await empezar(a);
    const estado = async () => (await fila("SELECT estado FROM examen_intento WHERE id = $1", [i])).estado;
    alEstudiante();
    assert.deepEqual(await entregarIntentoExamen(i, true), { ok: true, id: i, sigue: true });
    assert.equal(await estado(), "en_curso");
    await una("UPDATE examen_intento SET vence_en = now() WHERE id = $1", [i]);
    assert.deepEqual(await entregarIntentoExamen(i, true), { ok: true, id: i });
    assert.notEqual(await estado(), "en_curso");
  });

  await regla("A4 · editar un examen respeta las reglas de sus ajustes", async () => {
    alDocente();
    const cerrado = await examen("2031-06-01T10:00", "'al_cerrar'");
    assert.equal((await editar(cerrado, {})).estado, "sin_cierre");
    const conApertura = await examen("2031-06-05T10:00", "'al_entregar'", "'2031-06-04T14:00:00Z'");
    assert.equal((await editar(conApertura, { vence: "2031-06-03T10:00" })).estado, "cierre_antes_de_abrir");
    assert.equal((await editar(conApertura, { vence: "2031-06-04T10:01" })).estado, "ok");
  });

  await regla("A5 · con entregas calificadas el puntaje no cambia; lo demás sí", async () => {
    alDocente();
    const a = await asignacion({});
    assert.equal((await editar(a, { puntaje_maximo: "80" })).estado, "ok", "sin notas se puede");
    assert.equal((await editar(a, {})).estado, "ok");
    await nota(a, 90);
    assert.equal((await editar(a, { puntaje_maximo: "50" })).estado, "puntaje_con_notas");
    assert.equal((await editar(a, { titulo: "Zz otro" })).estado, "ok");
    assert.equal(Number((await fila("SELECT puntaje_maximo AS p FROM asignacion WHERE id = $1", [a])).p), 100);
  });

  await regla("A5 · un examen con preguntas sí cambia de puntaje: sus notas se rehacen", async () => {
    const a = await examen(null);
    const i = await empezar(a);
    await una("INSERT INTO examen_respuesta (intento_id, pregunta_id, respuesta) SELECT $1, id, '{\"valor\": true}' FROM examen_pregunta WHERE asignacion_id = $2", [i, a]);
    const { cerrarIntento } = await import("../src/server/examenes/motor");
    const { enTransaccion } = await import("../src/lib/db");
    await enTransaccion((c) => cerrarIntento(c, i));
    assert.equal((await editar(a, { puntaje_maximo: "50" })).estado, "ok");
    assert.equal(Number((await fila("SELECT calificacion AS n FROM entrega_estudiante WHERE asignacion_id = $1", [a])).n), 50);
  });

  await regla("A6 · quien repite una materia ve en cada período solo sus tareas", async () => {
    await nota(await asignacion({ periodo: viejo, titulo: "Zz vieja" }), 40);
    await nota(await asignacion({ titulo: "Zz nueva" }), 95);
    const porPeriodo = await materiasConTareasPorCuatrimestre(alumno.estudiante);
    const de = (p: string) => porPeriodo.find((x) => x.periodoId === p)?.materias.flatMap((m) => m.tareas.map((t) => t.titulo));
    assert.deepEqual([de(viejo), de(nuevo)], [["Zz vieja"], ["Zz nueva"]]);
  });

  await regla("A7 · en la lista del comedor sale el nombre del expediente", async () => {
    await una("UPDATE usuario SET nombre = 'Zz Apodo' WHERE id = $1", [alumno.usuario]);
    // La hora la decide la base: a cualquier hora la lista está abierta mientras dura la prueba.
    await una("INSERT INTO parametro_institucional (clave, valor) VALUES ('comedor.apertura', '00:00'), ('comedor.cierre', '23:58'), ('comedor.almuerzo', '23:59') ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor");
    alEstudiante();
    const { estado } = await inscribirmeAComida({ estado: "inicial" }, new FormData());
    assert.ok(estado === "ok" || estado === "espera", estado);
    assert.equal((await fila("SELECT nombre FROM inscripcion_comida WHERE estudiante_id = $1", [alumno.estudiante])).nombre, "Zz Alumno");
  });

  await regla("A9 · las materias de la carrera no son del docente; Administración sí las lleva", async () => {
    const PERMISOS = ["docencia.impartir", "calificaciones.registrar", "academico.leer", "reuniones.clase_en_linea"];
    const alProfe = () => entrar(docente, "docente", PERMISOS);
    const alAdmin = () => entrar(alumno.usuario, "admin", ["academico.escribir", "academico.leer", "expedientes.leer"]);
    const materia = await id("INSERT INTO materia (nombre, periodo_id, profesor_usuario_id, profesor_nombre, horario) VALUES ('Zz Materia', $1, $2, 'Zz Docente', 'Lunes 10:00 - 12:00') RETURNING id", [nuevo, docente]);
    const i = await id("INSERT INTO inscripcion (materia_id, estudiante_id, periodo_id, estado) VALUES ($1, $2, $3, 'activa') RETURNING id", [materia, alumno.estudiante, nuevo]);
    const a = await id("INSERT INTO asignacion (titulo, tipo, materia_id, periodo_id, puntaje_maximo, creada_por_id, fecha_vencimiento) VALUES ('Zz de carrera', 'tarea', $1, $2, 100, $3, '2031-06-10T12:00:00Z') RETURNING id", [materia, nuevo, docente]);
    const e = String((await fila("INSERT INTO entrega_estudiante (asignacion_id, estudiante_id, estado, texto_respuesta, fecha_entrega) VALUES ($1, $2, 'entregado', 'Zz', now()) RETURNING id", [a, alumno.estudiante])).id);
    const cerrar = async (decision: string, n: string) => (await calificarInscripcionMateria({ estado: "inicial" }, formulario({ inscripcion: i, decision, nota: n }))).estado;
    const publicar = async () => (await publicarTareaMateria({ estado: "inicial" }, formulario({ materia, titulo: "Zz otra", tipo: "anuncio" }))).estado;
    const lista = async (origen: "g360" | "universidad", claseId: string, inscripcionId: string) =>
      (await guardarAsistenciaDelDia({ origen, claseId, periodoId: nuevo, marcas: [{ inscripcionId, marca: "presente" }], fecha: "2031-05-05" })).estado;

    alProfe();
    assert.equal(await cerrar("aprobada", "85"), "no_permitido");
    assert.equal(await publicar(), "no_permitido");
    assert.equal((await borrarAsignacionMateria(a)).estado, "no_permitido");
    assert.equal((await guardarEnlaceClase(formulario({ origen: "universidad", clase_id: materia, enlace: "https://meet.google.com/zz" }))).estado, "no_permitido");
    assert.equal((await publicarMaterialDeClase(formulario({ origen: "universidad", clase: materia, periodo: nuevo, titulo: "Zz", tipo: "anuncio" }))).estado, "no_encontrado");
    assert.equal(await lista("universidad", materia, i), "no_encontrado");
    assert.equal((await editarTareaClase(formulario({ id: a, titulo: "Zz cambiada", puntaje_maximo: "100", modo_entrega: "ambos" }))).estado, "no_encontrado");
    assert.equal((await revisarEntrega({ estado: "inicial" }, formulario({ id: e, nota: "90" }))).estado, "no_encontrado");
    assert.deepEqual((await clasesDelDocente(docente)).map((c) => c.id), [clase], "solo la de 360");
    assert.equal(await datosDeClase(docente, "universidad", materia), null);
    assert.ok(!(await entregasDelDocente(docente)).some((x) => x.id === e));
    assert.ok((await materiasPorPeriodo({ periodoId: null, docenteId: docente })).every((m) => m.origen === "g360"));
    assert.equal(await detalleMateriaPeriodo("universidad", materia, nuevo, docente), null);
    const sesion = { id: docente, rol: "docente", rolReal: "docente", permisosRol: PERMISOS } as never;
    assert.equal(await deEntrega(sesion, { entrega_id: e }), null, "Elly tampoco");
    const mes = JSON.stringify(await calendarioDelMes({ usuarioId: docente, rol: "docente", imparteDocencia: true, verReuniones: false, atiendeCitas: false, mes: "2031-06" }));
    assert.ok(!mes.includes("Zz de carrera") && !mes.includes("Zz Materia"), "ni en su calendario");
    assert.deepEqual(await fila("SELECT nota_final, estado FROM inscripcion WHERE id = $1", [i]), { nota_final: null, estado: "activa" });
    assert.equal((await fila("SELECT titulo FROM asignacion WHERE id = $1", [a])).titulo, "Zz de carrera");

    // Lo suyo de 360 sigue igual.
    const suya = await asignacion({ titulo: "Zz suya" });
    await nota(suya, null);
    const e360 = String((await fila("SELECT id FROM entrega_estudiante WHERE asignacion_id = $1", [suya])).id);
    assert.equal((await revisarEntrega({ estado: "inicial" }, formulario({ id: e360, nota: "90" }))).estado, "ok");
    assert.equal((await guardarEnlaceClase(formulario({ origen: "g360", clase_id: clase, enlace: "https://meet.google.com/zz" }))).estado, "ok");
    assert.equal((await editarTareaClase(formulario({ id: suya, titulo: "Zz suya 2", puntaje_maximo: "100", modo_entrega: "ambos" }))).estado, "ok");

    // Administración sí: la materia con su nota (y sin ella no se cierra), y lo que quedó por calificar.
    alAdmin();
    assert.equal(await cerrar("reprobada", ""), "nota_invalida");
    assert.equal(await cerrar("aprobada", "85"), "ok");
    assert.equal(await cerrar("activa", ""), "ok", "reabrirla no pide nota");
    assert.equal(await publicar(), "ok");
    assert.ok((await clasesDelDocente(null)).some((c) => c.id === materia));
    assert.ok((await entregasDelDocente(null, 100000)).some((x) => x.id === e));
    assert.equal((await revisarEntrega({ estado: "inicial" }, formulario({ id: e, nota: "90" }))).estado, "ok");
    // Editarla no borra a quién estaba asignada: es historial hasta que se decida.
    assert.equal((await guardarMateria({ estado: "inicial" }, formulario({ id: materia, nombre: "Zz Materia", periodo: nuevo, estado: "activa", profesor: "Zz Otra" }))).estado, "ok");
    assert.deepEqual(await fila("SELECT profesor_usuario_id AS u, profesor_nombre AS n FROM materia WHERE id = $1", [materia]), { u: docente, n: "Zz Otra" });
  });
});

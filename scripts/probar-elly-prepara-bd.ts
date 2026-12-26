// Lo que Elly prepara de cada tipo de pendiente y lo que hace sola. En una transacción que se deshace.
// Uso: npx tsx scripts/probar-elly-prepara-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { laborableTras, prepararSolicitudes } = await import("../src/server/ia/preparar");
  const { turnoDeElly } = await import("../src/server/ia/turno-diario");
  const { reporteSemanal, tareasDeElly } = await import("../src/server/ia/trabajo-solo");
  const { propuestasDeElly } = await import("../src/server/ia/propuestas");
  const { buscarHerramienta } = await import("../src/server/ia/herramientas");
  const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
  const { notasListas } = await import("../src/server/profesor/notas-listas");
  const { diaEnRD } = await import("../src/lib/fechas");

  const id = async (sql: string, v: unknown[] = []) => (await una(`${sql} RETURNING id`, v)).id as string;
  const n = async (sql: string, v: unknown[] = []) => (await una(`SELECT count(*)::int AS n ${sql}`, v)).n as number;
  const real = diaEnRD();
  const hoy = [0, 6].includes(new Date(`${real}T12:00:00Z`).getUTCDay()) ? laborableTras(real, 1) : real;
  const HOY = "(now() AT TIME ZONE 'America/Santo_Domingo')::date";
  const cuenta = (rol: string) => id("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', $2, id FROM rol WHERE nombre = $1", [rol, `Zz ${rol}`]);
  const [admin, docente, habitudes] = [await cuenta("admin"), await cuenta("docente"), await cuenta("habitudes")];
  const yo = async (u: string) => (await usuarioSesionDe(u))!;
  const correosAntes = await n("FROM correo_cola");

  // Nada de tocar filas reales, ni dentro de la transacción: quedarían bloqueadas para quien esté usando el portal.

  // Proyectos: uno atrasado y uno cancelado, que no cuenta.
  const proyecto = await id(`INSERT INTO proyecto (nombre, estado, fecha_fin, progreso, responsable_id) VALUES ('Zz Proyecto', 'en_curso', ${HOY} - 5, 40, $1)`, [admin]);
  const cancelado = await id(`INSERT INTO proyecto (nombre, estado, fecha_fin, progreso, responsable_id) VALUES ('Zz Cancelado', 'cancelado', ${HOY} - 5, 10, $1)`, [admin]);

  // Expedientes: a uno le falta enlazar la carrera y la cuenta; a otro no hay cómo escribirle.
  const carrera = (await una("SELECT c.id, c.nombre, c.universidad_id FROM carrera c JOIN universidad u ON u.id = c.universidad_id AND u.activa WHERE (SELECT count(*) FROM carrera x WHERE x.universidad_id = c.universidad_id AND lower(x.nombre) = lower(c.nombre)) = 1 LIMIT 1")) as unknown as { id: string; nombre: string; universidad_id: string };
  const estudiante = await id("INSERT INTO estudiante (nombre, tipo, estado, universidad_id, programa, email, created_at) VALUES ('Zz Con Correo', 'becado', 'activo', $1, $2, 'zz@prueba.invalid', '2020-01-01')", [carrera.universidad_id, carrera.nombre.toUpperCase()]);
  await id("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz Sin Nada', 'becado', 'activo')");

  // Solicitudes: un permiso en revisión se prepara; una compra, nunca.
  const permiso = await id("INSERT INTO solicitud (tipo, estado, titulo, detalle, solicitante_id, estudiante_id, requiere_direccion, created_at) VALUES ('permiso', 'en_revision', 'Zz Permiso', 'Cita médica', $1, $2, false, '2020-01-01')", [docente, estudiante]);
  const compra = await id("INSERT INTO solicitud (tipo, estado, titulo, solicitante_id, monto, moneda, requiere_direccion) VALUES ('compra', 'en_revision', 'Zz Compra', $1, 500, 'DOP', false)", [docente]);
  const comoItem = (s: string) => ({ id: `solicitud_por_decidir:${s}`, tipo: "solicitud_por_decidir" }) as never;
  assert.deepEqual((await prepararSolicitudes([comoItem(permiso), comoItem(compra)])).map((p) => p.argumentos.solicitud_id), [permiso], "el dinero no se propone");

  // Visita sin fotos.
  const liceo = (await una("SELECT id FROM habitudes_liceo LIMIT 1")).id as string;
  const visita = await id(`INSERT INTO habitudes_visita_evidencia (liceo_id, facilitador_id, fecha_visita, tema_impartido, tanda, estudiantes_impactados, estado) SELECT $1, $2, ${HOY} - 3, 'Zz', tanda, 20, estado FROM habitudes_visita_evidencia WHERE estado <> 'borrador' LIMIT 1`, [liceo, habitudes]);

  // Clase de 360 con el período cerrado: una entrega calificada, y otra sin corregir que frena el cierre.
  const periodo = await id(`INSERT INTO periodo (nombre, tipo, fecha_inicio, fecha_fin, estado) SELECT 'Zz-I', tipo, ${HOY} - 100, ${HOY} - 2, estado FROM periodo WHERE tipo = 'cuatrimestre' LIMIT 1`);
  const materia = await id("INSERT INTO materia_360 (nombre, docente_id) VALUES ('Zz Clase', $1)", [docente]);
  const inscripcion = await id("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'cursando')", [estudiante, materia, periodo]);
  const asignacion = await id(`INSERT INTO asignacion (titulo, tipo, materia_360_id, periodo_id, puntaje_maximo, peso, fecha_vencimiento) VALUES ('Zz Ensayo', 'tarea', $1, $2, 50, 1, now() - interval '10 days')`, [materia, periodo]);
  const entrega = await id("INSERT INTO entrega_estudiante (asignacion_id, estudiante_id, estado, texto_respuesta, fecha_entrega) VALUES ($1, $2, 'entregado', 'Mi respuesta', now())", [asignacion, estudiante]);
  assert.equal(await notasListas(materia, periodo), null, "con una entrega sin corregir no se cierra nada");
  assert.match((await buscarHerramienta("entregas_por_calificar")!.ejecutar(await yo(docente), {}, { agente: "prueba" })).texto, /Mi respuesta/);
  await una("UPDATE entrega_estudiante SET estado = 'calificado', calificacion = 45 WHERE id = $1", [entrega]);

  const callado = await id("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz No Entregó', 'becado', 'activo')");
  await id("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'cursando')", [callado, materia, periodo]);
  const listas = (await notasListas(materia, periodo))!;
  assert.deepEqual([listas.notas.length, listas.sinNota], [1, 1], "a quien no entregó nada no se le pone un cero solo");

  await turnoDeElly({ hoy, soloA: [admin, docente, habitudes] });
  const de = async (u: string) => propuestasDeElly(await yo(u), "es");
  const [suyas, delDocente] = [await de(admin), await de(docente)];
  const con = (t: RegExp) => suyas.find((p) => t.test(p.titulo));

  assert.ok(con(/^Mover el cierre de «Zz Proyecto»/));
  assert.ok(!con(/Zz Cancelado/), "un proyecto cancelado no está atrasado");
  assert.ok(con(/^Aprobar «Zz Permiso»/)?.aparte, "aprobar se mira aparte");
  assert.match(con(/^Aprobar «Zz Permiso»/)!.detalle, /Cita médica.*Respuesta: «Tu permiso queda aprobado/);
  assert.ok(!con(/Zz Compra/));
  assert.ok(con(/^Poner la carrera de Zz Con Correo/));
  assert.ok(con(/^Crear la cuenta de Zz Con Correo/)?.aparte);
  assert.match(delDocente.find((p) => p.tipo === "nota")!.detalle, /Zz Con Correo 90/, "45 de 50 es 90");
  assert.ok(delDocente.find((p) => p.tipo === "nota")!.aparte);

  // Las que no pasan por una sesión se ejecutan de verdad, y dos veces no.
  const ejecutar = async (herramienta: string, u: string, cual: Record<string, string> = {}) => {
    const a = (await una("SELECT argumentos FROM ai_accion WHERE usuario_id = $1 AND herramienta = $2 AND estado = 'propuesta' AND argumentos @> $3::jsonb LIMIT 1", [u, herramienta, JSON.stringify(cual)])).argumentos as Record<string, unknown>;
    return buscarHerramienta(herramienta)!.ejecutar(await yo(u), a, { agente: "prueba" });
  };
  assert.ok((await ejecutar("reprogramar_proyecto", admin, { proyecto_id: proyecto })).ok);
  assert.equal((await ejecutar("reprogramar_proyecto", admin, { proyecto_id: proyecto })).ok, false, "la fecha ya no es la que vio");
  assert.ok((await ejecutar("poner_carrera", admin, { estudiante_id: estudiante })).ok);
  assert.equal((await una("SELECT carrera_id FROM estudiante WHERE id = $1", [estudiante])).carrera_id, carrera.id);

  // Notas que cambian después: la propuesta deja de verse.
  await una("UPDATE entrega_estudiante SET calificacion = 20 WHERE id = $1", [entrega]);
  assert.ok(!(await de(docente)).some((p) => p.tipo === "nota"));
  assert.equal((await ejecutar("poner_notas_finales", docente)).ok, false);
  assert.equal((await una("SELECT nota FROM inscripcion_360 WHERE id = $1", [inscripcion])).nota, null);

  // Pedir fecha: a coordinación le llega lista, y una sola vez.
  const tarea = await id(`INSERT INTO tarea (titulo, estado, prioridad, fecha_limite) VALUES ('Zz Informe', 'por_hacer', 'media', ${HOY} - 1)`);
  await una("INSERT INTO tarea_asignado (tarea_id, usuario_id, asignado_por) VALUES ($1, $2, $3)", [tarea, habitudes, admin]);
  await turnoDeElly({ hoy, soloA: [habitudes] });
  assert.ok((await ejecutar("pedir_fecha_tarea", habitudes)).ok);
  await ejecutar("pedir_fecha_tarea", habitudes);
  const pedidas = (await de(admin)).filter((p) => p.titulo.includes("Zz Informe"));
  assert.equal(pedidas.length, 1);
  assert.match(pedidas[0].detalle, /Lo pide Zz habitudes/);

  // Lo que hace sola: tareas agrupadas, sin repetir, y cerradas cuando ya no hacen falta.
  const deElly = (u: string, estado: string) => n("FROM tarea t JOIN tarea_asignado ta ON ta.tarea_id = t.id WHERE ta.usuario_id = $1 AND t.metadata ? 'elly' AND t.estado = $2", [u, estado]);
  assert.equal(await deElly(habitudes, "por_hacer"), 1, "las fotos que faltan");
  assert.equal((await tareasDeElly(hoy, [habitudes])).size, 0, "no la repite");
  await una("UPDATE habitudes_visita_evidencia SET fotos_urls = ARRAY['zz.jpg'] WHERE id = $1", [visita]);
  await tareasDeElly(hoy, [habitudes]);
  assert.equal(await deElly(habitudes, "completada"), 1, "la cierra ella");
  assert.equal(await n("FROM tarea WHERE metadata->>'elly' = $1", [`proyecto:${cancelado}`]), 0);
  assert.equal(await n("FROM tarea WHERE metadata->>'elly' = $1", [`proyecto:${proyecto}`]), 1);

  // Reporte: solo los lunes, a dirección y administración, una vez.
  assert.equal(await reporteSemanal("2026-12-29", [admin]), 0, "el martes no");
  assert.equal(await reporteSemanal("2027-01-04", [admin, docente]), 1);
  assert.equal(await reporteSemanal("2027-01-04", [admin]), 0);
  const chat = (await una("SELECT m.contenido FROM mensaje_ia m JOIN conversacion_ia c ON c.id = m.conversacion_id WHERE c.usuario_id = $1 ORDER BY m.created_at DESC LIMIT 1", [admin])) as unknown as { contenido: string };
  assert.match(chat.contenido, /\*\*Tareas\*\*[\s\S]*Vencidas sin cerrar/);

  assert.equal(await n("FROM correo_cola"), correosAntes, "ni un correo");
  console.log("✓ Elly prepara proyectos, solicitudes, expedientes y notas, crea y cierra sus tareas y hace el reporte; nada guardado");
});

// La nota final de 360 ya cerrada, la asistencia que ve Administración y las funciones que se dan a una persona. Se deshace al terminar.
// Uso: npx tsx --env-file=.env.local scripts/probar-nota-y-funciones-bd.ts
import assert from "node:assert/strict";

import { aplicarMigracion, becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { entrar, formulario, reglas } from "./dobles-de-acciones";

await enPrueba(async (una) => {
  if (!(await una("SELECT 1 AS si FROM permiso WHERE codigo = 'cartas.leer'"))) await aplicarMigracion(una, "0251_permisos_de_cartas.sql", "zz_no_existe");
  const regla = reglas(una);
  const { consultar } = await import("../src/lib/db");
  const { registrar360Expediente } = await import("../src/server/global360/acciones");
  const { calificarInscripcion360 } = await import("../src/server/profesor/acciones");
  const { historial360DelEstudiante } = await import("../src/server/estudiantes/historial-360");
  const { guardarExcepcionPermiso, guardarFuncionPersona } = await import("../src/server/configuracion/acciones-permisos");
  const { docentesAsignables } = await import("../src/server/academico/consultas");
  const { aprobarCarta, corregirCarta, rechazarCarta } = await import("../src/server/correos/acciones");
  const inicial = { estado: "inicial" } as never;
  const fila = async (sql: string, v: unknown[] = []) => (await una(sql, v)) as Record<string, string>;
  const persona = async (rol: string) => (await fila("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1, id FROM rol WHERE nombre = $1 RETURNING id", [rol])).id;
  const [admin, docente, habitudes] = [await persona("admin"), await persona("docente"), await persona("habitudes")];
  const { estudiante } = await becadoDePrueba(una, "Zz Con Nota");
  const periodo = (await fila("SELECT id FROM periodo ORDER BY fecha_inicio DESC LIMIT 1")).id;
  const materia = (await fila("INSERT INTO materia_360 (nombre, docente_id) VALUES ('Zz Clase', $1) RETURNING id", [docente])).id;
  const inscripcion = (await fila("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, ronda, estado, nota, decidida_por, decidida_en) VALUES ($1, $2, $3, 1, 'aprobada', 92, $4, now()) RETURNING id", [estudiante, materia, periodo, docente])).id;
  const guardar = async (estado: string, nota: string, motivo = "") => (await registrar360Expediente(inicial, formulario({ estudiante, materia, periodo, ronda: "1", estado, nota, motivo }))).estado;
  const nota = async () => Number((await fila("SELECT nota FROM inscripcion_360 WHERE id = $1", [inscripcion])).nota);
  const avisos = async () => Number((await fila("SELECT count(*) AS n FROM notificacion WHERE usuario_id = $1 AND titulo LIKE 'nota360Cambiada%'", [docente])).n);

  await regla("Nota cerrada: Administración la cambia solo con motivo, y el docente recibe un aviso", async () => {
    entrar(admin, "admin");
    assert.equal(await guardar("aprobada", "80"), "motivo_requerido");
    assert.equal(await guardar("cursando", ""), "motivo_requerido", "reabrirla también es cambiarla");
    assert.equal(await guardar("aprobada", "40", "Zz"), "nota_baja");
    assert.deepEqual([await nota(), await avisos()], [92, 0]);
    assert.equal(await guardar("aprobada", "80", "Zz examen revisado"), "ok");
    assert.deepEqual([await nota(), await avisos()], [80, 1]);
    assert.equal(await guardar("aprobada", "80"), "ok", "guardar lo mismo no pide nada");
    assert.equal((await calificarInscripcion360(inicial, formulario({ id: inscripcion, nota: "85", decision: "aprobada" }))).estado, "motivo_requerido");
    assert.equal((await calificarInscripcion360(inicial, formulario({ id: inscripcion, nota: "85", decision: "aprobada", motivo: "Zz" }))).estado, "ok");
    assert.deepEqual([await nota(), await avisos()], [85, 2]);
  });
  await regla("El docente corrige la suya sin motivo, y no se avisa a sí mismo", async () => {
    entrar(docente, "docente");
    const antes = await avisos();
    assert.equal((await calificarInscripcion360(inicial, formulario({ id: inscripcion, nota: "90", decision: "aprobada" }))).estado, "ok");
    assert.deepEqual([await nota(), await avisos()], [90, antes]);
  });
  await regla("Asistencia: fue, llegó tarde, faltó y no respondió, por separado", async () => {
    await una("UPDATE inscripcion_360 SET created_at = '2020-01-01' WHERE id = $1", [inscripcion]);
    const otro = (await becadoDePrueba(una, "Zz Otro")).estudiante;
    const suya = (await fila("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, ronda, estado) VALUES ($1, $2, $3, 1, 'cursando') RETURNING id", [otro, materia, periodo])).id;
    const sesion = async (n: number) => (await fila("INSERT INTO sesion_360 (materia_360_id, periodo_id, fecha) SELECT $1, id, fecha_inicio + $3::int FROM periodo WHERE id = $2 RETURNING id", [materia, periodo, n])).id;
    const marcar = (s: string, i: string, presente: boolean, tarde = false) => una("INSERT INTO asistencia_360 (sesion_id, inscripcion_id, presente, tarde) VALUES ($1, $2, $3, $4)", [s, i, presente, tarde]);
    await marcar(await sesion(1), inscripcion, true);
    await marcar(await sesion(2), inscripcion, true, true);
    await marcar(await sesion(3), inscripcion, false);
    await marcar(await sesion(4), suya, true); // Se pasó lista y él no tiene marca.
    await sesion(5); // Nadie pasó lista: no cuenta para nadie.
    const m = (await historial360DelEstudiante(estudiante)).periodos[0].materias[0];
    assert.deepEqual([m.presentes, m.tardes, m.marcadas - m.presentes, m.sin_respuesta], [2, 1, 1, 1]);
  });
  const permisos = async (u: string) => (await consultar<{ codigo: string; concedido: boolean }>("SELECT p.codigo, up.concedido FROM usuario_permiso up JOIN permiso p ON p.id = up.permiso_id WHERE up.usuario_id = $1 ORDER BY 1", [u]));
  await regla("El admin habilita a un profesor de Habitudes para dar 360, y a un docente como profesor de Habitudes", async () => {
    entrar(admin, "admin");
    assert.deepEqual(await guardarFuncionPersona(habitudes, "clases360", "dar"), { ok: true });
    assert.ok((await docentesAsignables()).some((d) => d.id === habitudes));
    assert.deepEqual(await guardarFuncionPersona(docente, "profesorHabitudes", "dar"), { ok: true });
    const { opcionesDeOrigen } = await import("../src/server/habitudes/profesores");
    assert.ok((await opcionesDeOrigen(estudiante)).profesores.some((p) => p.value === docente));
    assert.deepEqual(await guardarFuncionPersona(habitudes, "clases360", "quitar"), { ok: true });
    assert.deepEqual(await permisos(habitudes), []);
  });
  await regla("Los límites del admin siguen: ni a sí mismo, ni a dueños o contables, ni a estudiantes, ni lo contable o lo técnico", async () => {
    entrar(admin, "admin");
    const [dueño, contable, alumno] = [await persona("owner"), await persona("contabilidad"), await persona("estudiante")];
    for (const quien of [admin, dueño, contable, alumno]) assert.equal((await guardarFuncionPersona(quien, "clases360", "dar")).ok, false);
    for (const permiso of ["contabilidad.leer", "tecnico.ia", "patrocinios.decidir", "habitudes.supervisar"]) assert.equal((await guardarExcepcionPermiso({ usuarioId: docente, permiso, concedido: true })).ok, false, permiso);
    entrar(docente, "docente");
    await assert.rejects(guardarFuncionPersona(habitudes, "cartas", "dar"));
  });
  await regla("Una cuenta solo para cartas: tiene las cartas y nada más de su rol", async () => {
    entrar(admin, "admin");
    const cartera = await persona("habitudes");
    assert.deepEqual(await guardarFuncionPersona(cartera, "cartas", "solo"), { ok: true });
    const delRol = (await consultar<{ codigo: string }>("SELECT p.codigo FROM rol_permiso rp JOIN permiso p ON p.id = rp.permiso_id JOIN rol r ON r.id = rp.rol_id WHERE r.nombre = 'habitudes'")).map((p) => p.codigo);
    const suyos = await permisos(cartera);
    const quedan = [...delRol.filter((p) => !suyos.some((s) => s.codigo === p && !s.concedido)), ...suyos.filter((s) => s.concedido).map((s) => s.codigo)].sort();
    assert.deepEqual(quedan, ["cartas.aprobar", "cartas.editar", "cartas.leer", "cartas.revisar", "ia.usar", "reuniones.leer"]);
  });
  await regla("Cartas: cada permiso abre solo lo suyo", async () => {
    const carta = (await fila("INSERT INTO correo_patrocinador (message_id, remitente, estudiante_id, mes, a_tiempo, recibido_en, texto_original, traduccion, autenticacion, estado) VALUES ('zz-' || gen_random_uuid(), 'zz@prueba.invalid', $1, '2026-12', true, now(), 'Hola', 'Hello', 'pass', 'retenido') RETURNING id", [estudiante])).id;
    const estado = async () => await fila("SELECT estado, traduccion FROM correo_patrocinador WHERE id = $1", [carta]);
    entrar(docente, "docente", ["cartas.leer", "cartas.editar"]);
    await corregirCarta(formulario({ carta, traduccion: "Hello there" }));
    assert.deepEqual({ ...(await estado()) }, { estado: "retenido", traduccion: "Hello there" });
    await assert.rejects(aprobarCarta(formulario({ carta })));
    await assert.rejects(rechazarCarta(formulario({ carta })));
    entrar(docente, "docente", ["cartas.revisar"]);
    await assert.rejects(corregirCarta(formulario({ carta, traduccion: "x" })));
    await rechazarCarta(formulario({ carta }));
    assert.equal((await estado()).estado, "rechazado");
  });
});

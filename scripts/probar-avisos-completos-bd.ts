// Lo que otra persona hace y le toca a alguien le llega a la campana: a quien es, a nadie más, y no a quien lo hizo.
// Todo en una transacción que se deshace; no sale ningún aviso ni correo. Uso: npx tsx scripts/probar-avisos-completos-bd.ts
import { entrar, formulario, reglas } from "./dobles-de-acciones";

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

import { createTranslator } from "next-intl";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

const { avisar, quienesPueden } = await import("../src/server/compartidos/avisar");
const { asignarBeca } = await import("../src/server/patrocinadores/acciones");
const { guardarMateria } = await import("../src/server/academico/acciones");
const { editarTareaClase } = await import("../src/server/profesor/acciones-tareas");
const { operarActivo } = await import("../src/server/inventario/acciones");
const { cambiarRol } = await import("../src/server/personal/acciones");
const { recordatoriosDeAhora } = await import("../src/server/push/recordatorios");

// Cada clave usada en el código existe en los dos idiomas y se arma con los datos que le mandan.
const codigo = readdirSync("src/server", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(`src/server/${f}`, "utf8")).join("\n");
const VALORES = { estudiante: "Ana", mes: "2026-12", cuando: "Zz", periodo: "2026-3", titulo: "T", fecha: "1", materia: "M", detalle: "d", activo: "A", numero: "OC-1", liceo: "L", clase: "C", motivo: "Z" };
for (const idioma of ["es", "en"]) {
  const mensajes = JSON.parse(readFileSync(`messages/${idioma}.json`, "utf8"));
  const t = createTranslator({ locale: idioma, messages: mensajes, namespace: "avisosPortal", onError: (e) => { throw e; } }) as unknown as (k: string, v: object) => string;
  for (const clave of Object.keys(mensajes.avisosPortal)) {
    assert.ok(codigo.includes(`"${clave}"`), `«${clave}» no la usa nadie`);
    for (const parte of ["titulo", "mensaje"]) assert.ok(!t(`${clave}.${parte}`, VALORES).includes("{"));
  }
}
console.log("✓ los textos existen en los dos idiomas y todos se usan");

await enPrueba(async (una) => {
  const regla = reglas((sql) => una(sql));
  const persona = async (rol: string, idioma = "es") => String((await una("INSERT INTO usuario (email, nombre, rol_id, idioma) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz', id, $2 FROM rol WHERE nombre = $1 RETURNING id", [rol, idioma])).id);
  const { usuario, estudiante } = await becadoDePrueba(una, "Zz Avisos");
  const admin = await persona("admin");
  const docente = await persona("docente");
  const recibio = async (u: string, titulo: string) => Number((await una("SELECT count(*)::int AS n FROM notificacion WHERE usuario_id = $1 AND titulo LIKE $2", [u, `${titulo}%`])).n);
  entrar(admin, "admin");

  await regla("a quien lo hizo no se le avisa, y a una cuenta suspendida tampoco", async () => {
    const aviso = { clave: "becaAsignada", tipo: "beca", enlace: "/inicio", excepto: admin };
    assert.equal(await avisar([admin, usuario, usuario, null], aviso), 1);
    await una("UPDATE usuario SET activo = false WHERE id = $1", [usuario]);
    assert.equal(await avisar([usuario], aviso), 0);
  });
  await regla("lo contable solo llega a contables y dueños, aunque otro tenga el permiso puesto", async () => {
    await una("INSERT INTO usuario_permiso (usuario_id, permiso_id, concedido) SELECT $1, id, true FROM permiso WHERE codigo = 'contabilidad.aprobar'", [admin]);
    const contable = await persona("contabilidad");
    const quienes = await quienesPueden("contabilidad.aprobar");
    assert.ok(quienes.includes(contable) && !quienes.includes(admin));
  });
  await regla("un patrocinador nuevo avisa al estudiante; cambiar solo el monto, no", async () => {
    const p = String((await una("INSERT INTO patrocinador (nombre, email, estado) VALUES ('Zz', 'zz-p@prueba.invalid', 'activo') RETURNING id")).id);
    for (const monto of ["10", "20"]) assert.equal((await asignarBeca({ estado: "inicial" } as never, formulario({ estudiante, patrocinador: p, monto }))).estado, "ok");
    assert.equal(await recibio(usuario, "becaAsignada"), 1);
  });
  await regla("cambiar el horario de una materia de la carrera avisa a los inscritos, no al docente; guardar sin cambios, no", async () => {
    const hoy = "(now() AT TIME ZONE 'America/Santo_Domingo')::date";
    const periodo = String((await una(`INSERT INTO periodo (nombre, fecha_inicio, fecha_fin, estado) VALUES ('Zz', ${hoy} - 5, ${hoy} + 60, 'planificado') RETURNING id`)).id);
    const materia = String((await una("INSERT INTO materia (nombre, periodo_id, horario, estado, profesor_usuario_id) VALUES ('Zz', $1, 'Lunes 10:00 - 12:00', 'activa', $2) RETURNING id", [periodo, docente])).id);
    await una("INSERT INTO inscripcion (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'activa')", [estudiante, materia, periodo]);
    const guardar = (horario: string) => guardarMateria({ estado: "inicial" } as never, formulario({ id: materia, nombre: "Zz", horario, periodo, profesor: "Zz", estado: "activa", creditos: "3" }));
    assert.equal((await guardar("Lunes 10:00 - 12:00")).estado, "ok");
    assert.equal(await recibio(usuario, "horarioDeClase"), 0);
    assert.equal((await guardar("Martes 10:00 - 12:00")).estado, "ok");
    assert.equal(await recibio(usuario, "horarioDeClase"), 1);
    assert.equal(await recibio(docente, "horarioDeClase"), 0);

    const tarea = String((await una("INSERT INTO asignacion (materia_id, titulo, tipo, fecha_vencimiento) VALUES ($1, 'Zz tarea', 'tarea', now() + interval '9 days') RETURNING id", [materia])).id);
    entrar(docente, "admin", ["academico.escribir"]);
    const editar = (vence: string) => editarTareaClase(formulario({ id: tarea, titulo: "Zz tarea", vence, puntaje_maximo: "100", modo_entrega: "ambos" }));
    assert.equal((await editar("2027-05-01T10:00")).estado, "ok");
    assert.equal((await editar("2027-05-01T10:00")).estado, "ok");
    assert.equal(await recibio(usuario, "tareaNuevaFecha"), 1);
    entrar(admin, "admin");
  });
  await regla("un equipo prestado avisa a quien lo recibe y la víspera de devolverlo", async () => {
    const activo = String((await una("INSERT INTO inventario_activo (codigo, codigo_qr, nombre, categoria, ubicacion, estado) VALUES ('ZZ-' || left(gen_random_uuid()::text, 8), 'ZZ-' || gen_random_uuid(), 'Zz laptop', 'mobiliario', 'Zz', 'operativo') RETURNING id")).id);
    const manana = String((await una("SELECT ((now() AT TIME ZONE 'America/Santo_Domingo')::date + 1)::text AS d")).d);
    assert.equal((await operarActivo({ estado: "inicial" } as never, formulario({ operacion: "prestar", id: activo, responsable: docente, devolucion: manana }))).estado, "ok");
    assert.equal(await recibio(docente, "activoPrestadoHasta"), 1);
    assert.equal((await recordatoriosDeAhora(600)).filter((r) => r.usuario_id === docente && r.clave.startsWith("devolucion:")).length, 1);
  });
  await regla("si le cambian la función, la persona se entera", async () => {
    assert.equal((await cambiarRol({ estado: "inicial" } as never, formulario({ id: docente, rol: "habitudes" }))).estado, "ok");
    assert.equal(await recibio(docente, "rolCambiado"), 1);
  });
});
process.exit();

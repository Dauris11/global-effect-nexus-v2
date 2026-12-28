// El expediente no se pisa ni se duplica: documento repetido, dos personas editando y patrocinios antes de borrar.
// Uso: npx tsx --env-file=.env.local scripts/probar-expediente-choques-bd.ts (todo en una transacción que se deshace)
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { entrar, formulario, reglas } from "./dobles-de-acciones";

const { actualizarExpediente, crearExpediente, eliminarExpediente } = await import("../src/server/expedientes/acciones");
const { cargarCandidatos, guardarReclutadoEnBase } = await import("../src/server/habitudes/reclutamiento-nucleo");
const { puedeConvocar } = await import("../src/server/reuniones/alcance");
const { enTransaccion } = await import("../src/lib/db");
const inicial = { estado: "inicial" } as never;

await enPrueba(async (una) => {
  const regla = reglas(una);
  const persona = async (rol: string, nombre: string) =>
    String((await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', $1, id FROM rol WHERE nombre = $2 RETURNING id", [nombre, rol])).id);
  const ficha = async (cedula: string | null, de: string | null = null, profesor: string | null = null) =>
    String((await una("INSERT INTO estudiante (nombre, estado, cedula, reclutado_por, facilitador_habitudes) VALUES ('Zz Choque', 'postulado', $1, $2, $3) RETURNING id", [cedula, de, profesor])).id);
  const version = async (id: string) => String((await una("SELECT updated_at::text AS v FROM estudiante WHERE id = $1", [id])).v);
  const admin = await persona("admin", "Zz Admin");
  const comoAdmin = () => entrar(admin, "admin", ["expedientes.leer", "expedientes.escribir"]);
  const guardar = (id: string, campos: Record<string, string>) => actualizarExpediente(inicial, formulario({ id, nombre: "Zz Choque", estado: "postulado", ...campos }));

  await regla("el mismo documento, escrito con otros guiones, no abre un segundo expediente", async () => {
    comoAdmin();
    await ficha("990-1234567-1");
    const antes = (await una("SELECT count(*)::int AS n FROM estudiante")).n;
    const r = await crearExpediente(inicial, formulario({ nombre: "Zz Otra", estado: "postulado", cedula: "99012345671", sin_redirigir: "1" }));

    assert.equal(r.estado, "cedula_repetida");
    assert.equal((await una("SELECT count(*)::int AS n FROM estudiante")).n, antes);
    assert.equal((await crearExpediente(inicial, formulario({ nombre: "Zz Otra", estado: "postulado", cedula: "990-7654321-1", sin_redirigir: "1" }))).estado, "ok");
  });
  await regla("al editar: el de otra persona se rechaza y el propio no estorba", async () => {
    comoAdmin();
    await ficha("990-1111111-1");
    const e = await ficha("990-2222222-1");

    assert.equal((await guardar(e, { cedula: "990 1111111 1" })).estado, "cedula_repetida");
    assert.equal((await guardar(e, { cedula: "99022222221" })).estado, "ok");
    assert.equal((await guardar(await ficha(null), {})).estado, "ok");
  });
  await regla("quien guarda sobre una ficha que otra persona cambió recibe el aviso y no pisa nada", async () => {
    comoAdmin();
    const e = await ficha(null);
    const vista = await version(e);

    // Dentro de una transacción `now()` no avanza, así que se simula al revés: esta pantalla abrió una versión anterior.
    const anterior = vista.replace(/\.\d+/, ".000001");

    await una("UPDATE estudiante SET telefono = '809-000-0001' WHERE id = $1", [e]);
    assert.equal((await guardar(e, { version: anterior, telefono: "809-999-9999" })).estado, "cambio");
    assert.equal((await una("SELECT telefono FROM estudiante WHERE id = $1", [e])).telefono, "809-000-0001");
    assert.equal((await guardar(e, { version: await version(e), telefono: "809-999-9999" })).estado, "ok");
  });
  await regla("un expediente con patrocinio, aunque esté cerrado, no se borra", async () => {
    entrar(admin, "owner");
    const { estudiante } = await becadoDePrueba(una, "Zz Patrocinado");
    const p = String((await una("INSERT INTO patrocinador (nombre) VALUES ('Zz Patro') RETURNING id")).id);

    await una("INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto, estado, fecha_inicio, fecha_fin) VALUES ($1, $2, 1, 'finalizado', '2026-01-01', '2026-06-01')", [estudiante, p]);
    const r = await eliminarExpediente(inicial, formulario({ id: estudiante }));

    assert.equal(r.estado, "en_uso");
    assert.equal(r.deps?.sponsorships, 1);
  });
  await regla("dos profesores con el mismo nombre no comparten candidatos: manda la cuenta", async () => {
    const [una1, otra] = [await persona("habitudes", "Zz Igual"), await persona("habitudes", "Zz Igual")];
    const suya = await ficha(null, una1, "Zz Igual");
    const vieja = await ficha(null, null, "Zz Igual");
    const ve = async (usuarioId: string, esDirector = false) => new Set((await cargarCandidatos({ usuarioId, nombre: "Zz Igual", esDirector })).map((f) => f.id));

    assert.deepEqual([(await ve(una1)).has(suya), (await ve(una1)).has(vieja), (await ve(otra)).has(suya), (await ve(otra)).has(vieja)], [true, false, false, false]);
    assert.ok((await ve(admin, true)).has(vieja), "la dirección sí la ve, para asignarle profesor");
    const quien = { id: otra, nombre: "Zz Igual", rol: "habitudes", permisos: ["expedientes.postular"] } as never;
    assert.equal(await enTransaccion((c) => puedeConvocar(c, quien, [vieja])), false);
    assert.equal(await enTransaccion((c) => puedeConvocar(c, { ...(quien as object), id: una1 } as never, [suya])), true);
    const [fila] = await cargarCandidatos({ usuarioId: una1, nombre: "Zz Igual", esDirector: false }, suya);
    assert.equal(fila.ficha.version, await version(suya), "la ficha lleva su versión");
    assert.ok(guardarReclutadoEnBase);
  });
  await regla("el texto de las amonestaciones de antes no se pierde al guardar otra cosa, y se puede corregir", async () => {
    comoAdmin();
    const e = await ficha(null);
    const leer = async () => (await una("SELECT amonestaciones FROM estudiante WHERE id = $1", [e])).amonestaciones;

    await una("UPDATE estudiante SET amonestaciones = 'Zz de antes' WHERE id = $1", [e]);
    assert.equal((await guardar(e, { telefono: "809-000-0002" })).estado, "ok");
    assert.equal(await leer(), "Zz de antes");
    assert.equal((await guardar(e, { amonestaciones: "" })).estado, "ok");
    assert.equal(await leer(), null);
  });
  await regla("un grupo que todavía no existe se rechaza y se dice; el que ya tenía no estorba", async () => {
    comoAdmin();
    await una("INSERT INTO parametro_institucional (clave, valor) VALUES ('becas.grupo_actual', '10') ON CONFLICT (clave) DO UPDATE SET valor = '10'");
    const e = await ficha(null);

    assert.equal((await guardar(e, { grupo: "100" })).estado, "grupo_invalido");
    assert.equal((await guardar(e, { grupo: "10" })).estado, "ok");
    await una("UPDATE estudiante SET grupo = 55 WHERE id = $1", [e]);
    assert.equal((await guardar(e, { grupo: "55" })).estado, "ok");
    assert.equal((await crearExpediente(inicial, formulario({ nombre: "Zz Otra", estado: "postulado", grupo: "100", sin_redirigir: "1" }))).estado, "grupo_invalido");
  });
  await regla("el nombre del expediente es el de su cuenta; el correo de entrada solo se avisa", async () => {
    comoAdmin();
    const { estudiante, usuario } = await becadoDePrueba(una, "Zz Con Cuenta");
    const fila = await una("SELECT estado::text AS estado, email::text AS email FROM usuario u JOIN estudiante e ON e.usuario_id = u.id WHERE e.id = $1".replace("email::text", "u.email::text"), [estudiante]);
    const r = await actualizarExpediente(inicial, formulario({ id: estudiante, nombre: "Zz Nombre Nuevo", estado: String(fila.estado), email: "zz-otro@prueba.invalid" }));

    assert.equal(r.estado, "ok");
    assert.equal(r.correoDeAcceso, fila.email);
    assert.deepEqual(await una("SELECT nombre, email::text AS email FROM usuario WHERE id = $1", [usuario]), { nombre: "Zz Nombre Nuevo", email: fila.email });
  });
});
process.exit(process.exitCode ?? 0);

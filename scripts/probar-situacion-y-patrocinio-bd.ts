// Un solo camino para cambiar la situación (motivo, historial, cuenta) y el patrocinio de quien sale: se cierra solo o lo
// decide el dueño, según Configuración. En una transacción que se deshace.
// Uso: npx tsx --env-file=.env.local scripts/probar-situacion-y-patrocinio-bd.ts
import assert from "node:assert/strict";

import { aplicarMigracion, becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { entrar, formulario, reglas } from "./dobles-de-acciones";

await enPrueba(async (una) => {
  await aplicarMigracion(una, "0250_patrocinio_decision.sql", "patrocinio_decision");
  const regla = reglas(una);
  const { consultar } = await import("../src/lib/db");
  const { cambiarSituacionExpediente } = await import("../src/server/expedientes/acciones");
  const { moverEnEmbudoAction } = await import("../src/server/expedientes/acciones-embudo");
  const { moverEnLoteAction, volverEnLoteAction } = await import("../src/server/expedientes/acciones-lote");
  const { patrociniosPorDecidir } = await import("../src/server/patrocinadores/decisiones");
  const { decidirPatrocinioAction } = await import("../src/server/patrocinadores/decisiones-acciones");
  const { guardarParametros } = await import("../src/server/parametros/acciones");
  const inicial = { estado: "inicial" } as never;
  const id = async (sql: string, v: unknown[] = []) => String(((await una(sql, v)) as Record<string, string>).id);
  const persona = (rol: string) => id("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1, id FROM rol WHERE nombre = $1 RETURNING id", [rol]);
  const [admin, dueño, tecnico] = [await persona("admin"), await persona("owner"), await persona("developer")];
  const comoAdmin = () => entrar(admin, "admin");
  const pasar = async (e: string, nuevo_estado: string, motivo = "Zz") => (await cambiarSituacionExpediente(inicial, formulario({ estudiante: e, nuevo_estado, motivo }))).estado;
  const situacion = async (e: string) => ((await una("SELECT estado::text AS estado FROM estudiante WHERE id = $1", [e])) as Record<string, string>).estado;
  const beca = async (e: string) => ((await una("SELECT id, estado FROM asignacion_beca WHERE estudiante_id = $1", [e])) as Record<string, string>);
  const patrocinado = async (estado = "activo") => {
    const { estudiante } = await becadoDePrueba(una, "Zz Patrocinado");
    const p = await id("INSERT INTO patrocinador (nombre, tipo, estado) VALUES ('Zz Patro', 'otro', 'activo') RETURNING id");
    await una("INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto, fecha_inicio, estado) VALUES ($1, $2, 1, '2026-01-01', 'activo')", [estudiante, p]);
    await una("UPDATE estudiante SET estado = $2::estado_estudiante, universidad_id = (SELECT c.universidad_id FROM pensum p JOIN carrera c ON c.id = p.carrera_id LIMIT 1), carrera_id = (SELECT carrera_id FROM pensum LIMIT 1), pensum_id = (SELECT id FROM pensum LIMIT 1), matricula = 'ZZ-1' WHERE id = $1", [estudiante, estado]);
    return estudiante;
  };
  const pendiente = async (e: string) => (await patrociniosPorDecidir()).some((p) => p.estudiante_id === e);
  const decidir = async (e: string, decision: string) => (await decidirPatrocinioAction(inicial, formulario({ beca: (await beca(e)).id, decision }))).estado;

  await regla("Volver a una etapa anterior: solo con motivo, y queda en el historial", async () => {
    comoAdmin();
    const e = await patrocinado("graduado");
    assert.equal(await pasar(e, "reclutado", ""), "motivo_requerido");
    assert.equal(await situacion(e), "graduado");
    assert.equal(await pasar(e, "reclutado", "Zz vuelve"), "ok");
    const etapa = (await una("SELECT motivo, usuario_id::text AS por FROM estudiante_etapa WHERE estudiante_id = $1 ORDER BY id DESC LIMIT 1", [e])) as Record<string, string>;
    assert.deepEqual(etapa, { motivo: "Zz vuelve", por: admin });
  });
  await regla("La beca directa, sin Academia ni filtros, sigue valiendo sin motivo", async () => {
    comoAdmin();
    assert.equal(await pasar(await patrocinado("reclutado"), "activo", ""), "ok");
  });
  await regla("El tablero y el lote piden el mismo motivo para volver atrás", async () => {
    comoAdmin();
    const [a, b, c] = [await patrocinado("academia_liderazgo"), await patrocinado("postulado"), await patrocinado("postulado")];
    assert.equal((await moverEnEmbudoAction(a, "postulado")).estado, "motivo_requerido");
    assert.equal((await moverEnEmbudoAction(a, "postulado", "Zz")).estado, "ok");
    assert.equal((await volverEnLoteAction([b, c], "reclutado", " ")).estado, "motivo_requerido");
    assert.deepEqual(await volverEnLoteAction([a, b, c, a], "reclutado", "Zz lote"), { estado: "ok", movidos: 3, omitidos: 0 });
    assert.deepEqual([await situacion(b), await situacion(c)], ["reclutado", "reclutado"]);
    assert.equal((await moverEnLoteAction([b], "postulado")).movidos, 1);
  });
  await regla("Suspendido: el patrocinio sigue abierto y se avisa solo al dueño; retirarlo después sí lo cierra", async () => {
    comoAdmin();
    const e = await patrocinado();
    assert.equal(await pasar(e, "suspendido"), "ok");
    assert.equal((await beca(e)).estado, "activo");
    assert.equal(await pendiente(e), true);
    const roles = await consultar<{ rol: string }>("SELECT DISTINCT r.nombre AS rol FROM notificacion n JOIN usuario u ON u.id = n.usuario_id JOIN rol r ON r.id = u.rol_id WHERE n.titulo = 'Decide un patrocinio'", []);
    assert.deepEqual(roles.map((r) => r.rol), ["owner"]);
    assert.equal(await pasar(e, "retirado"), "ok");
    assert.equal((await beca(e)).estado, "finalizado");
    assert.equal(await pendiente(e), false);
  });
  await regla("Suspendido que vuelve: conserva su patrocinio y no queda nada por decidir", async () => {
    comoAdmin();
    const e = await patrocinado();
    await pasar(e, "suspendido");
    assert.equal(await pasar(e, "activo", ""), "ok");
    assert.deepEqual([(await beca(e)).estado, await pendiente(e)], ["activo", false]);
  });
  await regla("El que quedó abierto de antes espera al dueño y nadie lo cierra solo", async () => {
    const e = await patrocinado("graduado");
    assert.equal(await pendiente(e), true);
    comoAdmin();
    assert.equal(await pasar(e, "retirado"), "ok");
    assert.deepEqual([(await beca(e)).estado, await pendiente(e)], ["activo", true]);
  });
  await regla("Decide el dueño: ni el equipo técnico ni Administración", async () => {
    const e = await patrocinado("suspendido");
    // La puerta puede rechazar (sin permiso) o contestar que no: las dos valen, y el patrocinio no cambia.
    const negado = () => decidir(e, "cerrar").catch(() => "no_permitido");
    entrar(tecnico, "developer");
    assert.equal(await negado(), "no_permitido");
    comoAdmin();
    assert.equal(await negado(), "no_permitido");
    assert.equal((await beca(e)).estado, "activo");
    entrar(dueño, "owner");
    assert.equal(await decidir(e, "mantener"), "ok");
    assert.deepEqual([(await beca(e)).estado, await pendiente(e), await decidir(e, "cerrar")], ["activo", false, "ya_decidido"]);
    const otro = await patrocinado("suspendido");
    assert.equal(await decidir(otro, "cerrar"), "ok");
    assert.equal((await beca(otro)).estado, "finalizado");
  });
  await regla("La regla se cambia en Configuración, y solo la cambia el dueño", async () => {
    comoAdmin();
    assert.equal((await guardarParametros(inicial, formulario({ "patrocinio.suspendido": "cerrar" }))).estado, "sin_cambios");
    entrar(dueño, "owner");
    assert.equal((await guardarParametros(inicial, formulario({ "patrocinio.suspendido": "tal vez" }))).estado, "invalido");
    assert.equal((await guardarParametros(inicial, formulario({ "patrocinio.suspendido": "cerrar", "patrocinio.graduado": "decidir" }))).estado, "ok");
    comoAdmin();
    const [s, g] = [await patrocinado(), await patrocinado()];
    await pasar(s, "suspendido");
    await pasar(g, "graduado");
    assert.deepEqual([(await beca(s)).estado, (await beca(g)).estado], ["finalizado", "activo"]);
  });
});

// Lo que la cuenta recuerda del recorrido guiado: retomar, «Ahora no», permiso nuevo y no escribir en cuentas ajenas.
// Todo se deshace. Uso: npx tsx --env-file=.env.local scripts/probar-recorrido-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";
import { entrar, reglas } from "./dobles-de-acciones";

const { aplazarRecorrido, cargarRecorrido, guardarAvanceRecorrido } = await import("../src/server/recorrido/acciones");
const { avisoRecorrido } = await import("../src/server/recorrido/consultas");
const { HERRAMIENTAS_MANUAL } = await import("../src/server/ia/herramientas/manual");
const { PERMISOS_POR_ROL } = await import("../src/lib/rbac");

const sesion = () => (globalThis as unknown as { __sesion: Parameters<typeof avisoRecorrido>[0] & Record<string, unknown> }).__sesion;

await enPrueba(async (una) => {
  const regla = reglas(una);
  const id = (await una("INSERT INTO usuario (email, nombre, activo, rol_id, metadata) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Recorrido', true, id, '{\"otra\": 1}'::jsonb FROM rol WHERE nombre = 'chofer' RETURNING id")).id as unknown as string;
  const guardado = async () => (await una("SELECT metadata FROM usuario WHERE id = $1", [id])).metadata as unknown as { otra?: number; recorrido?: { vistas?: string[]; fin?: boolean; veces?: number; aplazado?: string } };
  const yo = () => entrar(id, "chofer", [...PERMISOS_POR_ROL.chofer]);
  const terminar = async () => { for (const p of await cargarRecorrido("pendiente", "es")) await guardarAvanceRecorrido(p.claves); };

  await regla("cuenta nueva: se ofrece, se retoma donde quedó y al terminar calla", async () => {
    yo();
    assert.equal((await avisoRecorrido(sesion()))?.tipo, "primera");
    const pasos = await cargarRecorrido("pendiente", "es");

    await guardarAvanceRecorrido(pasos[0].claves);
    const seguir = await cargarRecorrido("pendiente", "es");

    assert.equal((await avisoRecorrido(sesion()))?.tipo, "seguir");
    assert.equal(seguir[0].id, pasos[1].id);
    await terminar();
    assert.equal(await avisoRecorrido(sesion()), null);
    assert.equal((await guardado()).recorrido?.fin, true);
    assert.equal((await guardado()).otra, 1, "el resto de metadata no se toca");
    assert.equal((await cargarRecorrido("completo", "es")).length, pasos.length, "desde Ayuda sale entero");
  });

  await regla("dos «Siguiente» a la vez no se pisan", async () => {
    yo();
    const pasos = await cargarRecorrido("pendiente", "es");

    await Promise.all(pasos.map((p) => guardarAvanceRecorrido(p.claves)));
    assert.equal((await cargarRecorrido("pendiente", "es")).length, 0);
  });

  await regla("un permiso nuevo trae solo lo suyo", async () => {
    yo();
    await terminar();
    Object.assign(sesion(), { excepciones: [{ permiso: "inventario.leer", concedido: true }] });
    assert.deepEqual(await avisoRecorrido(sesion()), { tipo: "nuevo", cuantas: 2 });
    assert.deepEqual((await cargarRecorrido("pendiente", "es")).map((p) => p.claves).sort(), [["inventarioVer"], ["reportesVer"]], "el inventario y su reporte");
  });

  await regla("«Ahora no» espera a mañana y a la tercera deja de insistir; dejarlo a medias no gasta ninguna", async () => {
    yo();
    await aplazarRecorrido(false);
    assert.equal(await avisoRecorrido(sesion()), null);
    assert.equal((await guardado()).recorrido?.veces, 0);
    await aplazarRecorrido(true);
    await aplazarRecorrido(true);
    await una("UPDATE usuario SET metadata = jsonb_set(metadata, '{recorrido,aplazado}', '\"2020-01-01\"') WHERE id = $1", [id]);
    assert.equal((await avisoRecorrido(sesion()))?.tipo, "primera");
    await aplazarRecorrido(true);
    await una("UPDATE usuario SET metadata = jsonb_set(metadata, '{recorrido,aplazado}', '\"2020-01-01\"') WHERE id = $1", [id]);
    assert.equal(await avisoRecorrido(sesion()), null);
  });

  await regla("del navegador solo se aceptan claves de esa persona", async () => {
    yo();
    await guardarAvanceRecorrido(["cajasAprobar", "<x>", "viajeHoy"]);
    assert.deepEqual((await guardado()).recorrido?.vistas, ["viajeHoy"]);
  });

  await regla("con «Ver como» o suplantando se puede mirar, pero ni avisa ni escribe", async () => {
    for (const ajena of [{ rolReal: "owner" }, { suplantando: true }]) {
      yo();
      Object.assign(sesion(), ajena);
      assert.equal(await avisoRecorrido(sesion()), null);
      assert.ok((await cargarRecorrido("completo", "es")).length > 0);
      await guardarAvanceRecorrido(["viajeHoy"]);
      await aplazarRecorrido(true);
      assert.equal((await guardado()).recorrido, undefined);
    }
  });

  await regla("Elly dice dónde se hace, y solo lo de esa cuenta", async () => {
    const buscar = async (consulta: string) => (await HERRAMIENTAS_MANUAL[0].ejecutar(sesion() as never, { consulta }, {} as never)).texto;

    yo();
    assert.match(await buscar("iniciar el viaje"), /accion\.viajeHoy/);
    assert.doesNotMatch(await buscar("aprobar arqueos de caja"), /cajasAprobar/);
  });
});

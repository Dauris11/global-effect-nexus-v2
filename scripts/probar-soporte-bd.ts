// Reportar un error, sugerir y escribir desde Ayuda. En una transacción que se deshace, sin red.
// Uso: npx tsx --env-file=.env.local scripts/probar-soporte-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";
import { entrar, formulario } from "./dobles-de-acciones";

const { enviarReporte } = await import("../src/server/soporte/acciones");
const { destinosDeSoporte } = await import("../src/server/soporte/envio");

await enPrueba(async (una) => {
  const cuenta = async (rol: string, correo: string, nombre: string) => String((await una("INSERT INTO usuario (email, nombre, rol_id) SELECT $2, $3, id FROM rol WHERE nombre = $1 RETURNING id", [rol, correo, nombre])).id);
  const quien = await cuenta("estudiante", `zz-${crypto.randomUUID()}@prueba.invalid`, "Zz Reporta");
  const recibe = await cuenta("developer", "zz-soporte@prueba.invalid", "Zz Recibe");
  const mandar = async (campos: Record<string, string>) => (await enviarReporte({ estado: "inicial" }, formulario({ tipo: "error", mensaje: "No abre <b>mi</b> perfil", pantalla: "/configuracion/perfil", ...campos }))).estado;

  await una("DELETE FROM parametro_institucional WHERE clave LIKE 'soporte.%' RETURNING clave").catch(() => null);
  entrar(quien, "estudiante");
  assert.equal(await mandar({}), "sin_destino");
  await una("INSERT INTO parametro_institucional (clave, valor) VALUES ('soporte.principal', 'zz-soporte@prueba.invalid') RETURNING clave");
  assert.deepEqual(await destinosDeSoporte(), [{ clave: "principal", nombre: "Zz Recibe" }]);
  console.log("✓ solo se ofrece a quien tiene correo puesto, y la dirección no sale");

  assert.equal(await mandar({ mensaje: "  " }), "vacio");
  assert.equal(await mandar({ tipo: "otro" }), "invalido");
  assert.equal(await mandar({ destino: "ajeno@correo.com" }), "invalido");
  assert.equal(await mandar({ destino: "segundo" }), "sin_destino");
  console.log("✓ nadie elige una dirección que no esté puesta");

  assert.equal(await mandar({}), "ok");
  const correo = await una("SELECT destinatario, asunto, cuerpo_html FROM correo_cola WHERE tipo = 'soporte' ORDER BY created_at DESC LIMIT 1");
  assert.equal(correo.destinatario, "zz-soporte@prueba.invalid");
  assert.match(String(correo.asunto), /Error en el portal: Zz Reporta/);
  assert.match(String(correo.cuerpo_html), /&lt;b&gt;mi/);
  assert.match(String(correo.cuerpo_html), /\/configuracion\/perfil/);
  assert.equal(Number((await una("SELECT count(*)::int AS n FROM notificacion WHERE usuario_id = $1", [recibe])).n), 1);
  console.log("✓ llega por correo con quién y dónde, el texto va escapado, y avisa en la campana");

  for (let i = 0; i < 9; i++) assert.equal(await mandar({ pantalla: "/x?q=Nombre" }), "ok");
  assert.equal(await mandar({}), "tope");
  assert.equal(Number((await una("SELECT count(*)::int AS n FROM correo_cola WHERE tipo = 'soporte' AND cuerpo_html LIKE '%q=Nombre%'")).n), 0);
  console.log("✓ diez por hora, y los filtros de la dirección no viajan");
});
process.exit(0);

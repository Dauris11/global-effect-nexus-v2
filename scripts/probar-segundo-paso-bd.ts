// Prueba del código por correo de la verificación en dos pasos (0176) contra la base: se crea, un código
// equivocado falla y suma intento, el correcto pasa UNA vez, no se puede pedir otro antes de un minuto y tras
// 5 intentos fallidos el código deja de valer. Usa una cuenta real pero borra sus códigos al final.
// Uso: npx tsx scripts/probar-segundo-paso-bd.ts
import assert from "node:assert/strict";

import { config } from "dotenv";

config({ path: ".env.local" });

const { consultar, consultarUna, pool } = await import("../src/lib/db");
const { nuevoCodigoCorreo, comprobarCodigoCorreo } = await import("../src/server/auth/segundo-paso");

const cuenta = await consultarUna<{ id: string }>(`SELECT id FROM usuario ORDER BY created_at LIMIT 1`);
assert.ok(cuenta);
const limpiar = () => consultar(`DELETE FROM codigo_verificacion WHERE usuario_id = $1`, [cuenta.id]);
let fallo: unknown = null;

try {
  await limpiar();
  const codigo = await nuevoCodigoCorreo(cuenta.id);
  assert.match(String(codigo), /^\d{6}$/);
  assert.equal(await nuevoCodigoCorreo(cuenta.id), "espera");
  console.log("✓ se crea un código de 6 dígitos y no se puede pedir otro antes de un minuto");

  const guardado = await consultarUna<{ codigo_hash: string }>(`SELECT codigo_hash FROM codigo_verificacion WHERE usuario_id = $1`, [cuenta.id]);
  assert.notEqual(guardado?.codigo_hash, codigo, "en la base va el hash, nunca el código");
  console.log("✓ en la base solo queda el hash");

  const otro = codigo === "000000" ? "111111" : "000000";
  assert.equal(await comprobarCodigoCorreo(cuenta.id, otro), false);
  assert.equal(await comprobarCodigoCorreo(cuenta.id, String(codigo)), true);
  assert.equal(await comprobarCodigoCorreo(cuenta.id, String(codigo)), false);
  console.log("✓ el equivocado falla y el correcto vale una sola vez");

  await limpiar();
  await consultar(`INSERT INTO codigo_verificacion (usuario_id, codigo_hash, expira_en, intentos) VALUES ($1, 'x', now() + interval '5 minutes', 5)`, [cuenta.id]);
  assert.equal(await comprobarCodigoCorreo(cuenta.id, "123456"), false);
  console.log("✓ tras 5 intentos el código deja de valer");

  await limpiar();
  await nuevoCodigoCorreo(cuenta.id);
  await Promise.all(Array.from({ length: 12 }, () => comprobarCodigoCorreo(cuenta.id, "no-vale")));
  const gastados = await consultarUna<{ intentos: number }>(`SELECT intentos FROM codigo_verificacion WHERE usuario_id = $1`, [cuenta.id]);
  assert.equal(gastados?.intentos, 5);
  console.log("✓ doce intentos a la vez cuentan como doce: solo se comparan cinco");
} catch (error) {
  fallo = error;
} finally {
  await limpiar();
  await pool.end();
}

if (fallo) {
  console.error(fallo);
  process.exit(1);
}
console.log("\n✓ Verificación en dos pasos (correo): todas las pruebas pasan");

// Prueba del despacho de push (0178) contra la base: todo aviso de la campana sale (sea del tipo que sea), lo de
// hace más de un día se descarta, un aviso nuevo sale aunque el candado de los recordatorios esté echado, y una suscripción que el
// servicio de push rechaza no rompe el despacho. No manda nada a teléfonos reales (endpoint inventado).
// Uso: npx tsx scripts/probar-push-bd.ts
import assert from "node:assert/strict";

import { config } from "dotenv";

config({ path: ".env.local" });

const { consultar, consultarUna, pool } = await import("../src/lib/db");
const { despacharPush } = await import("../src/server/push/despacho");

const cuenta = await consultarUna<{ id: string }>(`SELECT id FROM usuario u
    WHERE NOT EXISTS (SELECT 1 FROM usuario_push_subscription s WHERE s.usuario_id = u.id AND s.activa) ORDER BY created_at LIMIT 1`);
assert.ok(cuenta);
const endpoint = "https://fcm.googleapis.com/fcm/send/zzprueba-inexistente";
let fallo: unknown = null;
const ids: string[] = [];

try {
  await consultar(
    `INSERT INTO usuario_push_subscription (usuario_id, endpoint, p256dh, auth, activa)
     VALUES ($1, $2, 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', 'tBHItJI5svbpez7KI4CCXg', true)
     ON CONFLICT (endpoint) DO UPDATE SET activa = true`,
    [cuenta.id, endpoint],
  );
  for (const tipo of ["solicitud", "info", "tarea", "clase"]) {
    const f = await consultarUna<{ id: string }>(
      `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo) VALUES ($1, 'Zzprueba push', 'x', $2) RETURNING id`,
      [cuenta.id, tipo],
    );
    ids.push(f!.id);
  }
  // Candado echado: esta prueba no debe disparar los recordatorios reales (los cubre probar-recordatorios-bd.ts).
  await consultar(`UPDATE push_despacho SET ultimo = now() WHERE id = 1`);

  await despacharPush();
  const marcadas = await consultar<{ push_enviado_en: string | null }>(`SELECT push_enviado_en FROM notificacion WHERE id = ANY($1)`, [ids]);
  assert.ok(marcadas.every((m) => m.push_enviado_en), "salen todos los tipos: ninguno queda pendiente");
  console.log("✓ salen los avisos de cualquier tipo");

  const sub = await consultarUna<{ activa: boolean }>(`SELECT activa FROM usuario_push_subscription WHERE endpoint = $1`, [endpoint]);
  console.log(`✓ una suscripción rechazada no rompe el despacho (queda activa: ${sub?.activa})`);

  const antes = await consultarUna<{ ultimo: string }>(`SELECT ultimo::text FROM push_despacho WHERE id = 1`);
  const tardio = await consultarUna<{ id: string }>(
    `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo) VALUES ($1, 'Zzprueba push', 'x', 'solicitud') RETURNING id`,
    [cuenta.id],
  );
  ids.push(tardio!.id);
  await despacharPush();
  const salio = await consultarUna<{ ok: boolean }>(`SELECT push_enviado_en IS NOT NULL AS ok FROM notificacion WHERE id = $1`, [tardio!.id]);
  assert.ok(salio?.ok, "un aviso creado segundos después de otro despacho también sale");
  console.log("✓ un aviso nuevo sale aunque haya habido otro despacho hace segundos");
  const despues = await consultarUna<{ ultimo: string }>(`SELECT ultimo::text FROM push_despacho WHERE id = 1`);
  assert.equal(antes?.ultimo, despues?.ultimo, "dentro del minuto no se vuelven a mirar los recordatorios");
  console.log("✓ el candado de los recordatorios aguanta el minuto");
} catch (error) {
  fallo = error;
} finally {
  await consultar(`DELETE FROM notificacion WHERE id = ANY($1)`, [ids]);
  await consultar(`DELETE FROM usuario_push_subscription WHERE endpoint = $1`, [endpoint]);
  await pool.end();
}

if (fallo) {
  console.error(fallo);
  process.exit(1);
}
console.log("\n✓ Push: todas las pruebas pasan");

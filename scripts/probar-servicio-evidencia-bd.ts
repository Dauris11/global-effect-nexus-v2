// Prueba de la evidencia del servicio mensual contra la base: subir (fila) → aprobar marca
// `hizo_servicio` SIN tocar `asistio_reunion` → una segunda revisión no pisa → rechazar deja el
// servicio sin marcar. Crea un estudiante TEMPORAL y lo borra al final (CASCADE se lleva lo demás).
// Uso: npx tsx scripts/probar-servicio-evidencia-bd.ts
import assert from "node:assert/strict";

import { config } from "dotenv";

config({ path: ".env.local" });

const { consultarUna, pool } = await import("../src/lib/db");
const { revisarEvidenciaEnBase } = await import("../src/server/bienestar/evidencias-nucleo");

const revisor = await consultarUna<{ id: string }>(`SELECT id FROM usuario ORDER BY created_at LIMIT 1`);
assert.ok(revisor, "no hay usuarios");

const est = await consultarUna<{ id: string }>(
  `INSERT INTO estudiante (nombre, matricula) VALUES ('Zzprueba Servicio Temporal', '9999-0002') RETURNING id`,
);
assert.ok(est);

let fallo: unknown = null;

try {
  const mes = "2026-11";
  const evidencia = (estado = "pendiente") =>
    consultarUna<{ id: string }>(
      `INSERT INTO evidencia_servicio (estudiante_id, mes, archivo_ruta, archivo_tipo, estado)
       VALUES ($1, $2, 'servicio/prueba.jpg', 'image/jpeg', $3) RETURNING id`,
      [est.id, mes, estado],
    );

  // La reunión ya estaba marcada a mano: aprobar el servicio no debe borrarla.
  await consultarUna(
    `INSERT INTO registro_servicio (estudiante_id, mes, hizo_servicio, asistio_reunion) VALUES ($1, $2, FALSE, TRUE)`,
    [est.id, mes],
  );

  const primera = await evidencia();
  const aprobada = await revisarEvidenciaEnBase(primera!.id, "aprobada", null, revisor.id);
  assert.deepEqual(aprobada, { estudiante_id: est.id, mes });

  let reg = await consultarUna<{ hizo_servicio: boolean; asistio_reunion: boolean }>(
    `SELECT hizo_servicio, asistio_reunion FROM registro_servicio WHERE estudiante_id = $1 AND mes = $2`,
    [est.id, mes],
  );
  assert.deepEqual(reg, { hizo_servicio: true, asistio_reunion: true }, "aprobar marca el servicio y respeta la reunión");
  console.log("✓ aprobar marca el servicio y no toca la reunión");

  assert.equal(await revisarEvidenciaEnBase(primera!.id, "rechazada", "otra vez", revisor.id), null);
  console.log("✓ una evidencia ya revisada no se vuelve a revisar");

  // Rechazo en un mes sin registro: no crea la marca del servicio.
  const otra = await consultarUna<{ id: string }>(
    `INSERT INTO evidencia_servicio (estudiante_id, mes, archivo_ruta, archivo_tipo)
     VALUES ($1, '2026-10', 'servicio/prueba2.jpg', 'image/jpeg') RETURNING id`,
    [est.id],
  );
  await revisarEvidenciaEnBase(otra!.id, "rechazada", "La foto no se ve", revisor.id);
  reg = await consultarUna(`SELECT hizo_servicio, asistio_reunion FROM registro_servicio WHERE estudiante_id = $1 AND mes = '2026-10'`, [est.id]);
  assert.equal(reg, null, "rechazar no marca el servicio");
  const motivo = await consultarUna<{ estado: string; motivo: string }>(`SELECT estado, motivo FROM evidencia_servicio WHERE id = $1`, [otra!.id]);
  assert.deepEqual(motivo, { estado: "rechazada", motivo: "La foto no se ve" });
  console.log("✓ rechazar guarda el motivo y no marca el servicio");

  await assert.rejects(
    consultarUna(`UPDATE evidencia_servicio SET estado = 'rechazada', motivo = NULL WHERE id = $1`, [primera!.id]),
    "un rechazo sin motivo debe fallar en la base",
  );
  console.log("✓ la base no acepta un rechazo sin motivo");
} catch (error) {
  fallo = error;
} finally {
  await consultarUna(`DELETE FROM estudiante WHERE id = $1`, [est.id]);
  await pool.end();
}

if (fallo) {
  console.error(fallo);
  process.exit(1);
}

console.log("\n✓ Servicio mensual con evidencia: todas las pruebas pasan");

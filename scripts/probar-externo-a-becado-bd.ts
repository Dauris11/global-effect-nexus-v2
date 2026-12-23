// Un externo de 360 que pasa a becado conserva ficha, cuenta e historial. Todo se deshace.
// Uso: npx tsx scripts/probar-externo-a-becado-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { enTransaccion } = await import("../src/lib/db");
  const { pasarABecadoEnBase } = await import("../src/server/personal/pasar-a-becado");
  const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
  const texto = async (sql: string, v?: unknown[]) => (await una(sql, v)) as unknown as Record<string, string>;
  const u = await texto("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz externo', id FROM rol WHERE nombre = 'estudiante' RETURNING id, email::text AS email");
  const e = await texto("INSERT INTO estudiante (nombre, email, tipo, estado, usuario_id) VALUES ('Zz externo', $2, 'externo', 'activo', $1) RETURNING id", [u.id, u.email]);
  const c = await texto("SELECT p.id AS pensum, c.id AS carrera, un.id AS universidad FROM pensum p JOIN carrera c ON c.id = p.carrera_id JOIN universidad un ON un.id = c.universidad_id WHERE un.activa LIMIT 1");
  const pasar = (campos: Record<string, string>) => {
    const datos = new FormData();

    for (const [k, v] of Object.entries(campos)) datos.set(k, v);

    return enTransaccion((cliente) => pasarABecadoEnBase(cliente, { usuarioId: u.id, autorId: u.id, fecha: "2026-12-01", grupo: 3, datos }));
  };
  const completo = { universidad_id: c.universidad, carrera_id: c.carrera, pensum_id: c.pensum, matricula: "ZZ-1" };
  const comida = (s: Awaited<ReturnType<typeof usuarioSesionDe>>) => s!.permisos.length;
  const antes = comida(await usuarioSesionDe(u.id));

  assert.equal((await pasar({ ...completo, matricula: "" })).motivo, "faltan_datos");
  const doble = await texto("INSERT INTO estudiante (nombre, email, tipo, estado) VALUES ('Zz doble', $1, 'becado', 'inactivo') RETURNING id", [u.email]);
  assert.equal((await pasar(completo)).motivo, "expediente_repetido");
  await una("DELETE FROM estudiante WHERE id = $1", [doble.id]);

  const r = await pasar(completo);
  assert.ok(r.motivo === "ok" && r.estudianteId === e.id, "misma ficha");
  const f = await texto("SELECT tipo::text AS tipo, estado::text AS estado, usuario_id, matricula, grupo::text AS grupo FROM estudiante WHERE id = $1", [e.id]);
  assert.deepEqual(f, { tipo: "becado", estado: "activo", usuario_id: u.id, matricula: "ZZ-1", grupo: "3" });
  assert.equal(Number((await texto("SELECT count(*) AS n FROM estudiante_etapa WHERE estudiante_id = $1", [e.id])).n), 1);
  assert.ok(comida(await usuarioSesionDe(u.id)) > antes, "gana los permisos de la beca");
  assert.equal((await pasar(completo)).motivo, "no_externo", "no se repite");
  console.log("✓ el externo pasa a becado con la misma ficha y cuenta, gana los permisos de la beca y no se duplica");
});

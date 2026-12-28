// Recordatorios automáticos (src/server/push/recordatorios.ts) contra la base: cada uno sale cuando toca, una sola vez, y
// deja de salir cuando la persona ya cumplió. Todo corre en UNA transacción que se deshace: ni quedan datos de prueba ni
// otra persona llega a verlos, y no se manda nada a ningún teléfono.
// Uso: npx tsx scripts/probar-recordatorios-bd.ts
import assert from "node:assert/strict";

import { config } from "dotenv";

config({ path: ".env.local" });

const { pool } = await import("../src/lib/db");
const { guardarRecordatorios, recordatoriosDeAhora } = await import("../src/server/push/recordatorios");

const cliente = await pool.connect();
// `pool` es un proxy sobre este: es aquí donde se presta la conexión.
const real = globalThis.__poolGlobalEffect!;
const DIEZ = 10 * 60;
const DIAS = ["Domingos", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábados"];
const una = async (sql: string, v: unknown[] = []) => (await cliente.query(sql, v)).rows[0];
let fallo: unknown = null;

try {
  await cliente.query("BEGIN");
  // `consultar` usa el pool: con la conexión de la transacción ve estos datos.
  real.query = cliente.query.bind(cliente) as unknown as typeof real.query;

  const { hoy, dia } = await una("SELECT (now() AT TIME ZONE 'America/Santo_Domingo')::date::text AS hoy, extract(dow FROM now() AT TIME ZONE 'America/Santo_Domingo')::int AS dia");
  const persona = async (rol: string) => (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zzprueba', id FROM rol WHERE nombre = $1 RETURNING id", [rol])).id as string;
  const [yo, profe] = [await persona("estudiante"), await persona("docente")];
  const est = (await una("INSERT INTO estudiante (nombre, usuario_id, tipo, estado) VALUES ('Zzprueba', $1, 'becado', 'activo') RETURNING id", [yo])).id;
  const periodo = (await una("INSERT INTO periodo (nombre, fecha_inicio, fecha_fin, estado) VALUES ('Zzprueba', $1::date - 10, $1::date + 60, 'planificado') RETURNING id", [hoy])).id;
  const materia = async (nombre: string, horario: string) => {
    const { id } = await una("INSERT INTO materia (nombre, periodo_id, horario, aula, estado, profesor_usuario_id) VALUES ($1, $2, $3, 'Aula 4', 'activa', $4) RETURNING id", [nombre, periodo, horario, profe]);

    await cliente.query("INSERT INTO inscripcion (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'activa')", [est, id, periodo]);

    return id as string;
  };
  const pronto = await materia("Zz pronto", `${DIAS[dia]} 10:20 - 12:00`);
  await materia("Zz luego", `${DIAS[dia]} 11:00 - 12:00`);
  await materia("Zz ya empezó", `${DIAS[dia]} 09:50 - 12:00`);
  await materia("Zz otro día", `${DIAS[(dia + 1) % 7]} 10:20 - 12:00`);

  // El docente solo da clases de 360: la materia de la carrera no le avisa aunque quedara a su nombre.
  const c360 = (await una("INSERT INTO materia_360 (nombre, docente_id, horario, aula) VALUES ('Zz 360', $1, $2, 'Aula 4') RETURNING id", [profe, `${DIAS[dia]} 10:20 - 12:00`])).id;
  await cliente.query("INSERT INTO inscripcion_360 (materia_id, estudiante_id, periodo_id, estado) VALUES ($1, $2, $3, 'cursando')", [c360, est, periodo]);

  const mios = async (minuto = DIEZ) => (await recordatoriosDeAhora(minuto)).filter((r) => r.usuario_id === yo || r.usuario_id === profe);
  const de = (lista: Awaited<ReturnType<typeof mios>>, prefijo: string) => lista.filter((r) => r.clave.startsWith(`${prefijo}:`));

  let lista = await mios();
  const clases = de(lista, "clase");
  assert.deepEqual(clases.map((c) => c.usuario_id).sort(), [yo, yo, profe].sort());
  assert.ok(clases.every((c) => /^Clase a las 10:20: Zz (pronto|360)$/.test(c.titulo) && c.mensaje === "Aula 4"));
  assert.ok(clases.find((c) => c.usuario_id === yo)!.enlace.startsWith("/portal/estudiante/clases/"));
  console.log("✓ la clase avisa media hora antes al estudiante, y al docente solo la de 360; ni la de más tarde, ni la empezada, ni la de otro día");

  const tarea = (await una("INSERT INTO asignacion (materia_id, titulo, tipo, fecha_vencimiento) VALUES ($1, 'Zz ensayo', 'tarea', now() + interval '20 hours') RETURNING id", [pronto])).id;
  assert.equal(de(await mios(), "entrega").length, 1);
  assert.equal(de(await mios(3 * 60), "entrega").length, 0, "de madrugada no");
  await cliente.query("UPDATE asignacion SET fecha_vencimiento = now() + interval '2 hours' WHERE id = $1", [tarea]);
  assert.match(de(await mios(), "entrega")[0].clave, /:3h:/);
  await cliente.query("INSERT INTO entrega_estudiante (asignacion_id, estudiante_id, estado) VALUES ($1, $2, 'entregado')", [tarea, est]);
  assert.equal(de(await mios(), "entrega").length, 0, "entregada: ya no se recuerda");
  console.log("✓ la tarea sin entregar avisa a 24 h y a 3 h, no de madrugada, y calla al entregarla");

  await cliente.query(
    `INSERT INTO servicio_mensual_fecha (mes, reunion_fecha, reunion_hora, reunion_lugar, servicio_limite) VALUES (left($1, 7), $1::date + 1, '15:00', 'Zz salón', $1::date + 2)
     ON CONFLICT (mes) DO UPDATE SET reunion_fecha = excluded.reunion_fecha, reunion_hora = excluded.reunion_hora, reunion_lugar = excluded.reunion_lugar, servicio_limite = excluded.servicio_limite`,
    [hoy],
  );
  lista = await mios();
  assert.equal(de(lista, "reunion-mes")[0]?.titulo, "La reunión mensual es mañana");
  assert.match(de(lista, "servicio-mes")[0]?.mensaje, /en 2 días/);
  await cliente.query("INSERT INTO registro_servicio (estudiante_id, mes, hizo_servicio, asistio_reunion) VALUES ($1, left($2, 7), true, false)", [est, hoy]);
  assert.equal(de(await mios(), "servicio-mes").length, 0, "servicio hecho: calla");
  await cliente.query("UPDATE estudiante SET tipo = 'externo' WHERE id = $1", [est]).then(async () => {
    assert.equal(de(await mios(), "reunion-mes").length, 0, "solo becados");
    await cliente.query("UPDATE estudiante SET tipo = 'becado' WHERE id = $1", [est]);
  });
  console.log("✓ reunión mensual (víspera) y servicio (2 días antes) solo a becados que aún no cumplen");

  const limite = Math.min(Number(hoy.slice(8)), 28);
  await cliente.query("INSERT INTO parametro_institucional (clave, valor) VALUES ('correos.dia_limite', $1) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor", [String(limite)]);
  const pat = (await una("SELECT id FROM patrocinador LIMIT 1")).id;
  assert.equal(de(await mios(), "carta-mes").length, 0, "sin beca activa no se le pide carta");
  await cliente.query("INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto, fecha_inicio, estado) VALUES ($1, $2, 1, $3, 'activo')", [est, pat, hoy]);
  if (Number(hoy.slice(8)) <= 28) assert.match(de(await mios(), "carta-mes")[0]?.mensaje, /es hoy/);
  console.log("✓ el correo al patrocinador se recuerda solo con beca activa");

  lista = await mios();
  const nuevos = await guardarRecordatorios(lista);
  assert.equal(nuevos, lista.length);
  assert.equal(await guardarRecordatorios(lista), 0, "la segunda vez no se repite ninguno");
  const { n } = await una("SELECT count(*)::int AS n FROM notificacion WHERE usuario_id = ANY($1) AND push_enviado_en IS NULL", [[yo, profe]]);
  assert.equal(n, nuevos);
  console.log(`✓ los ${nuevos} quedan en la campana, pendientes de salir al teléfono, y no se repiten`);
} catch (error) {
  fallo = error;
} finally {
  await cliente.query("ROLLBACK");
  delete (real as Partial<typeof real>).query;
  cliente.release();
  await pool.end();
}

if (fallo) {
  console.error(fallo);
  process.exit(1);
}
console.log("\n✓ Recordatorios: todas las pruebas pasan (nada quedó guardado)");

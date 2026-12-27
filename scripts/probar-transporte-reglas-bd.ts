// Transporte: a quién enseña la lista del chofer y qué viajes se pueden mover o cerrar. Todo en una transacción que se
// deshace y sin red. Uso: npx tsx scripts/probar-transporte-reglas-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

globalThis.fetch = (async () => {
  throw new Error("esta prueba no sale a la red");
}) as typeof fetch;

const { enTransaccion } = await import("../src/lib/db");
const { obtenerPasajerosHorario } = await import("../src/server/transporte/consultas");
const { marcarAbordajeEnBase } = await import("../src/server/transporte/abordaje");
const { listaDelViaje } = await import("../src/server/transporte/espera");
const { cerrarViajeViejo, guardarIncidencia, guardarPosicion, marcarParada, viajesViejosAbiertos } = await import("../src/server/transporte/viaje");
const { viajeParaElPublico } = await import("../src/lib/viaje-publico");

await enPrueba(async (una) => {
  const { id: horario, hoy, dow } = await una(
    `SELECT id, to_char((now() AT TIME ZONE 'America/Santo_Domingo')::date, 'YYYY-MM-DD') AS hoy,
            extract(isodow FROM (now() AT TIME ZONE 'America/Santo_Domingo'))::int AS dow
       FROM transporte_horario WHERE activo ORDER BY orden LIMIT 1`,
  );
  const paradas = await una("SELECT array_agg(id ORDER BY orden) AS ids, array_agg(nombre ORDER BY orden) AS nombres FROM (SELECT p.* FROM transporte_parada p JOIN transporte_horario h ON h.ruta_id = p.ruta_id WHERE h.id = $1 ORDER BY p.orden LIMIT 3) x", [horario]);
  const [a, b, c] = paradas.ids as unknown as string[];
  const nombres = paradas.nombres as unknown as string[];
  // Un lunes: los domingos no hay inscripción semanal.
  const lunes = String((await una("SELECT to_char(date_trunc('week', $1::date)::date + 7, 'YYYY-MM-DD') AS f", [hoy])).f);
  const semanal = (e: string, dia: unknown) => una("INSERT INTO transporte_inscripcion_recurrente (estudiante_id, horario_id, dia_semana, parada_abordaje_id, parada_destino_id) VALUES ($1, $2, $3, $4, $5)", [e, horario, dia, a, b]);
  const puntual = (e: string, via: string, fecha: string) => una("INSERT INTO transporte_inscripcion_diaria (fecha, horario_id, estudiante_id, nombre_beneficiario, parada_abordaje_id, parada_destino_id, via) VALUES ($1, $2, $3, 'Otro Nombre', $4, $5, $6)", [fecha, horario, e, b, c, via]);

  const publica = await becadoDePrueba(una, "Zz Publica");
  const propia = await becadoDePrueba(una, "Zz Propia");
  const fuera = await becadoDePrueba(una, "Zz Fuera");
  for (const p of [publica, propia, fuera]) await semanal(p.estudiante, 1);
  await puntual(publica.estudiante, "publica", lunes);
  await puntual(propia.estudiante, "estudiante", lunes);
  await una("UPDATE estudiante SET estado = 'suspendido' WHERE id = $1", [fuera.estudiante]);

  const lista = await obtenerPasajerosHorario(String(horario), lunes);
  const de = (id: string) => lista.find((p) => p.clave === id);

  assert.equal(de(publica.estudiante)?.nombre, "Zz Publica");
  assert.equal(de(publica.estudiante)?.parada_abordaje_nombre, nombres[0]);
  assert.deepEqual([de(publica.estudiante)?.otra_abordaje, de(publica.estudiante)?.otra_destino], [nombres[1], nombres[2]]);
  console.log("✓ la inscripción pública no cambia el nombre ni la parada: se enseñan las dos");
  assert.equal(de(propia.estudiante)?.nombre, "Zz Propia");
  assert.equal(de(propia.estudiante)?.parada_abordaje_nombre, nombres[1]);
  assert.equal(de(propia.estudiante)?.otra_abordaje, null);
  console.log("✓ la que hizo la propia persona sí manda sobre la semanal");
  assert.equal(de(fuera.estudiante), undefined);
  console.log("✓ quien salió de la Fundación ya no aparece por su inscripción semanal");

  if (Number(dow) <= 6) {
    for (const p of [publica, fuera]) await una("UPDATE transporte_inscripcion_recurrente SET dia_semana = $2 WHERE estudiante_id = $1", [p.estudiante, dow]);
    await puntual(publica.estudiante, "publica", String(hoy));
    const espera = await listaDelViaje(String(horario));
    assert.equal(espera.find((p) => p.clave === publica.estudiante)?.parada, nombres[0]);
    assert.equal(espera.some((p) => p.clave === fuera.estudiante), false);
    console.log("✓ la espera de la noche cuenta a las mismas personas");
    await marcarAbordajeEnBase(String(horario), publica.estudiante, true, publica.usuario);
    assert.equal((await obtenerPasajerosHorario(String(horario))).find((p) => p.clave === publica.estudiante)?.presente, true);
    console.log("✓ a quien tiene las dos inscripciones se le puede marcar que subió");
  }

  const chofer = String((await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Chofer', id FROM rol WHERE nombre = 'chofer' RETURNING id")).id);
  const otro = publica.usuario;
  const viaje = async (fecha: string, estado: string) =>
    String((await una("INSERT INTO transporte_viaje (horario_id, chofer_id, fecha, estado, iniciado_en, actualizado_en) VALUES ($1, $2, $3, $4, now() - interval '2 days', now() - interval '2 days') RETURNING id", [horario, chofer, fecha, estado])).id);
  const ayer = String((await una("SELECT to_char($1::date - 1, 'YYYY-MM-DD') AS f", [hoy])).f);
  await una("DELETE FROM transporte_viaje WHERE horario_id = $1 AND fecha IN ($2, $3)", [horario, hoy, ayer]);
  const viejo = await viaje(ayer, "en_curso");
  const deHoy = await viaje(String(hoy), "en_curso");
  const avisos = async () => Number((await una("SELECT count(*)::int AS n FROM notificacion")).n);
  const punto = { lat: 19.2, lng: -70.5 };
  const incidencia = (viajeId: string) => enTransaccion((cl) => guardarIncidencia(cl, chofer, { viajeId, tipo: "averia_mecanica", descripcion: "Zz" }));

  assert.equal(await guardarPosicion(chofer, { viajeId: viejo, ...punto }), null);
  assert.equal(await marcarParada(chofer, viejo, a), false);
  const antes = await avisos();
  assert.equal(await incidencia(viejo), false);
  assert.equal(await avisos(), antes);
  assert.ok(await guardarPosicion(chofer, { viajeId: deHoy, ...punto }));
  assert.equal(await marcarParada(chofer, deHoy, a), true);
  assert.equal(await incidencia(deHoy), true);
  console.log("✓ posición, parada y avería solo valen en un viaje de hoy abierto");

  assert.deepEqual((await viajesViejosAbiertos(chofer)).map((v) => v.id), [viejo]);
  assert.equal(await cerrarViajeViejo(viejo, otro, false), false);
  assert.equal(await cerrarViajeViejo(deHoy, chofer, true), false);
  const previos = await avisos();
  assert.equal(await cerrarViajeViejo(viejo, chofer, false), true);
  assert.equal(await avisos(), previos);
  assert.equal(await guardarPosicion(chofer, { viajeId: viejo, ...punto }), null);
  await una("UPDATE transporte_viaje SET estado = 'averiado' WHERE id = $1", [viejo]);
  assert.equal(await cerrarViajeViejo(viejo, otro, true), true);
  assert.deepEqual(await viajesViejosAbiertos(chofer), []);
  console.log("✓ el viejo lo cierra su chofer o quien gestiona, sin avisar a nadie; el de hoy no");

  const limpio = viajeParaElPublico({ id: "v", chofer_id: "secreto", incidencias: [{ id: "i", chofer_id: "secreto" }] } as never);
  assert.equal(JSON.stringify(limpio).includes("secreto"), false);
  console.log("✓ el viaje público sale sin ids del chofer");
});

// La carta del mes en las cuatro pantallas que la muestran: a tiempo, tardía (cumple igual), en revisión y sin carta.
// Todo se deshace. Uso: npx tsx --env-file=.env.local scripts/probar-carta-del-mes-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { entrar } from "./dobles-de-acciones";

await enPrueba(async (una) => {
  const { planillaDelMes } = await import("../src/server/bienestar/consultas");
  const { cartasPorPatrocinador } = await import("../src/server/correos/consultas");
  const { becadosDelPatrocinador } = await import("../src/server/patrocinadores/detalle");
  const { seguimientoDelEstudiante } = await import("../src/server/expedientes/seguimiento");
  const { cartaCumplida } = await import("../src/lib/correos-patrocinador");
  const { claveDia } = await import("../src/lib/fechas");
  const mes = claveDia().slice(0, 7);
  const p = (await una("INSERT INTO patrocinador (nombre, tipo, estado, email) VALUES ('Zz Cartas', 'otro', 'activo', 'zz@prueba.invalid') RETURNING id")).id as unknown as string;
  entrar("00000000-0000-4000-8000-000000000000", "admin");
  const casos = { cumplio: ["reenviado", true], tardia: ["reenviado", false], en_revision: ["retenido", false], no_envio: null } as const;

  for (const [espera, carta] of Object.entries(casos)) {
    const { estudiante } = await becadoDePrueba(una, `Zz ${espera}`);
    await una("INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto, fecha_inicio, estado) VALUES ($1, $2, 43210, '2020-01-01', 'activo')", [estudiante, p]);
    if (carta) await una("INSERT INTO correo_patrocinador (message_id, remitente, estudiante_id, patrocinador_id, mes, a_tiempo, recibido_en, texto_original, estado) VALUES (gen_random_uuid()::text, 'zz@prueba.invalid', $1, $2, $3, $4, now(), 'Zz', $5)", [estudiante, p, mes, carta[1], carta[0]]);

    assert.equal((await planillaDelMes(mes, estudiante as unknown as string))[0].correo, espera, `planilla: ${espera}`);
    assert.equal((await becadosDelPatrocinador(p, mes)).find((b) => b.nombre === `Zz ${espera}`)?.carta, espera, `patrocinador: ${espera}`);
    assert.ok(JSON.stringify(await seguimientoDelEstudiante(estudiante as unknown as string)).includes(`"${espera}"`), `expediente: ${espera}`);
    assert.equal(cartaCumplida(espera), espera === "cumplio" || espera === "tardia");
  }

  const mios = (await cartasPorPatrocinador(mes)).filter((f) => f.patrocinador_id === p);
  assert.deepEqual(Object.fromEntries(mios.map((f) => [f.estudiante.slice(3), f.correo])), { cumplio: "cumplio", tardia: "tardia", en_revision: "en_revision", no_envio: "no_envio" });

  // La misma ficha: administración sin cifras, los dueños con ellas.
  assert.ok((await becadosDelPatrocinador(p, mes)).every((b) => b.monto === null));
  entrar("00000000-0000-4000-8000-000000000000", "owner");
  assert.ok((await becadosDelPatrocinador(p, mes)).every((b) => b.monto === 43210));

  console.log("✓ carta del mes: las cuatro pantallas dicen lo mismo y la tardía cumple; nada guardado");
});

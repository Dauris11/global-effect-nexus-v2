// Cartas, patrocinadores, comedor y transporte: qué deja listo Elly y qué no. En una transacción que se deshace.
// Uso: npx tsx scripts/probar-elly-comunidad-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  // Aquí se aprueban correos: sin clave, la cola no puede mandar ninguno.
  delete process.env.RESEND_API_KEY;
  const { laborableTras } = await import("../src/server/ia/preparar");
  const { prepararCartas, prepararRenovaciones } = await import("../src/server/ia/preparar-comunidad");
  const { proponerPlatoLibre } = await import("../src/server/ia/plato-libre");
  const { turnoDeElly } = await import("../src/server/ia/turno-diario");
  const { tareasDeElly } = await import("../src/server/ia/trabajo-solo");
  const { propuestasDeElly } = await import("../src/server/ia/propuestas");
  const { buscarHerramienta, puedeUsarHerramienta } = await import("../src/server/ia/herramientas");
  const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
  const { resumenDelComedor } = await import("../src/server/comida/consultas");
  const { diaEnRD } = await import("../src/lib/fechas");

  const id = async (sql: string, v: unknown[] = []) => (await una(`${sql} RETURNING id`, v)).id as string;
  const n = async (sql: string, v: unknown[] = []) => (await una(`SELECT count(*)::int AS n ${sql}`, v)).n as number;
  const real = diaEnRD();
  const hoy = [0, 6].includes(new Date(`${real}T12:00:00Z`).getUTCDay()) ? laborableTras(real, 1) : real;
  const HOY = "(now() AT TIME ZONE 'America/Santo_Domingo')::date";
  const cuenta = (rol: string) => id("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', $2, id FROM rol WHERE nombre = $1", [rol, `Zz ${rol}`]);
  const [admin, chofer, otroChofer] = [await cuenta("admin"), await cuenta("chofer"), await cuenta("chofer")];
  const yo = async (u: string) => (await usuarioSesionDe(u))!;
  const de = async (u: string) => propuestasDeElly(await yo(u), "es");
  const usar = async (h: string, u: string, a: Record<string, unknown>) => buscarHerramienta(h)!.ejecutar(await yo(u), a, { agente: "prueba" });
  const correosAntes = await n("FROM correo_cola");

  const patrocinador = await id("INSERT INTO patrocinador (nombre, tipo, email, estado, idioma) SELECT 'Zz Patrocinadora', tipo, 'zz-p@prueba.invalid', 'activo', 'en' FROM patrocinador LIMIT 1");
  const becado = (nombre: string) => id("INSERT INTO estudiante (nombre, tipo, estado, email) VALUES ($1, 'becado', 'activo', 'zz-' || gen_random_uuid() || '@prueba.invalid')", [nombre]);
  const [ana, beto, carla] = [await becado("Zzana Quezada Pérez"), await becado("Zzbeto Quezada"), await becado("Zzcarla Ruiz")];
  const beca = (e: string) => id(`INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto, fecha_inicio, fecha_fin, estado) VALUES ($1, $2, 100, ${HOY} - 300, ${HOY} + 20, 'activo')`, [e, patrocinador]);
  const becas = [await beca(ana), await beca(beto)];

  // Cartas.
  const carta = (e: string | null, estado: string, x: { t?: string; v?: string; m?: string[]; aut?: string; de?: string } = {}) =>
    id(
      `INSERT INTO correo_patrocinador (message_id, remitente, asunto, mes, a_tiempo, recibido_en, texto_original, autenticacion, estado, motivos, estudiante_id, patrocinador_id, traduccion, veredicto)
       VALUES (gen_random_uuid()::text, $1, 'Zz', to_char(${HOY}, 'YYYY-MM'), true, now(), 'Hola, gracias', $2, $3, $4, $5, $6, $7, $8)`,
      [x.de ?? "zz@prueba.invalid", x.aut ?? "desconocida", estado, x.m ?? [], e, e ? patrocinador : null, x.t ?? null, x.v ?? null],
    );
  const limpia = await carta(ana, "retenido", { t: "Thank you for your help", v: "limpio", m: ["remitente_no_verificado"] });
  const pide = await carta(beto, "retenido", { t: "Please send money", v: "revisar", m: ["dinero"] });
  const falsa = await carta(carla, "retenido", { t: "Hello", v: "limpio", m: ["remitente_no_verificado"], aut: "fail" });
  const deAna = await carta(null, "sin_identificar", { de: '"Zzana Quezada" <otra@prueba.invalid>' });
  const dudosa = await carta(null, "sin_identificar", { de: '"Quezada" <x@prueba.invalid>' });
  const items = [limpia, pide, falsa, deAna, dudosa].map((c) => ({ id: `carta_mensual_pendiente:${c}`, tipo: "carta_mensual_pendiente" })) as never[];
  const listas = await prepararCartas(items);
  assert.deepEqual(new Set(listas.map((p) => `${p.herramienta}:${p.argumentos.carta_id}`)), new Set([`enviar_carta:${limpia}`, `vincular_carta:${deAna}`]), "ni la que pide dinero, ni la del remitente falso, ni la de nombre dudoso");
  assert.equal(listas.find((p) => p.herramienta === "vincular_carta")!.argumentos.estudiante_id, ana);

  // Renovación: un correo para las dos becas, en el idioma del patrocinador y sin cifras.
  const [renovar, ...mas] = await prepararRenovaciones(becas.flatMap((b) => [{ id: `renovacion_beca:${b}`, tipo: "renovacion_beca" }, { id: `compromiso_por_vencer:${b}`, tipo: "compromiso_por_vencer" }]) as never[], hoy);
  assert.equal(mas.length, 0);
  assert.match(renovar.argumentos.mensaje, /Zzana Quezada Pérez and Zzbeto Quezada[\s\S]*continue supporting these students/);
  assert.doesNotMatch(renovar.argumentos.mensaje, /100|\$/);

  // Viaje de ayer sin cerrar y avería reciente.
  const horario = (await una("SELECT id FROM transporte_horario LIMIT 1")).id as string;
  const viaje = (dias: number) => id(`INSERT INTO transporte_viaje (horario_id, chofer_id, fecha, estado, iniciado_en, actualizado_en) VALUES ($1, $2, ${HOY} - $3::int, 'en_curso', now() - interval '1 day', now() - interval '20 hours')`, [horario, chofer, dias]);
  const [ayer, deHoy] = [await viaje(1), await viaje(0)];
  await una("INSERT INTO transporte_incidencia (viaje_id, chofer_id, tipo, descripcion) VALUES ($1, $2, 'averia_mecanica', 'Zz se recalentó')", [ayer, chofer]);

  await turnoDeElly({ hoy, soloA: [admin, chofer, otroChofer] });
  const delChofer = await de(chofer);
  assert.deepEqual(delChofer.filter((p) => p.tipo === "transporte").length, 1, "solo el de ayer");
  assert.ok(!(await de(otroChofer)).some((p) => p.tipo === "transporte"));
  const suyas = await de(admin);
  const envio = suyas.find((p) => p.titulo.startsWith("Enviar la carta de Zzana"))!;
  assert.ok(envio.aparte);
  assert.match(envio.detalle, /zz-p@prueba\.invalid.*no se pudo comprobar.*«Thank you for your help»/);

  assert.equal((await usar("cerrar_viaje", otroChofer, { viaje_id: ayer })).ok, false, "el viaje es de otro");
  assert.equal((await usar("cerrar_viaje", chofer, { viaje_id: deHoy })).ok, false, "el de hoy lo cierra él en su pantalla");
  assert.ok((await usar("cerrar_viaje", chofer, { viaje_id: ayer })).ok);
  assert.ok((await una("SELECT finalizado_en < now() - interval '19 hours' AS bien FROM transporte_viaje WHERE id = $1", [ayer])).bien, "cierra a la hora de su última señal");
  assert.ok(await buscarHerramienta("cerrar_viaje")!.deshacer!(await yo(chofer), { entidad_tipo: "transporte_viaje", entidad_id: ayer, deshacer: null }));

  // La tarea de la avería: una vez, y no se cierra sola.
  const averia = (estado: string) => n("FROM tarea WHERE descripcion LIKE '%Zz se recalentó%' AND estado = $1", [estado]);
  const quien = (await una("SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo AND r.nombre = 'admin' ORDER BY u.created_at LIMIT 1")).id as string;
  await tareasDeElly(hoy, [quien]);
  assert.equal(await averia("por_hacer"), 1);
  await una("UPDATE transporte_incidencia SET creado_en = now() - interval '9 days' WHERE viaje_id = $1", [ayer]);
  await tareasDeElly(hoy, [quien]);
  assert.equal(await averia("por_hacer"), 1, "sigue abierta aunque pase la semana");
  await una("UPDATE transporte_incidencia SET creado_en = now() WHERE viaje_id = $1", [ayer]);
  await una("UPDATE tarea SET estado = 'completada', updated_at = now() - interval '8 days' WHERE descripcion LIKE '%Zz se recalentó%'");
  await tareasDeElly(hoy, [quien]);
  assert.equal(await averia("por_hacer"), 0, "hecha es hecha");

  // Aprobar: solo sale el texto que se leyó, y una sola vez.
  const huella = listas.find((p) => p.herramienta === "enviar_carta")!.argumentos.huella;
  await una("UPDATE correo_patrocinador SET traduccion = 'Otra cosa' WHERE id = $1", [limpia]);
  assert.ok(!(await de(admin)).some((p) => p.titulo.startsWith("Enviar la carta de Zzana")), "cambió: hay que leerla otra vez");
  assert.equal((await usar("enviar_carta", admin, { carta_id: limpia, huella })).ok, false);
  await una("UPDATE correo_patrocinador SET traduccion = 'Thank you for your help' WHERE id = $1", [limpia]);
  assert.equal(await n("FROM correo_cola"), correosAntes, "preparar no manda nada");
  assert.ok((await usar("enviar_carta", admin, { carta_id: limpia, huella })).ok);
  assert.ok((await usar("escribir_patrocinador", admin, renovar.argumentos)).ok);
  assert.equal((await usar("escribir_patrocinador", admin, renovar.argumentos)).ok, false, "dos veces no");
  assert.equal(await n("FROM correo_cola WHERE destinatario = 'zz-p@prueba.invalid'"), 2);

  // Plato libre: por orden de llegada, tantos como cupos, sin repetir.
  const comensal = (nombre: string, hora: string, estado: string) => id(`INSERT INTO inscripcion_comida (nombre, fecha, hora_inscripcion, estado) VALUES ($1, ${HOY}, $2, $3)`, [nombre, hora, estado]);
  const base = await resumenDelComedor(null);
  if (base.cupos === 0 && base.en_espera === 0) {
    await comensal("Zz Segundo", "09:20:00", "espera");
    await comensal("Zz Primero", "09:05:00", "espera");
    assert.equal(await proponerPlatoLibre({ soloA: [admin] }), 0, "sin cupo no hay nada que dar");
    await comensal("Zz Se Quitó", "07:00:00", "retirado");
    assert.equal(await proponerPlatoLibre({ soloA: [admin] }), 1);
    assert.equal(await proponerPlatoLibre({ soloA: [admin] }), 0, "no repite");
    const fila = (await una("SELECT x.argumentos->>'inscripcion_id' AS quien FROM ai_accion x WHERE usuario_id = $1 AND herramienta = 'dar_plato_libre'", [admin])).quien;
    assert.equal(fila, (await una("SELECT id FROM inscripcion_comida WHERE nombre = 'Zz Primero'")).id, "le toca al que llegó antes");
    const plato = (await de(admin)).find((p) => p.tipo === "comida");
    assert.equal(Boolean(plato), base.fase !== "cerrado", "pasado el almuerzo ya no se ofrece");
  } else console.log("· comedor con movimiento hoy: no se prueba el plato libre");

  // Quién puede.
  for (const h of ["enviar_carta", "escribir_patrocinador", "dar_plato_libre", "cartas_pendientes", "transporte_hoy"]) assert.ok(!puedeUsarHerramienta(await yo(chofer), buscarHerramienta(h)!), `un chofer no puede ${h}`);
  for (const h of ["cartas_pendientes", "comedor_hoy", "transporte_hoy"]) assert.ok((await usar(h, admin, {})).ok, h);

  console.log("✓ Elly prepara cartas, renovaciones, viajes y platos libres; nada sale sin aprobar y nada queda guardado");
});

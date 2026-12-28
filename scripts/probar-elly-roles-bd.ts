// Lo que Elly le enseña a cada quien, a quién nombra al proponer, y lo que se anota de lo gastado. En una transacción que se deshace.
// Uso: npx tsx scripts/probar-elly-roles-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { HERRAMIENTAS, buscarHerramienta, textoDePropuesta } = await import("../src/server/ia/herramientas");
  const { asegurarConversacionUsuario, guardarMensajeEnConversacion, historialParaModelo } = await import("../src/server/ia/conversaciones");
  const { registrarUso, registrarUsoSuelto, configDelAgente, verificarAcceso } = await import("../src/server/ia/agente");
  const { registrarUsoVoz, hayVozPara } = await import("../src/server/ia/voz");
  const { registrarAccion } = await import("../src/server/ia/cadena");
  const { propuestasDeConversacion } = await import("../src/server/ia/propuestas");
  const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");

  const cuenta = async (rol: string) => {
    const id = (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1::text, id FROM rol WHERE nombre = $1 RETURNING id", [rol])).id as string;

    return (await usuarioSesionDe(id))!;
  };
  const [admin, developer, contable, owner, docente] = [await cuenta("admin"), await cuenta("developer"), await cuenta("contabilidad"), await cuenta("owner"), await cuenta("docente")];
  const pedir = async (u: typeof admin, h: string, a: Record<string, unknown> = {}) => (await buscarHerramienta(h)!.ejecutar(u, a, { agente: "prueba" })).texto;
  const propone = (u: typeof admin, h: string, a: Record<string, unknown>) => textoDePropuesta(buscarHerramienta(h)!, u, a, "es");

  // E1 · la misma vista que la bandeja, y los montos de gasto solo a quien lleva la contabilidad.
  const solicitud = async (tipo: string, direccion = false) =>
    (await una("INSERT INTO solicitud (tipo, titulo, estado, monto, moneda, solicitante_id, requiere_direccion) VALUES ($1, 'Zz ' || $1::text, 'en_revision', 98765, 'DOP', $2, $3) RETURNING id", [tipo, docente.id, direccion])).id as string;
  const [gasto, gastoDireccion] = [await solicitud("gasto"), await solicitud("compra", true)];
  for (const u of [admin, developer]) assert.doesNotMatch(await pedir(u, "listar_solicitudes", { estado: "en_revision" }), new RegExp(gasto), `${u.rol} no recibe el gasto`);
  assert.match(await pedir(contable, "listar_solicitudes", { estado: "en_revision" }), new RegExp(`${gasto}[^}]*98765`), "contabilidad sí, con su monto");
  const deDireccion = await pedir(developer, "listar_solicitudes", { estado: "en_revision" });
  assert.match(deDireccion, new RegExp(gastoDireccion), "a dirección le llega la que tiene que aprobar");
  assert.doesNotMatch(deDireccion, /98765/, "pero sin monto al developer");

  // C3 · aportes de patrocinadores.
  await una("INSERT INTO patrocinador (nombre, tipo, estado, monto_mensual) VALUES ('Zz Aporte', (enum_range(NULL::tipo_patrocinador))[1], 'activo', 43210)");
  assert.doesNotMatch(await pedir(admin, "consultar_patrocinadores", { texto: "Zz Aporte" }), /43210|monto/, "administración ya no los ve (27 dic 2026)");
  assert.match(await pedir({ ...admin, rol: "owner", rolReal: "owner" }, "consultar_patrocinadores", { texto: "Zz Aporte" }), /43210/, "los dueños sí");
  assert.doesNotMatch(await pedir(developer, "consultar_patrocinadores", { texto: "Zz Aporte" }), /43210|monto/);
  assert.doesNotMatch(await pedir({ ...developer, rol: "admin" }, "consultar_patrocinadores", { texto: "Zz Aporte" }), /43210|monto/, "tampoco mirando como otro rol");

  // E4 · la tarjeta nombra a quien es de verdad ese id, aunque el modelo diga otro nombre.
  const nadie = "00000000-0000-4000-8000-000000000000";
  const { estudiante } = await becadoDePrueba(una, "Zz Ana Real");
  assert.match((await propone(admin, "registrar_calificaciones_estudiante", { estudiante_id: estudiante, estudiante_nombre: "Otra Persona", periodo: "2026-1", calificaciones: [] }))!, /Zz Ana Real/);
  for (const h of HERRAMIENTAS.filter((x) => x.sujeto && x.nombre !== "pedir_notas_becados")) {
    const a = Object.fromEntries(Object.keys(h.esquema.properties ?? {}).map((c) => [c, c.endsWith("_id") || c === "a" ? nadie : "aprobar"]));
    assert.equal(await h.sujeto!(owner, a), null, `${h.nombre}: un id que no existe no se propone`);
  }
  const ajena = (await una("INSERT INTO tarea (titulo, estado, prioridad, visibilidad) VALUES ('Zz ajena', 'por_hacer', 'media', 'asignados') RETURNING id")).id as string;
  assert.equal(await propone(docente, "completar_tarea", { tarea_id: ajena, estado: "completada" }), null, "la tarea de otra persona no");
  await una("INSERT INTO tarea_asignado (tarea_id, usuario_id) VALUES ($1, $2)", [ajena, docente.id]);
  assert.match((await propone(docente, "completar_tarea", { tarea_id: ajena, estado: "completada" }))!, /Zz ajena/, "la suya sí");
  assert.equal(await propone(admin, "gestionar_solicitud", { solicitud_id: gasto, accion: "aprobar" }), null, "ni un paso que no le toca");

  // E2 · quien dejó la contabilidad conserva su chat, pero no se le reenvía al modelo.
  const chat = (await asegurarConversacionUsuario(contable.id, "interno", null, "Zz"))!.id;
  await guardarMensajeEnConversacion(chat, "user", "Zz saldo");
  await registrarUso(contable, "agente_contabilidad", chat, { modelo: "prueba", entrada: 1, salida: 1, cache: 0, latenciaMs: 1 });
  assert.equal((await historialParaModelo(contable, "interno", chat)).length, 1);
  assert.equal((await historialParaModelo({ ...admin, id: contable.id }, "interno", chat)).length, 0);

  // E7 · la voz cuenta por persona y día; leer documentos se anota sin gastar las preguntas por hora.
  await una("INSERT INTO parametro_institucional (clave, valor) VALUES ('voz.presupuesto_mensual_usd', '1000') ON CONFLICT (clave) DO UPDATE SET valor = '1000'");
  assert.ok(await hayVozPara(docente.id));
  await registrarUsoVoz(docente, { proveedor: "elevenlabs", caracteres: 0, segundos: 3600 * 1100, latenciaMs: 1, ok: true });
  assert.equal(Number((await una("SELECT costo_usd FROM ai_uso_voz WHERE usuario_id = $1", [docente.id])).costo_usd), 220, "transcribir cuesta por tiempo");
  assert.equal(await hayVozPara(docente.id), false, "llegó a su tope del día");
  assert.ok(await hayVozPara(admin.id), "y a los demás les sigue quedando");
  await registrarUsoSuelto(docente.id, { modelo: "prueba", entrada: 1, salida: 1, cache: 0, latenciaMs: 1 });
  await una("INSERT INTO ai_uso (usuario_id, rol, agente_clave, modelo) SELECT u.usuario_id, u.rol, u.agente_clave, u.modelo FROM ai_uso u, generate_series(1, 30) WHERE u.usuario_id = $1", [docente.id]);
  assert.equal((await una("SELECT count(*)::int AS n FROM ai_uso WHERE usuario_id = $1 AND rol = 'docente'", [docente.id])).n, 31);
  assert.equal(await verificarAcceso(docente, await configDelAgente("docente")), "ok");

  // E9 · la tarjeta sin decidir vuelve al abrir el chat.
  const mio = (await asegurarConversacionUsuario(admin.id, "interno", null, "Zz"))!.id;
  await registrarAccion({ usuarioId: admin.id, agente: "agente_admin", conversacionId: mio, herramienta: "completar_tarea", argumentos: { tarea_id: ajena, estado: "completada" }, estado: "propuesta" } as Parameters<typeof registrarAccion>[0]);
  assert.match((await propuestasDeConversacion(admin, mio))[0].resumen, /Zz ajena/);
  assert.deepEqual(await propuestasDeConversacion(docente, mio), [], "solo a su dueño");

  console.log("✓ Elly por roles: solicitudes, montos, nombres, historial, tarjetas y gasto; nada guardado");
});

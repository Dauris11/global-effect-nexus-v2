// Elly ve los mismos pendientes que Inicio y tiene con qué resolverlos. En una transacción que se deshace.
// Uso: npx tsx scripts/probar-elly-pendientes-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { buscarHerramienta, herramientasVisibles } = await import("../src/server/ia/herramientas");
  const nuevas = ["mis_pendientes", "buscar_personal", "reasignar_tarea", "marcar_requisitos_mes", "mover_activo"];
  const ve = (rol: "admin" | "estudiante", modo: "consultas" | "acciones") => herramientasVisibles({ rol, permisosRol: rol === "admin" ? ["ia.acciones", "operaciones.escribir", "inventario.escribir"] : [] }, modo).map((h) => h.nombre);

  assert.ok(nuevas.every((n) => ve("admin", "acciones").includes(n)));
  assert.deepEqual(ve("admin", "consultas").filter((n) => nuevas.includes(n)), ["mis_pendientes", "buscar_personal"], "en Consultas no escribe");
  assert.ok(!nuevas.some((n) => ve("estudiante", "acciones").includes(n)), "nada para el estudiante");

  const admin = (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zzádmin Prueba', id FROM rol WHERE nombre = 'admin' RETURNING id")).id as string;
  const tarea = (await una("INSERT INTO tarea (titulo, estado, prioridad, fecha_limite) VALUES ('Zz llamar al liceo', 'por_hacer', 'urgente', (now() AT TIME ZONE 'America/Santo_Domingo')::date - 2) RETURNING id")).id as string;
  await una("INSERT INTO tarea_asignado (tarea_id, usuario_id) VALUES ($1, $2)", [tarea, admin]);

  const usuario = { id: admin, nombre: "Zzádmin Prueba", rol: "admin" as const };
  const pedir = async (n: string, a: Record<string, unknown> = {}) => buscarHerramienta(n)!.ejecutar(usuario, a, { agente: "prueba" });
  const { pendientes } = JSON.parse((await pedir("mis_pendientes")).texto) as { pendientes: { detalle: string; que: string; urgencia: string; entidad: { id?: string } }[] };
  const mia = pendientes.find((p) => p.entidad.id === tarea);

  assert.ok(mia, "la tarea vencida sale, con su id para poder actuar");
  assert.equal(mia.urgencia, "vencido");
  assert.match((await pedir("buscar_personal", { texto: "zzadmin" })).texto, new RegExp(admin), "sin importar las tildes");
  assert.equal((await pedir("marcar_requisitos_mes", { mes: "2026-12" })).ok, false, "sin decir qué, no escribe");
  assert.equal((await pedir("mover_activo", { operacion: "baja", activo_id: tarea })).ok, false, "la baja no se hace por Elly");
  console.log("✓ Elly ve los pendientes de Inicio y solo escribe con permiso; nada guardado");
});

// Prueba contra la base, en una transacción que se deshace: la migración 0236 deja lo contable solo en contabilidad
// y owner, y los visores de actividad no enseñan montos contables.
// Uso: npx tsx scripts/probar-acceso-contable-bd.ts
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import { readFileSync } from "node:fs";

const { enPrueba } = await import("./base-en-transaccion");
const { consultar } = await import("../src/lib/db");
const { esPermisoContable } = await import("../src/lib/rbac");
const { eventosParaExportar } = await import("../src/server/actividad/registro");
const { parsearFiltrosActividad } = await import("../src/lib/registro-actividad");
const { eventosDeAuditoria } = await import("../src/server/auditoria/consultas");
const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
const { saludContable } = await import("../src/server/contabilidad/salud");

let fallos = 0;
const prueba = (nombre: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "✓" : "✗"} ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallos++;
};

await enPrueba(async () => {
  await consultar(readFileSync("db/migrations/0236_contabilidad_solo_contable_y_owner.sql", "utf8"));

  const reparto = await consultar<{ rol: string; codigo: string }>(
    `SELECT r.nombre AS rol, p.codigo FROM rol_permiso rp JOIN rol r ON r.id = rp.rol_id JOIN permiso p ON p.id = rp.permiso_id
     UNION ALL
     SELECT r.nombre, p.codigo FROM usuario_permiso up JOIN usuario u ON u.id = up.usuario_id JOIN rol r ON r.id = u.rol_id JOIN permiso p ON p.id = up.permiso_id`,
  );
  const fuera = reparto.filter((f) => esPermisoContable(f.codigo) && f.rol !== "contabilidad" && f.rol !== "owner");
  prueba("en la base nadie más tiene permisos contables", fuera.length === 0, fuera.map((f) => `${f.rol}:${f.codigo}`).join(", "));
  prueba("el contable y el owner los conservan", ["contabilidad", "owner"].every((r) => reparto.some((f) => f.rol === r && f.codigo === "contabilidad.aprobar")));
  prueba("el developer tiene la vista general", reparto.some((f) => f.rol === "developer" && f.codigo === "tecnico.contabilidad"));

  const [owner] = await consultar<{ id: string }>(`SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = 'owner' AND u.activo LIMIT 1`);
  const vista = await usuarioSesionDe(owner.id, { observador: "developer" });
  prueba("un developer mirando a un owner no recibe permisos contables", vista !== null && !vista.permisos.some(esPermisoContable) && !vista.permisosRol.some(esPermisoContable));
  prueba("el owner mirado por otro owner sí", (await usuarioSesionDe(owner.id, { observador: "owner" }))!.permisos.includes("contabilidad.leer"));

  await consultar(`INSERT INTO audit_log (usuario_id, accion, entidad, datos) VALUES ($1, 'zz.prueba', 'fondo_pasaje', '{"monto": 987654321}')`, [owner.id]);
  const general = await eventosParaExportar("general", parsearFiltrosActividad({ periodo: "todo" }), 10_000);
  prueba("el registro general no trae la bitácora contable", !general.some((e) => e.accion.startsWith("contabilidad.")));
  prueba("ni los montos de lo contable", general.some((e) => e.accion === "zz.prueba") && !JSON.stringify(general).includes("987654321"));
  const auditoria = await eventosDeAuditoria({ accion: "zz.prueba" });
  prueba("la auditoría técnica tampoco", auditoria.length === 1 && auditoria[0].reservado && auditoria[0].datos === null);

  const salud = await saludContable();
  prueba("las comprobaciones responden sí o no", salud.length === 5 && salud.every((s) => typeof s.bien === "boolean"), salud.map((s) => `${s.clave}=${s.bien}`).join(" "));
});

console.log(fallos === 0 ? "\n✓ Acceso contable: todo pasa" : `\n✗ ${fallos} prueba(s) fallan`);
process.exit(fallos === 0 ? 0 : 1);

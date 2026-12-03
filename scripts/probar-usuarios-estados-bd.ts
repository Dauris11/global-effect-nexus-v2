// Prueba de Configuración › Usuarios contra la base (0180): estudiante externo de 360 fuera de las listas de
// la beca y sin `beca.beneficios` en su sesión; suspensión con motivo que el login reconoce; «sin uso» derivado.
// Crea cuentas y fichas TEMPORALES y las borra al final.
// Uso: npx tsx scripts/probar-usuarios-estados-bd.ts
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const { consultarUna, pool } = await import("../src/lib/db");
const { usuarioTienePermiso } = await import("../src/lib/rbac");
const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
const { listaExpedientes } = await import("../src/server/expedientes/consultas");
const { planillaDelMes } = await import("../src/server/bienestar/consultas");
const { motivoDeFila } = await import("../src/server/auth/sin-acceso");
const { estadoDeCuenta } = await import("../src/server/personal/consultas");

const sufijo = randomUUID().slice(0, 8);
const ids: string[] = [];
let fallo: unknown = null;

try {
  const crearCuenta = async (nombre: string, rol: string) => {
    const fila = await consultarUna<{ id: string }>(
      `INSERT INTO usuario (email, nombre, rol_id, activo)
       VALUES ($1, $2, (SELECT id FROM rol WHERE nombre = $3), TRUE) RETURNING id`,
      [`zzprueba-${nombre}-${sufijo}@ejemplo.test`, `Zzprueba ${nombre} ${sufijo}`, rol],
    );
    ids.push(fila!.id);
    return fila!.id;
  };

  const externo = await crearCuenta("externo", "estudiante");
  const becado = await crearCuenta("becado", "estudiante");
  const admin = await crearCuenta("admin", "admin");

  await consultarUna(
    `INSERT INTO estudiante (nombre, tipo, estado, usuario_id) VALUES ($1, 'externo', 'activo', $2) RETURNING id`,
    [`Zzprueba externo ${sufijo}`, externo],
  );
  await consultarUna(
    `INSERT INTO estudiante (nombre, tipo, estado, usuario_id) VALUES ($1, 'becado', 'activo', $2) RETURNING id`,
    [`Zzprueba becado ${sufijo}`, becado],
  );

  // 1. Permisos: el externo no tiene beneficios de beca aunque su rol los traiga; el becado sí.
  const sesionExterno = await usuarioSesionDe(externo);
  const sesionBecado = await usuarioSesionDe(becado);
  assert.ok(sesionExterno && sesionBecado);
  assert.equal(usuarioTienePermiso(sesionExterno, "beca.beneficios"), false, "el externo no tiene beneficios");
  assert.equal(usuarioTienePermiso(sesionExterno, "academico.leer"), true, "el externo sí ve lo académico");
  assert.equal(usuarioTienePermiso(sesionBecado, "beca.beneficios"), true, "el becado tiene beneficios");
  console.log("✓ beca.beneficios: becado sí, externo no (derivado del tipo)");

  // 2. Listas de la beca: el externo no aparece en expedientes ni en el servicio mensual.
  const lista = await listaExpedientes({ busqueda: `Zzprueba`, porPagina: 200 });
  const nombres = lista.map((e) => e.nombre);
  assert.ok(nombres.includes(`Zzprueba becado ${sufijo}`), "el becado aparece en expedientes");
  assert.ok(!nombres.includes(`Zzprueba externo ${sufijo}`), "el externo NO aparece en expedientes");
  const planilla = await planillaDelMes("2026-12");
  assert.ok(!planilla.some((f) => f.nombre === `Zzprueba externo ${sufijo}`), "el externo NO está en el servicio mensual");
  assert.ok(planilla.some((f) => f.nombre === `Zzprueba becado ${sufijo}`), "el becado sí está en el servicio mensual");
  console.log("✓ el externo queda fuera de expedientes y del servicio mensual");

  // 3. Suspensión: activo = false con motivo, quién y cuándo; el login la reconoce; reactivar la limpia.
  await consultarUna(
    `UPDATE usuario SET activo = FALSE, suspendido_motivo = 'Prueba', suspendido_por = $2, suspendido_en = now()
      WHERE id = $1 RETURNING id`,
    [externo, admin],
  );
  const filaLogin = (id: string) =>
    consultarUna<{ activo: boolean; suspendida: boolean }>(
      `SELECT activo, (suspendido_en IS NOT NULL) AS suspendida FROM usuario WHERE id = $1`,
      [id],
    );
  assert.equal(motivoDeFila(await filaLogin(externo)), "suspended");
  assert.equal(await usuarioSesionDe(externo, { soloActivo: true }), null, "suspendida no abre sesión");
  await consultarUna(
    `UPDATE usuario SET activo = TRUE, suspendido_motivo = NULL, suspendido_por = NULL, suspendido_en = NULL
      WHERE id = $1 RETURNING id`,
    [externo],
  );
  assert.equal(motivoDeFila(await filaLogin(externo)), "notRegistered", "activa: ya no es suspensión");
  assert.equal(motivoDeFila({ activo: false, suspendida: false }), "inactive", "desactivada de antes");
  console.log("✓ suspendida → login «suspended»; reactivada → limpia");

  // 4. «Sin uso» derivado de la última actividad.
  const ahora = Date.parse("2026-12-03T12:00:00Z");
  assert.equal(estadoDeCuenta({ activo: false, ultima_actividad: null }, 30, ahora), "suspendido");
  assert.equal(estadoDeCuenta({ activo: true, ultima_actividad: null }, 30, ahora), "sin_estrenar");
  assert.equal(estadoDeCuenta({ activo: true, ultima_actividad: "2026-10-01T00:00:00Z" }, 30, ahora), "sin_uso");
  assert.equal(estadoDeCuenta({ activo: true, ultima_actividad: "2026-11-30T00:00:00Z" }, 30, ahora), "activo");
  console.log("✓ estados derivados: sin estrenar, sin uso y activo");
} catch (error) {
  fallo = error;
} finally {
  await consultarUna(`DELETE FROM estudiante WHERE usuario_id = ANY($1::uuid[]) RETURNING id`, [ids]).catch(() => null);
  await consultarUna(`DELETE FROM usuario WHERE id = ANY($1::uuid[]) RETURNING id`, [ids]).catch(() => null);
  await pool.end();
}

if (fallo) {
  console.error("✗", fallo);
  process.exit(1);
}

console.log("Todo bien.");

"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { redondear } from "@/lib/contabilidad/cajas";
import { esUuid } from "@/lib/contabilidad/formato";
import { enTransaccionComo } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import type { CategoriaPresupuesto } from "@/server/contabilidad/presupuesto/consultas";
import { contextoDe } from "@/server/contabilidad/sesion";

export type ErrorPresupuesto =
  | "no_permitido"
  | "datos_invalidos"
  | "nombre_duplicado"
  | "sin_cuentas"
  | "cuentas_invalidas"
  | "tipo_en_uso"
  | "no_encontrado"
  | "presupuesto_ya_existe"
  | "ya_bloqueado"
  | "error";

export type ResultadoPresupuesto =
  | { ok: true; id: string }
  | { ok: false; error: ErrorPresupuesto };

class RechazoPresupuesto extends Error {
  constructor(public readonly codigo: ErrorPresupuesto) {
    super(codigo);
  }
}

function refrescar(): void {
  revalidatePath("/[locale]/contabilidad/configuracion", "page");
  revalidatePath("/[locale]/contabilidad/presupuesto", "layout");
}

function mapearError(error: unknown): ErrorPresupuesto {
  if (error instanceof RechazoPresupuesto) return error.codigo;
  const msg = error instanceof Error ? error.message : "";
  if (msg.includes("uq_presupuesto_tipo_cat_nombre")) return "nombre_duplicado";
  if (msg.includes("uq_presupuesto_general_tipo")) return "presupuesto_ya_existe";
  if (msg.includes("quedó bloqueado")) return "ya_bloqueado";
  return "error";
}

function limpiarCuentasIds(ids: readonly string[]): string[] {
  const unicos = new Set<string>();
  for (const id of ids) {
    const limpio = String(id ?? "").trim();
    if (esUuid(limpio)) unicos.add(limpio);
  }
  return Array.from(unicos);
}

// ---------------------------------------------------------------------------
// 1. Configuración Contable > Presupuesto (tipos de presupuesto y cuentas)
// ---------------------------------------------------------------------------

export async function crearTipoPresupuestoAction(datos: {
  categoria: CategoriaPresupuesto;
  nombre: string;
  cuentaIds: string[];
}): Promise<ResultadoPresupuesto> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.configurar")) {
    return { ok: false, error: "no_permitido" };
  }

  const nombre = String(datos.nombre ?? "").trim().slice(0, 120);
  const categoria = datos.categoria;
  if (
    (categoria !== "gasto" && categoria !== "ingreso") ||
    nombre.length < 2
  ) {
    return { ok: false, error: "datos_invalidos" };
  }

  const cuentas = limpiarCuentasIds(Array.isArray(datos.cuentaIds) ? datos.cuentaIds : []);
  if (cuentas.length === 0) {
    return { ok: false, error: "sin_cuentas" };
  }

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      // Validar que todas las cuentas existan, estén activas, admitan movimiento y correspondan al tipo
      const { rows: validas } = await cliente.query<{ id: string }>(
        `SELECT id
           FROM contabilidad.cuenta_contable
          WHERE id = ANY($1::uuid[])
            AND activa = true
            AND admite_movimiento = true
            AND tipo = $2`,
        [cuentas, categoria],
      );
      if (validas.length !== cuentas.length) {
        throw new RechazoPresupuesto("cuentas_invalidas");
      }

      const { rows: [creado] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.presupuesto_tipo (categoria, nombre, creado_por)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [categoria, nombre, usuario.id],
      );

      for (const cuentaId of cuentas) {
        await cliente.query(
          `INSERT INTO contabilidad.presupuesto_tipo_cuenta (tipo_id, cuenta_id)
           VALUES ($1, $2)`,
          [creado.id, cuentaId],
        );
      }

      return creado.id;
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "presupuesto.tipo_creado",
      entidad: "presupuesto_tipo",
      entidadId: id,
      datos: { categoria, nombre, cuentas: cuentas.length },
    });

    refrescar();
    return { ok: true, id };
  } catch (error) {
    console.error("[presupuesto] error creando tipo de presupuesto", error);
    return { ok: false, error: mapearError(error) };
  }
}

export async function actualizarTipoPresupuestoAction(datos: {
  id: string;
  nombre: string;
  cuentaIds: string[];
}): Promise<ResultadoPresupuesto> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.configurar")) {
    return { ok: false, error: "no_permitido" };
  }

  const nombre = String(datos.nombre ?? "").trim().slice(0, 120);
  if (!esUuid(datos.id) || nombre.length < 2) {
    return { ok: false, error: "datos_invalidos" };
  }

  const cuentas = limpiarCuentasIds(Array.isArray(datos.cuentaIds) ? datos.cuentaIds : []);
  if (cuentas.length === 0) {
    return { ok: false, error: "sin_cuentas" };
  }

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows: [actual] } = await cliente.query<{ categoria: CategoriaPresupuesto }>(
        `SELECT categoria FROM contabilidad.presupuesto_tipo WHERE id = $1 FOR UPDATE`,
        [datos.id],
      );
      if (!actual) throw new RechazoPresupuesto("no_encontrado");

      const { rows: validas } = await cliente.query<{ id: string }>(
        `SELECT id
           FROM contabilidad.cuenta_contable
          WHERE id = ANY($1::uuid[])
            AND activa = true
            AND admite_movimiento = true
            AND tipo = $2`,
        [cuentas, actual.categoria],
      );
      if (validas.length !== cuentas.length) {
        throw new RechazoPresupuesto("cuentas_invalidas");
      }

      await cliente.query(
        `UPDATE contabilidad.presupuesto_tipo
            SET nombre = $2, actualizado_en = now()
          WHERE id = $1`,
        [datos.id, nombre],
      );

      await cliente.query(
        `DELETE FROM contabilidad.presupuesto_tipo_cuenta WHERE tipo_id = $1`,
        [datos.id],
      );
      for (const cuentaId of cuentas) {
        await cliente.query(
          `INSERT INTO contabilidad.presupuesto_tipo_cuenta (tipo_id, cuenta_id)
           VALUES ($1, $2)`,
          [datos.id, cuentaId],
        );
      }
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "presupuesto.tipo_actualizado",
      entidad: "presupuesto_tipo",
      entidadId: datos.id,
      datos: { nombre, cuentas: cuentas.length },
    });

    refrescar();
    return { ok: true, id: datos.id };
  } catch (error) {
    console.error("[presupuesto] error actualizando tipo de presupuesto", error);
    return { ok: false, error: mapearError(error) };
  }
}

export async function alternarActivoTipoPresupuestoAction(datos: {
  id: string;
  activo: boolean;
}): Promise<ResultadoPresupuesto> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.configurar")) {
    return { ok: false, error: "no_permitido" };
  }
  if (!esUuid(datos.id)) return { ok: false, error: "datos_invalidos" };

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rowCount } = await cliente.query(
        `UPDATE contabilidad.presupuesto_tipo
            SET activo = $2, actualizado_en = now()
          WHERE id = $1`,
        [datos.id, Boolean(datos.activo)],
      );
      if ((rowCount ?? 0) === 0) throw new RechazoPresupuesto("no_encontrado");
    });

    refrescar();
    return { ok: true, id: datos.id };
  } catch (error) {
    console.error("[presupuesto] error cambiando estado de tipo", error);
    return { ok: false, error: mapearError(error) };
  }
}

// ---------------------------------------------------------------------------
// 2. Presupuesto General y Presupuestos específicos (inmutables tras crearse)
// ---------------------------------------------------------------------------

export async function crearPresupuestoGeneralAction(datos: {
  titulo: string;
  anio: number;
}): Promise<ResultadoPresupuesto> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) {
    return { ok: false, error: "no_permitido" };
  }

  const titulo = String(datos.titulo ?? "").trim().slice(0, 160);
  const anio = Math.trunc(Number(datos.anio));
  if (titulo.length < 2 || !Number.isFinite(anio) || anio < 2000 || anio > 2100) {
    return { ok: false, error: "datos_invalidos" };
  }

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows: [creado] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.presupuesto_general (titulo, anio, creado_por)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [titulo, anio, usuario.id],
      );
      return creado.id;
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "presupuesto.general_creado",
      entidad: "presupuesto_general",
      entidadId: id,
      datos: { titulo, anio },
    });

    refrescar();
    return { ok: true, id };
  } catch (error) {
    console.error("[presupuesto] error creando presupuesto general", error);
    return { ok: false, error: mapearError(error) };
  }
}

/**
 * Crea un presupuesto de 'gasto' o 'ingreso' dentro de un Presupuesto General.
 * Regla dura: máximo UNO de cada tipo por Presupuesto General; inmutable tras crearse.
 */
export async function crearPresupuestoEspecificoAction(datos: {
  presupuestoGeneralId: string;
  tipo: CategoriaPresupuesto;
}): Promise<ResultadoPresupuesto> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) {
    return { ok: false, error: "no_permitido" };
  }

  if (
    !esUuid(datos.presupuestoGeneralId) ||
    (datos.tipo !== "gasto" && datos.tipo !== "ingreso")
  ) {
    return { ok: false, error: "datos_invalidos" };
  }

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows: [gen] } = await cliente.query<{ id: string }>(
        `SELECT id FROM contabilidad.presupuesto_general WHERE id = $1 FOR UPDATE`,
        [datos.presupuestoGeneralId],
      );
      if (!gen) throw new RechazoPresupuesto("no_encontrado");

      const { rows: existente } = await cliente.query(
        `SELECT 1 FROM contabilidad.presupuesto
          WHERE presupuesto_general_id = $1 AND tipo = $2 LIMIT 1`,
        [datos.presupuestoGeneralId, datos.tipo],
      );
      if (existente.length > 0) {
        throw new RechazoPresupuesto("presupuesto_ya_existe");
      }

      const { rows: [creado] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.presupuesto (presupuesto_general_id, tipo, creado_por)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [datos.presupuestoGeneralId, datos.tipo, usuario.id],
      );
      return creado.id;
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "presupuesto.creado",
      entidad: "presupuesto",
      entidadId: id,
      datos: { presupuesto_general_id: datos.presupuestoGeneralId, tipo: datos.tipo },
    });

    refrescar();
    return { ok: true, id };
  } catch (error) {
    console.error("[presupuesto] error creando presupuesto específico", error);
    return { ok: false, error: mapearError(error) };
  }
}

// ---------------------------------------------------------------------------
// 3. Captura inicial mensual (12 meses) con bloqueo permanente tras primer guardado
// ---------------------------------------------------------------------------

export async function guardarPresupuestoMensualAction(datos: {
  presupuestoId: string;
  tipoId: string;
  meses: { mes: number; presupuestado: number }[];
}): Promise<ResultadoPresupuesto> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) {
    return { ok: false, error: "no_permitido" };
  }

  if (
    !esUuid(datos.presupuestoId) ||
    !esUuid(datos.tipoId) ||
    !Array.isArray(datos.meses) ||
    datos.meses.length !== 12
  ) {
    return { ok: false, error: "datos_invalidos" };
  }

  // Normalizar y validar los 12 meses (1..12) con montos >= 0
  const porMes = new Map<number, number>();
  for (const fila of datos.meses) {
    const m = Math.trunc(Number(fila.mes));
    const val = redondear(Number(fila.presupuestado));
    if (m < 1 || m > 12 || !Number.isFinite(val) || val < 0 || val >= 1e10) {
      return { ok: false, error: "datos_invalidos" };
    }
    porMes.set(m, val);
  }
  if (porMes.size !== 12) {
    return { ok: false, error: "datos_invalidos" };
  }

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      // Verificar existencia del presupuesto y del tipo
      const { rows: [pres] } = await cliente.query<{ id: string; tipo: CategoriaPresupuesto }>(
        `SELECT id, tipo FROM contabilidad.presupuesto WHERE id = $1 FOR UPDATE`,
        [datos.presupuestoId],
      );
      if (!pres) throw new RechazoPresupuesto("no_encontrado");

      const { rows: [tipoRow] } = await cliente.query<{ id: string; categoria: CategoriaPresupuesto }>(
        `SELECT id, categoria FROM contabilidad.presupuesto_tipo WHERE id = $1`,
        [datos.tipoId],
      );
      if (!tipoRow || tipoRow.categoria !== pres.tipo) {
        throw new RechazoPresupuesto("no_encontrado");
      }

      // Verificar bloqueo por primer guardado
      const { rows: [estado] } = await cliente.query<{ bloqueado: boolean }>(
        `SELECT bloqueado
           FROM contabilidad.presupuesto_area_estado
          WHERE presupuesto_id = $1 AND tipo_id = $2
          FOR UPDATE`,
        [datos.presupuestoId, datos.tipoId],
      );
      if (estado?.bloqueado) {
        throw new RechazoPresupuesto("ya_bloqueado");
      }

      // Guardar los 12 meses
      for (let mes = 1; mes <= 12; mes++) {
        const monto = porMes.get(mes) ?? 0;
        await cliente.query(
          `INSERT INTO contabilidad.presupuesto_mensual (presupuesto_id, tipo_id, mes, presupuestado)
           VALUES ($1, $2, $3, $4::numeric)
           ON CONFLICT (presupuesto_id, tipo_id, mes)
           DO UPDATE SET presupuestado = EXCLUDED.presupuestado`,
          [datos.presupuestoId, datos.tipoId, mes, monto.toFixed(2)],
        );
      }

      // Marcar bloqueado = true permanentemente tras este primer guardado
      await cliente.query(
        `INSERT INTO contabilidad.presupuesto_area_estado
           (presupuesto_id, tipo_id, bloqueado, guardado_por, guardado_en)
         VALUES ($1, $2, true, $3, now())
         ON CONFLICT (presupuesto_id, tipo_id)
         DO UPDATE SET bloqueado = true,
                       guardado_por = EXCLUDED.guardado_por,
                       guardado_en = now()`,
        [datos.presupuestoId, datos.tipoId, usuario.id],
      );
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "presupuesto.mensual_guardado",
      entidad: "presupuesto",
      entidadId: datos.presupuestoId,
      datos: { tipo_id: datos.tipoId },
    });

    refrescar();
    return { ok: true, id: datos.presupuestoId };
  } catch (error) {
    console.error("[presupuesto] error guardando presupuesto mensual", error);
    return { ok: false, error: mapearError(error) };
  }
}

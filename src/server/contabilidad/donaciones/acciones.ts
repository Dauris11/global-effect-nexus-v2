"use server";

import { revalidatePath } from "next/cache";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { consultarUna, enTransaccion, enTransaccionComo } from "@/lib/db";
import type { VistaAsiento } from "@/lib/contabilidad/vista-asiento";
import { fijarAccion } from "@/server/contabilidad/bitacora";
import { contextoDe } from "@/server/contabilidad/sesion";
import { construirLineasPorCodigo } from "@/server/contabilidad/codigos-transaccion/asiento";
import { vistaDeAsientoContabilizado, vistaDeLineasPorCodigo } from "@/server/contabilidad/asientos/vista";
import { armarAsientoDonacion } from "@/server/contabilidad/donaciones/asiento";
import { registrarDonacionEn, type DatosDonacion } from "@/server/contabilidad/donaciones/registro";
import { textoDeErrorCodigos } from "@/server/contabilidad/patrimonio/errores";

export type EstadoAccionDonacion = {
  ok: boolean;
  error?: string;
  id?: string;
};

export async function registrarDonacion(datos: Omit<DatosDonacion, "tasa"> & { tasa?: number }): Promise<EstadoAccionDonacion> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) return { ok: false, error: "No tienes permiso para hacer esto" };

  if (datos.monto <= 0) {
    return { ok: false, error: "El monto debe ser mayor a cero" };
  }

  if (datos.clase === "especie" && !datos.descripcionEspecie?.trim()) {
    return { ok: false, error: "Debe describir los bienes recibidos en especie" };
  }

  if (datos.clase === "efectivo" && !datos.cuentaBancariaId) {
    return { ok: false, error: "Debe seleccionar la cuenta bancaria de destino para donaciones en efectivo" };
  }

  const montoFinal = Number(datos.monto);
  const tasaFinal = datos.moneda === "USD" ? Number(datos.tasa ?? 60.0) : 1.0;

  try {
    const donacionId = await enTransaccionComo<string>(await contextoDe(usuario), async (cliente) => {
      return registrarDonacionEn(cliente, usuario.id, { ...datos, monto: montoFinal, tasa: tasaFinal });
    });

    revalidatePath("/contabilidad/donaciones");
    revalidatePath("/contabilidad/asientos");
    revalidatePath("/contabilidad/libros");
    return { ok: true, id: donacionId };
  } catch (err: unknown) {
    const traducido = await textoDeErrorCodigos(err);
    if (traducido) return { ok: false, error: traducido };
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg || "Error al procesar la donación" };
  }
}

export async function crearPromesaDonacion(datos: {
  terceroId: string;
  montoTotal: number;
  moneda: "DOP" | "USD";
  frecuencia: "unica" | "mensual" | "trimestral" | "semestral" | "anual";
  cuotasCantidad: number;
  fechaInicio: string;
  fondoId: string;
  proyectoId?: string;
  notas?: string;
}): Promise<EstadoAccionDonacion> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) return { ok: false, error: "No tienes permiso para hacer esto" };

  if (datos.montoTotal <= 0) {
    return { ok: false, error: "El monto total debe ser positivo" };
  }

  const numCuotas = Math.max(1, Math.min(60, Number(datos.cuotasCantidad || 1)));
  // Los céntimos que no se reparten van en la última: tres cuotas de 33.33 no suman 100.
  const montoPorCuota = Math.floor((datos.montoTotal * 100) / numCuotas + 1e-6) / 100;
  const ultimaCuota = Math.round((datos.montoTotal - montoPorCuota * (numCuotas - 1)) * 100) / 100;

  try {
    const promesaId = await enTransaccionComo<string>(await contextoDe(usuario), async (cliente) => {
      await fijarAccion(cliente, "crear_promesa_donacion");

      const { rows: secRows } = await cliente.query<{ num: string }>(
        `SELECT contabilidad.siguiente_numero('PRM')::text AS num`
      );
      const numero = Number(secRows[0].num);

      const { rows: promRows } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.promesa_donacion (
           numero, tercero_id, fecha_compromiso, monto_total, moneda,
           frecuencia, fondo_id, proyecto_id, notas, estado, creado_por
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'activa', $10)
         RETURNING id`,
        [
          numero,
          datos.terceroId,
          datos.fechaInicio,
          datos.montoTotal,
          datos.moneda,
          datos.frecuencia,
          datos.fondoId,
          datos.proyectoId || null,
          datos.notas?.trim() || null,
          usuario.id,
        ]
      );
      const pId = promRows[0].id;

      // Generar calendario de cuotas
      const mesesEntreCuotas = { unica: 0, mensual: 1, trimestral: 3, semestral: 6, anual: 12 }[datos.frecuencia];
      const [anio, mes, dia] = datos.fechaInicio.split("-").map(Number);
      for (let i = 1; i <= numCuotas; i++) {
        // Un compromiso del día 31 vence el último día de los meses más cortos, no el 1 o el 3 del siguiente.
        const meses = mes - 1 + (i - 1) * mesesEntreCuotas;
        const ultimoDia = new Date(Date.UTC(anio, meses + 1, 0)).getUTCDate();
        const fechaIso = new Date(Date.UTC(anio, meses, Math.min(dia, ultimoDia))).toISOString().slice(0, 10);

        await cliente.query(
          `INSERT INTO contabilidad.promesa_cuota (
             promesa_id, numero_cuota, fecha_vencimiento, monto, estado
           ) VALUES ($1, $2, $3, $4, 'pendiente')`,
          [pId, i, fechaIso, i === numCuotas ? ultimaCuota : montoPorCuota]
        );
      }

      return pId;
    });

    revalidatePath("/contabilidad/donaciones");
    return { ok: true, id: promesaId };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg || "Error al crear promesa de donación" };
  }
}

/**
 * Opción «Asiento» del diálogo de nueva donación: el asiento que saldría con
 * lo que hay en el formulario, sin escribir nada. Muestra qué código falta
 * (p. ej. el de especie) antes de que alguien pulse «Registrar».
 */
export async function asientoPreviaDonacion(datos: {
  clase: "efectivo" | "especie";
  moneda: "DOP" | "USD";
  tasa?: number;
  monto: number;
  fecha: string;
  cuentaBancariaId?: string;
  cuentaDestinoEspecieId?: string;
}): Promise<VistaAsiento> {
  await requerirPermiso("contabilidad.leer");
  const monto = Number.isFinite(datos.monto) && datos.monto > 0 ? datos.monto : 0;
  const tasa = datos.moneda === "USD" ? Number(datos.tasa ?? 60.0) : 1.0;
  const montoDop = datos.moneda === "USD" ? monto * tasa : monto;

  return enTransaccion(async (cliente) => {
    let cuentaBancoContableId: string | null = null;
    if (datos.clase === "efectivo" && datos.cuentaBancariaId) {
      const { rows } = await cliente.query<{ cuenta_contable_id: string | null }>(
        `SELECT cuenta_contable_id FROM contabilidad.cuenta_bancaria WHERE id = $1`,
        [datos.cuentaBancariaId],
      );
      cuentaBancoContableId = rows[0]?.cuenta_contable_id ?? null;
    }
    const { partidas, lineasExtra } = armarAsientoDonacion({
      clase: datos.clase,
      moneda: datos.moneda,
      montoDop,
      cuentaBancoContableId,
      cuentaDestinoEspecieId: datos.cuentaDestinoEspecieId,
    });
    return vistaDeLineasPorCodigo(cliente, partidas, { fecha: datos.fecha, lineasExtra });
  });
}

/** Opción «Asiento» de una donación ya registrada: el asiento tal como quedó en el libro. */
export async function asientoDeDonacion(donacionId: string): Promise<VistaAsiento> {
  await requerirPermiso("contabilidad.leer");
  const fila = await consultarUna<{ asiento_id: string | null }>(
    `SELECT asiento_id FROM contabilidad.donacion WHERE id = $1`,
    [donacionId],
  );
  if (!fila?.asiento_id) throw new Error("La donación no tiene asiento.");
  return vistaDeAsientoContabilizado(fila.asiento_id);
}

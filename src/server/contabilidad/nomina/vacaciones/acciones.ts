"use server";

import { revalidatePath } from "next/cache";

import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { esUuid } from "@/lib/contabilidad/formato";
import { parsearFechaDdMmYyyy } from "@/lib/contabilidad/nomina-empleados";
import { calcularVacaciones } from "@/lib/contabilidad/nomina-vacaciones";
import type { VistaAsiento } from "@/lib/contabilidad/vista-asiento";
import { enTransaccionComo } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { vistaDeAsientoContabilizado } from "@/server/contabilidad/asientos/vista";
import { fijarAccion } from "@/server/contabilidad/bitacora";
import {
  construirLineasPorCodigo,
  ErrorCodigosTransaccion,
  type Partida,
} from "@/server/contabilidad/codigos-transaccion/asiento";
import { contextoDe } from "@/server/contabilidad/sesion";

import { obtenerAsientoIdDeVacacion, obtenerTasasTssVigentes } from "./consultas";

export type ErrorFormularioVacaciones =
  | "no_permitido"
  | "empleado_requerido"
  | "empleado_inactivo"
  | "fechas_invalidas"
  | "dias_invalidos"
  | "periodo_invalido"
  | "periodo_ya_pagado"
  | "banco_requerido"
  | "tasa_usd_faltante"
  | "codigo_sin_cuenta"
  | "no_encontrado"
  | "ya_aplicado"
  | "ya_anulado"
  | "movimiento_conciliado"
  | "motivo_requerido"
  | "error";

export type ResultadoVacaciones =
  | { ok: true; id: string; folio?: string }
  | { ok: false; error: ErrorFormularioVacaciones; detalle?: string };

class RechazoVacaciones extends Error {
  constructor(
    readonly clave: ErrorFormularioVacaciones,
    readonly detalle?: string,
  ) {
    super(detalle ?? clave);
  }
}

export type RegistrarVacacionesInput = {
  empleadoId: string;
  /** DD/MM/YYYY o YYYY-MM-DD */
  fechaSalida: string;
  /** DD/MM/YYYY o YYYY-MM-DD */
  fechaEntrada: string;
  diasHabiles: number;
  periodoAnio: number;
  periodoMes: number;
  cuentaBancariaId: string;
};

function normalizarFechaIso(valor: string): string | null {
  const limpio = String(valor ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) return limpio;
  return parsearFechaDdMmYyyy(limpio);
}

/**
 * Registra un Formulario de Vacaciones en estado `pendiente_aplicar`,
 * genera el asiento contable de pago anticipado:
 *   - Débito:  Gasto Vacaciones (`NOM_VACACIONES_GASTO`) = Monto Bruto
 *   - Débito:  CxC Puente TSS Patronal (`NOM_PUENTE_TSS_PATRONAL`) = TSS Patronal proporcional
 *   - Crédito: CxP TSS (`NOM_TSS_X_PAGAR`) = TSS Empleado + TSS Patronal
 *   - Crédito: Banco (`cuenta_bancaria.cuenta_contable_id`) = Neto a Pagar Anticipado
 * y registra la salida correspondiente en el libro de banco (`contabilidad.movimiento_bancario`).
 */
export async function registrarFormularioVacacionesAction(
  input: RegistrarVacacionesInput,
): Promise<ResultadoVacaciones> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.nomina")) {
    return { ok: false, error: "no_permitido" };
  }

  const empleadoId = String(input?.empleadoId ?? "").trim();
  const cuentaBancariaId = String(input?.cuentaBancariaId ?? "").trim();
  const fechaSalidaIso = normalizarFechaIso(input?.fechaSalida ?? "");
  const fechaEntradaIso = normalizarFechaIso(input?.fechaEntrada ?? "");
  const diasHabiles = Math.trunc(Number(input?.diasHabiles));
  const periodoAnio = Math.trunc(Number(input?.periodoAnio));
  const periodoMes = Math.trunc(Number(input?.periodoMes));

  if (!esUuid(empleadoId)) return { ok: false, error: "empleado_requerido" };
  if (!esUuid(cuentaBancariaId)) return { ok: false, error: "banco_requerido" };
  if (!fechaSalidaIso || !fechaEntradaIso || fechaEntradaIso < fechaSalidaIso) {
    return { ok: false, error: "fechas_invalidas" };
  }
  if (!Number.isFinite(diasHabiles) || diasHabiles < 1 || diasHabiles > 60) {
    return { ok: false, error: "dias_invalidos" };
  }
  if (
    !Number.isFinite(periodoAnio) ||
    periodoAnio < 2020 ||
    periodoAnio > 2100 ||
    !Number.isFinite(periodoMes) ||
    periodoMes < 1 ||
    periodoMes > 12
  ) {
    return { ok: false, error: "periodo_invalido" };
  }

  try {
    const fechaRegistro = claveDia();
    const tasas = await obtenerTasasTssVigentes(fechaRegistro);
    const ctx = await contextoDe(usuario);

    const resultado = await enTransaccionComo(ctx, async (cliente) => {
      // 1) Validar empleado activo
      const { rows: [emp] } = await cliente.query<{
        id: string;
        codigo_empleado: string;
        nombre_completo: string;
        salario_base: string;
        cotiza_tss: boolean;
        estado: string;
      }>(
        `SELECT id,
                codigo_empleado,
                trim(concat_ws(' ', nombres, primer_apellido, segundo_apellido)) AS nombre_completo,
                salario_base::text AS salario_base,
                cotiza_tss,
                estado
           FROM contabilidad.empleado
          WHERE id = $1::uuid`,
        [empleadoId],
      );
      if (!emp) throw new RechazoVacaciones("empleado_requerido");
      if (emp.estado !== "activo") throw new RechazoVacaciones("empleado_inactivo");

      // 2) Evitar registrar anticipo sobre un período mensual ya pagado
      const { rowCount: nominaPagada } = await cliente.query(
        `SELECT 1
           FROM contabilidad.nomina
          WHERE anio = $1
            AND mes = $2
            AND periodo_tipo = 'mensual'
            AND estado = 'pagada'
          LIMIT 1`,
        [periodoAnio, periodoMes],
      );
      if (nominaPagada) throw new RechazoVacaciones("periodo_ya_pagado");

      // 3) Validar cuenta bancaria activa
      const { rows: [banco] } = await cliente.query<{
        id: string;
        nombre: string;
        moneda: "DOP" | "USD";
        cuenta_contable_id: string;
      }>(
        `SELECT cb.id, cb.nombre, cb.moneda, cb.cuenta_contable_id
           FROM contabilidad.cuenta_bancaria cb
           JOIN contabilidad.cuenta_contable cc ON cc.id = cb.cuenta_contable_id
          WHERE cb.id = $1::uuid
            AND cb.estado = 'activa'
            AND cc.activa = true`,
        [cuentaBancariaId],
      );
      if (!banco) throw new RechazoVacaciones("banco_requerido");

      // 4) Calcular montos exactos
      const calc = calcularVacaciones({
        salarioMensualBase: Number(emp.salario_base),
        diasHabiles,
        cotizaTss: emp.cotiza_tss,
        tasas,
      });

      const { rows: [seq] } = await cliente.query<{ numero: string }>(
        `SELECT contabilidad.siguiente_numero('FV')::text AS numero`,
      );
      const numero = Number(seq.numero);
      const folio = `FV-${String(numero).padStart(6, "0")}`;
      const periodoTexto = `${String(periodoMes).padStart(2, "0")}/${periodoAnio}`;

      await fijarAccion(
        cliente,
        "crear",
        `Registrar formulario de vacaciones ${folio} — ${emp.nombre_completo}`,
      );

      // 5) Insertar formulario de vacaciones
      const { rows: [vac] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.nomina_vacacion
           (numero, empleado_id, salario_mensual_base, salario_diario,
            fecha_salida, fecha_entrada, dias_habiles, periodo_anio, periodo_mes,
            cuenta_bancaria_id, monto_bruto, deduccion_afp, deduccion_sfs,
            total_tss_empleado, neto_pagar, aporte_afp_patronal, aporte_sfs_patronal,
            aporte_srl_patronal, total_tss_patronal, estado, creado_por)
         VALUES ($1, $2::uuid, $3, $4, $5::date, $6::date, $7, $8, $9, $10::uuid,
                 $11, $12, $13, $14, $15, $16, $17, $18, $19, 'pendiente_aplicar', $20::uuid)
         RETURNING id`,
        [
          numero,
          emp.id,
          calc.salarioMensualBase.toFixed(2),
          calc.salarioDiario.toFixed(2),
          fechaSalidaIso,
          fechaEntradaIso,
          calc.diasHabiles,
          periodoAnio,
          periodoMes,
          banco.id,
          calc.montoBruto.toFixed(2),
          calc.deduccionAfp.toFixed(2),
          calc.deduccionSfs.toFixed(2),
          calc.totalTssEmpleado.toFixed(2),
          calc.netoPagar.toFixed(2),
          calc.aporteAfpPatronal.toFixed(2),
          calc.aporteSfsPatronal.toFixed(2),
          calc.aporteSrlPatronal.toFixed(2),
          calc.totalTssPatronal.toFixed(2),
          usuario.id,
        ],
      );

      // 6) Asiento contable de pago anticipado:
      //    Débito:  Gasto Vacaciones (montoBruto) + CxC Puente TSS Patronal (totalTssPatronal)
      //    Crédito: CxP TSS (totalTssEmpleado + totalTssPatronal) + Banco (netoPagar)
      const tssPorPagarTotal =
        Math.round((calc.totalTssEmpleado + calc.totalTssPatronal) * 100) / 100;

      const partidas: Partida[] = [
        {
          codigo: "NOM_VACACIONES_GASTO",
          monto: calc.montoBruto,
          descripcion: `Vacaciones anticipadas ${emp.nombre_completo} (${calc.diasHabiles} días · ${folio})`,
        },
        {
          codigo: "NOM_PUENTE_TSS_PATRONAL",
          monto: calc.totalTssPatronal,
          descripcion: `CxC Puente TSS Patronal vacaciones ${emp.nombre_completo} (${folio})`,
        },
        {
          codigo: "NOM_TSS_X_PAGAR",
          monto: tssPorPagarTotal,
          descripcion: `TSS por pagar vacaciones ${emp.nombre_completo} (${folio})`,
        },
      ];

      const lineas = await construirLineasPorCodigo(cliente, partidas, [
        {
          cuenta_id: banco.cuenta_contable_id,
          debe: 0,
          haber: calc.netoPagar,
          descripcion: `Pago anticipado de vacaciones ${emp.nombre_completo} (${folio})`,
        },
      ]);

      const { rows: [asiento] } = await cliente.query<{ id: string }>(
        `SELECT contabilidad.crear_asiento($1::date, $2, 'automatico', 'contabilidad.nomina_vacacion', $3::uuid, $4::jsonb) AS id`,
        [
          fechaRegistro,
          `Vacaciones anticipadas ${folio} · ${emp.nombre_completo} (Período ${periodoTexto})`,
          vac.id,
          JSON.stringify(lineas),
        ],
      );

      // 7) Movimiento en el libro bancario por el neto desembolsado
      let movimientoId: string | null = null;
      if (calc.netoPagar > 0) {
        let tasa: number | null = null;
        let montoBanco = calc.netoPagar;
        if (banco.moneda === "USD") {
          const { rows: [tasaRow] } = await cliente.query<{ tasa: string | null }>(
            `SELECT contabilidad.tasa_referencia($1::date)::text AS tasa`,
            [fechaRegistro],
          );
          if (!tasaRow?.tasa) {
            throw new RechazoVacaciones("tasa_usd_faltante");
          }
          tasa = Number(tasaRow.tasa);
          montoBanco = Math.round((calc.netoPagar / tasa) * 100) / 100;
        }

        const { rows: [mov] } = await cliente.query<{ id: string }>(
          `INSERT INTO contabilidad.movimiento_bancario
             (numero, cuenta_id, periodo_id, fecha, tipo, monto, moneda, tasa, monto_dop,
              concepto, referencia, estado, origen_tabla, origen_id, creado_por)
           VALUES (
             contabilidad.siguiente_numero('MB'),
             $1::uuid, contabilidad.periodo_para($2::date), $2::date, 'transferencia_enviada',
             $3::numeric, $4, $5::numeric, $6::numeric, $7, $8, 'vigente',
             'contabilidad.nomina_vacacion', $9::uuid, $10::uuid
           )
           RETURNING id`,
          [
            banco.id,
            fechaRegistro,
            montoBanco.toFixed(2),
            banco.moneda,
            tasa,
            calc.netoPagar.toFixed(2),
            `Vacaciones anticipadas ${emp.nombre_completo} (${periodoTexto})`,
            folio,
            vac.id,
            usuario.id,
          ],
        );
        movimientoId = mov.id;
      }

      // 8) Vincular asiento y movimiento bancario al formulario
      await cliente.query(
        `UPDATE contabilidad.nomina_vacacion
            SET asiento_id = $2::uuid,
                movimiento_id = $3::uuid
          WHERE id = $1::uuid`,
        [vac.id, asiento.id, movimientoId],
      );

      return { id: vac.id, folio };
    });

    revalidatePath("/[locale]/contabilidad/nomina", "layout");
    revalidatePath("/[locale]/contabilidad/asientos", "layout");
    revalidatePath("/[locale]/contabilidad/bancos", "layout");
    revalidatePath("/[locale]/contabilidad/libros", "layout");

    return { ok: true, id: resultado.id, folio: resultado.folio };
  } catch (err) {
    if (err instanceof RechazoVacaciones) {
      return { ok: false, error: err.clave, detalle: err.detalle };
    }
    if (err instanceof ErrorCodigosTransaccion) {
      return { ok: false, error: "codigo_sin_cuenta", detalle: err.message };
    }
    console.error("[nomina/vacaciones/registrarFormularioVacacionesAction]", err);
    return {
      ok: false,
      error: "error",
      detalle: err instanceof Error ? err.message : undefined,
    };
  }
}

/**
 * Anula un Formulario de Vacaciones pendiente de aplicar:
 * revierte su asiento contable de pago anticipado y anula el movimiento bancario
 * siempre que no haya sido aplicado a una nómina ni conciliado en banco.
 */
export async function anularFormularioVacacionesAction(datos: {
  id: string;
  motivo: string;
}): Promise<ResultadoVacaciones> {
  const usuario = await requerirUsuario();
  if (
    !usuarioTienePermiso(usuario, "contabilidad.nomina") &&
    !usuarioTienePermiso(usuario, "contabilidad.aprobar")
  ) {
    return { ok: false, error: "no_permitido" };
  }

  const id = String(datos?.id ?? "").trim();
  const motivo = String(datos?.motivo ?? "").trim().slice(0, 400);
  if (!esUuid(id)) return { ok: false, error: "no_encontrado" };
  if (motivo.length < 5) return { ok: false, error: "motivo_requerido" };

  try {
    const ctx = await contextoDe(usuario);

    await enTransaccionComo(ctx, async (cliente) => {
      const { rows: [vac] } = await cliente.query<{
        id: string;
        numero: string;
        estado: string;
        asiento_id: string | null;
        movimiento_id: string | null;
      }>(
        `SELECT id, numero::text AS numero, estado, asiento_id, movimiento_id
           FROM contabilidad.nomina_vacacion
          WHERE id = $1::uuid
            FOR UPDATE`,
        [id],
      );

      if (!vac) throw new RechazoVacaciones("no_encontrado");
      if (vac.estado === "aplicado") throw new RechazoVacaciones("ya_aplicado");
      if (vac.estado === "anulado") throw new RechazoVacaciones("ya_anulado");

      const folio = `FV-${String(Number(vac.numero)).padStart(6, "0")}`;
      await fijarAccion(cliente, "anular", `Anular formulario de vacaciones ${folio}: ${motivo}`);

      // 1) Validar y anular movimiento bancario si existe
      if (vac.movimiento_id) {
        const { rows: [mov] } = await cliente.query<{ conciliado: boolean; estado: string }>(
          `SELECT conciliado, estado
             FROM contabilidad.movimiento_bancario
            WHERE id = $1::uuid
              FOR UPDATE`,
          [vac.movimiento_id],
        );
        if (mov?.conciliado) {
          throw new RechazoVacaciones("movimiento_conciliado");
        }
        if (mov && mov.estado !== "anulado") {
          await cliente.query(
            `UPDATE contabilidad.movimiento_bancario
                SET estado = 'anulado'
              WHERE id = $1::uuid`,
            [vac.movimiento_id],
          );
        }
      }

      // 2) Revertir asiento contable original
      let reversoId: string | null = null;
      if (vac.asiento_id) {
        const { rows: [asOrig] } = await cliente.query<{
          anulado: boolean;
          cerrado: boolean;
          ya_revertido: boolean;
        }>(
          `SELECT a.anulado,
                  p.estado = 'cerrado' AS cerrado,
                  EXISTS (
                    SELECT 1 FROM contabilidad.asiento x
                     WHERE x.origen_tabla = 'contabilidad.asiento' AND x.origen_id = a.id
                  ) AS ya_revertido
             FROM contabilidad.asiento a
             JOIN contabilidad.periodo_contable p ON p.id = a.periodo_id
            WHERE a.id = $1::uuid
              FOR UPDATE OF a`,
          [vac.asiento_id],
        );

        if (asOrig && !asOrig.anulado && !asOrig.ya_revertido) {
          const conceptoReverso = `Reverso vacaciones ${folio}: ${motivo}`.slice(0, 300);
          const { rows: [rev] } = await cliente.query<{ id: string }>(
            `SELECT contabilidad.revertir_asiento($1::uuid, $2) AS id`,
            [vac.asiento_id, conceptoReverso],
          );
          reversoId = rev.id;

          if (!asOrig.cerrado) {
            await cliente.query(
              `UPDATE contabilidad.asiento
                  SET anulado = true,
                      anulado_por = $2::uuid,
                      anulado_en = now(),
                      motivo_anulacion = $3
                WHERE id = $1::uuid`,
              [vac.asiento_id, usuario.id, motivo],
            );
          }
        }
      }

      // 3) Marcar formulario como anulado
      await cliente.query(
        `UPDATE contabilidad.nomina_vacacion
            SET estado = 'anulado',
                asiento_reverso_id = $2::uuid,
                motivo_anulacion = $3,
                anulado_por = $4::uuid,
                anulado_en = now()
          WHERE id = $1::uuid`,
        [vac.id, reversoId, motivo, usuario.id],
      );
    });

    revalidatePath("/[locale]/contabilidad/nomina", "layout");
    revalidatePath("/[locale]/contabilidad/asientos", "layout");
    revalidatePath("/[locale]/contabilidad/bancos", "layout");
    revalidatePath("/[locale]/contabilidad/libros", "layout");

    return { ok: true, id };
  } catch (err) {
    if (err instanceof RechazoVacaciones) {
      return { ok: false, error: err.clave, detalle: err.detalle };
    }
    console.error("[nomina/vacaciones/anularFormularioVacacionesAction]", err);
    return {
      ok: false,
      error: "error",
      detalle: err instanceof Error ? err.message : undefined,
    };
  }
}

/** Devuelve el asiento contable generado para un formulario de vacaciones. */
export async function asientoDeVacacionAction(vacacionId: string): Promise<VistaAsiento> {
  await requerirPermiso("contabilidad.nomina");
  if (!esUuid(vacacionId)) throw new Error("Formulario no válido.");
  const asientoId = await obtenerAsientoIdDeVacacion(vacacionId);
  if (!asientoId) throw new Error("Asiento no encontrado.");
  return vistaDeAsientoContabilizado(asientoId);
}

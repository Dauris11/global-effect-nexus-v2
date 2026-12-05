"use server";

import { revalidatePath } from "next/cache";

import { requerirUsuario } from "@/lib/auth";
import { esUuid } from "@/lib/contabilidad/formato";
import { parsearFechaDdMmYyyy } from "@/lib/contabilidad/nomina-empleados";
import {
  calcularTardanzaPermiso,
  parsearHoraMinutos,
} from "@/lib/contabilidad/nomina-tardanzas";
import { enTransaccionComo } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { fijarAccion } from "@/server/contabilidad/bitacora";
import { contextoDe } from "@/server/contabilidad/sesion";

export type ErrorFormularioTardanza =
  | "no_permitido"
  | "empleado_requerido"
  | "empleado_inactivo"
  | "fecha_invalida"
  | "horas_horario_invalido"
  | "horas_invalidas"
  | "periodo_invalido"
  | "periodo_ya_pagado"
  | "no_encontrado"
  | "ya_aplicado"
  | "ya_anulado"
  | "motivo_requerido"
  | "error";

export type ResultadoTardanza =
  | { ok: true; id: string; folio?: string }
  | { ok: false; error: ErrorFormularioTardanza; detalle?: string };

class RechazoTardanza extends Error {
  constructor(
    readonly clave: ErrorFormularioTardanza,
    readonly detalle?: string,
  ) {
    super(detalle ?? clave);
  }
}

export type RegistrarTardanzaInput = {
  empleadoId: string;
  /** DD/MM/YYYY o YYYY-MM-DD */
  fechaEvento: string;
  /** HH:MM */
  horaSalida: string;
  /** HH:MM */
  horaEntrada: string;
  horasDescontar: number;
  periodoAnio: number;
  periodoMes: number;
  periodoQuincena?: number | null;
  motivo?: string;
};

function normalizarFechaIso(valor: string): string | null {
  const limpio = String(valor ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) return limpio;
  return parsearFechaDdMmYyyy(limpio);
}

/**
 * Registra un formulario de «Tardanzas o Permisos» en estado `pendiente_aplicar`.
 * NO genera asiento contable inmediato ni mueve banco/caja: el descuento se
 * aplica automáticamente sobre el salario ordinario al generar la nómina del
 * período vinculado.
 */
export async function registrarTardanzaPermisoAction(
  input: RegistrarTardanzaInput,
): Promise<ResultadoTardanza> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.nomina")) {
    return { ok: false, error: "no_permitido" };
  }

  const empleadoId = String(input?.empleadoId ?? "").trim();
  const fechaEventoIso = normalizarFechaIso(input?.fechaEvento ?? "");
  const horaSalida = String(input?.horaSalida ?? "").trim();
  const horaEntrada = String(input?.horaEntrada ?? "").trim();
  const horasDescontar = Math.round((Number(input?.horasDescontar) || 0) * 100) / 100;
  const periodoAnio = Math.trunc(Number(input?.periodoAnio));
  const periodoMes = Math.trunc(Number(input?.periodoMes));
  const periodoQuincena =
    input?.periodoQuincena === 1 || input?.periodoQuincena === 2
      ? input.periodoQuincena
      : null;
  const motivo = String(input?.motivo ?? "").trim().slice(0, 250) || null;

  if (!esUuid(empleadoId)) return { ok: false, error: "empleado_requerido" };
  if (!fechaEventoIso) return { ok: false, error: "fecha_invalida" };
  if (parsearHoraMinutos(horaSalida) === null || parsearHoraMinutos(horaEntrada) === null) {
    return { ok: false, error: "horas_horario_invalido" };
  }
  if (!Number.isFinite(horasDescontar) || horasDescontar <= 0 || horasDescontar > 240) {
    return { ok: false, error: "horas_invalidas" };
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
    const ctx = await contextoDe(usuario);

    const resultado = await enTransaccionComo(ctx, async (cliente) => {
      // 1) Validar empleado activo
      const { rows: [emp] } = await cliente.query<{
        id: string;
        nombre_completo: string;
        salario_base: string;
        estado: string;
      }>(
        `SELECT id,
                trim(concat_ws(' ', nombres, primer_apellido, segundo_apellido)) AS nombre_completo,
                salario_base::text AS salario_base,
                estado
           FROM contabilidad.empleado
          WHERE id = $1::uuid`,
        [empleadoId],
      );
      if (!emp) throw new RechazoTardanza("empleado_requerido");
      if (emp.estado !== "activo") throw new RechazoTardanza("empleado_inactivo");

      // 2) Evitar registrar sobre un período ya pagado
      const { rowCount: nominaPagada } = await cliente.query(
        `SELECT 1
           FROM contabilidad.nomina
          WHERE anio = $1
            AND mes = $2
            AND periodo_tipo <> 'regalia_pascual'
            AND estado = 'pagada'
            AND (
              $3::smallint IS NULL
              OR ($3 = 1 AND periodo_tipo IN ('mensual', 'primera_quincena'))
              OR ($3 = 2 AND periodo_tipo IN ('mensual', 'segunda_quincena'))
            )
          LIMIT 1`,
        [periodoAnio, periodoMes, periodoQuincena],
      );
      if (nominaPagada) throw new RechazoTardanza("periodo_ya_pagado");

      // 3) Calcular montos exactos
      const calc = calcularTardanzaPermiso({
        salarioMensualBase: Number(emp.salario_base),
        horasDescontar,
      });

      const { rows: [seq] } = await cliente.query<{ numero: string }>(
        `SELECT contabilidad.siguiente_numero('FT')::text AS numero`,
      );
      const numero = Number(seq.numero);
      const folio = `FT-${String(numero).padStart(6, "0")}`;

      await fijarAccion(
        cliente,
        "crear",
        `Registrar tardanza o permiso ${folio} — ${emp.nombre_completo}`,
      );

      const { rows: [reg] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.nomina_tardanza_permiso
           (numero, empleado_id, salario_mensual_base, salario_diario, valor_hora_ordinaria,
            fecha_evento, hora_salida, hora_entrada, horas_descontar,
            periodo_anio, periodo_mes, periodo_quincena, monto_descuento,
            motivo, estado, creado_por)
         VALUES ($1, $2::uuid, $3, $4, $5, $6::date, $7::time, $8::time, $9,
                 $10, $11, $12, $13, $14, 'pendiente_aplicar', $15::uuid)
         RETURNING id`,
        [
          numero,
          emp.id,
          calc.salarioMensualBase.toFixed(2),
          calc.salarioDiario.toFixed(2),
          calc.valorHoraOrdinaria.toFixed(2),
          fechaEventoIso,
          horaSalida,
          horaEntrada,
          calc.horasDescontar.toFixed(2),
          periodoAnio,
          periodoMes,
          periodoQuincena,
          calc.montoDescuento.toFixed(2),
          motivo,
          usuario.id,
        ],
      );

      return { id: reg.id, folio };
    });

    revalidatePath("/[locale]/contabilidad/nomina", "layout");
    return { ok: true, id: resultado.id, folio: resultado.folio };
  } catch (err) {
    if (err instanceof RechazoTardanza) {
      return { ok: false, error: err.clave, detalle: err.detalle };
    }
    console.error("[nomina/tardanzas/registrarTardanzaPermisoAction]", err);
    return {
      ok: false,
      error: "error",
      detalle: err instanceof Error ? err.message : undefined,
    };
  }
}

/**
 * Anula un formulario de tardanza o permiso pendiente de aplicar.
 * Como no genera asiento inmediato, únicamente cambia el estado a `anulado`.
 */
export async function anularTardanzaPermisoAction(datos: {
  id: string;
  motivo: string;
}): Promise<ResultadoTardanza> {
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
      const { rows: [reg] } = await cliente.query<{
        id: string;
        numero: string;
        estado: string;
      }>(
        `SELECT id, numero::text AS numero, estado
           FROM contabilidad.nomina_tardanza_permiso
          WHERE id = $1::uuid
            FOR UPDATE`,
        [id],
      );

      if (!reg) throw new RechazoTardanza("no_encontrado");
      if (reg.estado === "aplicado") throw new RechazoTardanza("ya_aplicado");
      if (reg.estado === "anulado") throw new RechazoTardanza("ya_anulado");

      const folio = `FT-${String(Number(reg.numero)).padStart(6, "0")}`;
      await fijarAccion(cliente, "anular", `Anular tardanza o permiso ${folio}: ${motivo}`);

      await cliente.query(
        `UPDATE contabilidad.nomina_tardanza_permiso
            SET estado = 'anulado',
                motivo_anulacion = $2,
                anulado_por = $3::uuid,
                anulado_en = now()
          WHERE id = $1::uuid`,
        [reg.id, motivo, usuario.id],
      );
    });

    revalidatePath("/[locale]/contabilidad/nomina", "layout");
    return { ok: true, id };
  } catch (err) {
    if (err instanceof RechazoTardanza) {
      return { ok: false, error: err.clave, detalle: err.detalle };
    }
    console.error("[nomina/tardanzas/anularTardanzaPermisoAction]", err);
    return {
      ok: false,
      error: "error",
      detalle: err instanceof Error ? err.message : undefined,
    };
  }
}

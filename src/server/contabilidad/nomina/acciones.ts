"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { enTransaccion, enTransaccionComo, consultarUna, consultar } from "@/lib/db";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import {
  armarCorreoVolanteNomina,
  origenDelSitio,
  urlConIdioma,
  type IdiomaCorreo,
} from "@/lib/correos-plantillas";
import { TASA_POR_DEFECTO } from "@/lib/contabilidad/nomina-configuracion";
import {
  clasificarDocumentoParaTercero,
  ESTADOS_EMPLEADO_FORM,
  normalizarDocumentoIdentidad,
  parsearFechaDdMmYyyy,
  parsearSalarioPositivo,
  SEXOS_EMPLEADO,
  type EstadoEmpleadoForm,
  type SexoEmpleado,
} from "@/lib/contabilidad/nomina-empleados";
import { usuarioTienePermiso } from "@/lib/rbac";
import { fijarAccion } from "@/server/contabilidad/bitacora";
import { contextoDe } from "@/server/contabilidad/sesion";
import { despacharColaCorreo, encolarCorreo } from "@/server/compartidos/notificaciones";
import {
  construirLineasPorCodigo,
  ErrorCodigosTransaccion,
  previsualizarLineasPorCodigo,
} from "@/server/contabilidad/codigos-transaccion/asiento";
import { descripcionDesembolso, partidasDeNomina } from "@/server/contabilidad/nomina/asiento";
import { vistaDeLineasPorCodigo } from "@/server/contabilidad/asientos/vista";
import type { VistaAsiento } from "@/lib/contabilidad/vista-asiento";

export type ErrorEmpleadoNomina =
  | "no_permitido"
  | "nombres_requeridos"
  | "apellidos_requeridos"
  | "salario_invalido"
  | "programa_requerido"
  | "programa_inactivo"
  | "fecha_ingreso_invalida"
  | "sexo_invalido"
  | "documento_requerido"
  | "documento_duplicado"
  | "estado_invalido"
  | "usuario_no_encontrado"
  | "usuario_ya_vinculado"
  | "no_encontrado"
  | "error";

export type ResultadoEmpleadoNomina =
  | { ok: true; id: string }
  | { ok: false; error: ErrorEmpleadoNomina };

export type GuardarEmpleadoInput = {
  id?: string;
  nombres: string;
  apellidos: string;
  salario: string | number;
  programa_id: string;
  fecha_ingreso: string; // DD/MM/YYYY
  sexo: SexoEmpleado;
  documento_identidad: string;
  estado: EstadoEmpleadoForm;
  usuario_id?: string | null;
};

class RechazoEmpleado extends Error {
  constructor(readonly clave: ErrorEmpleadoNomina) {
    super(clave);
  }
}

/**
 * Crea o actualiza un empleado (Etapa #2 de Nómina) validando todos los campos
 * obligatorios, sincronizando el registro de `contabilidad.tercero` y evitando
 * duplicados de cédula/pasaporte o de usuario vinculado.
 */
export async function guardarEmpleadoAction(
  input: GuardarEmpleadoInput,
): Promise<ResultadoEmpleadoNomina> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.nomina")) {
    return { ok: false, error: "no_permitido" };
  }

  const id = input?.id ? String(input.id).trim() : null;
  const nombres = String(input?.nombres ?? "").trim();
  const apellidos = String(input?.apellidos ?? "").trim();
  if (!nombres || nombres.length > 120) return { ok: false, error: "nombres_requeridos" };
  if (!apellidos || apellidos.length > 120) return { ok: false, error: "apellidos_requeridos" };

  const salario = parsearSalarioPositivo(input?.salario);
  if (salario === null) return { ok: false, error: "salario_invalido" };

  const programaId = String(input?.programa_id ?? "").trim();
  if (!programaId) return { ok: false, error: "programa_requerido" };

  const fechaIso = parsearFechaDdMmYyyy(String(input?.fecha_ingreso ?? ""));
  if (!fechaIso) return { ok: false, error: "fecha_ingreso_invalida" };

  const sexo = String(input?.sexo ?? "").trim().toUpperCase();
  if (!(SEXOS_EMPLEADO as readonly string[]).includes(sexo)) {
    return { ok: false, error: "sexo_invalido" };
  }

  const documentoRaw = String(input?.documento_identidad ?? "").trim();
  const docTercero = clasificarDocumentoParaTercero(documentoRaw);
  const docNormalizado = normalizarDocumentoIdentidad(documentoRaw);
  if (!docTercero || docNormalizado.length < 3 || documentoRaw.length > 40) {
    return { ok: false, error: "documento_requerido" };
  }

  const estado = String(input?.estado ?? "").trim().toLowerCase();
  if (!(ESTADOS_EMPLEADO_FORM as readonly string[]).includes(estado)) {
    return { ok: false, error: "estado_invalido" };
  }

  const usuarioId = input?.usuario_id ? String(input.usuario_id).trim() : null;
  const nombreCompleto = `${nombres} ${apellidos}`.trim();

  try {
    const ctx = await contextoDe(usuario);
    const empleadoId = await enTransaccionComo(ctx, async (cliente) => {
      // 1) Validar programa
      const { rows: [programa] } = await cliente.query<{
        id: string;
        nombre: string;
        activo: boolean;
      }>(
        `SELECT id, nombre, activo FROM contabilidad.nomina_programa WHERE id = $1::uuid`,
        [programaId],
      );
      if (!programa) throw new RechazoEmpleado("programa_requerido");

      // Al crear exigimos programa activo; al editar permitimos conservar el mismo programa si ya estaba asignado
      let programaActualId: string | null = null;
      if (id) {
        const { rows: [empActual] } = await cliente.query<{
          id: string;
          programa_id: string;
          tercero_id: string;
        }>(
          `SELECT id, programa_id, tercero_id FROM contabilidad.empleado WHERE id = $1::uuid FOR UPDATE`,
          [id],
        );
        if (!empActual) throw new RechazoEmpleado("no_encontrado");
        programaActualId = empActual.programa_id;
      }
      if (!programa.activo && programa.id !== programaActualId) {
        throw new RechazoEmpleado("programa_inactivo");
      }

      // 2) Evitar duplicados de cédula/pasaporte en empleados
      const { rowCount: dupDoc } = await cliente.query(
        `SELECT 1
           FROM contabilidad.empleado
          WHERE upper(regexp_replace(trim(documento_identidad), '[\\s-]+', '', 'g')) = $1
            AND ($2::uuid IS NULL OR id <> $2::uuid)
          LIMIT 1`,
        [docNormalizado, id],
      );
      if (dupDoc) throw new RechazoEmpleado("documento_duplicado");

      // 3) Validar usuario vinculado opcional
      if (usuarioId) {
        const { rowCount: existeUser } = await cliente.query(
          `SELECT 1 FROM public.usuario WHERE id = $1::uuid LIMIT 1`,
          [usuarioId],
        );
        if (!existeUser) throw new RechazoEmpleado("usuario_no_encontrado");

        const { rowCount: dupUser } = await cliente.query(
          `SELECT 1
             FROM contabilidad.empleado
            WHERE usuario_id = $1::uuid
              AND ($2::uuid IS NULL OR id <> $2::uuid)
            LIMIT 1`,
          [usuarioId, id],
        );
        if (dupUser) throw new RechazoEmpleado("usuario_ya_vinculado");
      }

      // 4) Sincronizar / reutilizar tercero contable para compatibilidad con corridas de nómina
      const { rows: [terceroExistente] } = await cliente.query<{ id: string }>(
        `SELECT id
           FROM contabilidad.tercero
          WHERE tipo_id = $1 AND identificacion = $2
          LIMIT 1`,
        [docTercero.tipoId, docTercero.identificacion],
      );

      let terceroId: string;
      if (terceroExistente) {
        terceroId = terceroExistente.id;
        await fijarAccion(cliente, "editar", `Sincronizar tercero de empleado: ${nombreCompleto}`);
        await cliente.query(
          `UPDATE contabilidad.tercero
              SET nombre_razon_social = $2,
                  es_empleado = true,
                  usuario_id = COALESCE($3::uuid, usuario_id),
                  activo = true,
                  actualizado_en = now()
            WHERE id = $1::uuid`,
          [terceroId, nombreCompleto, usuarioId],
        );
      } else {
        await fijarAccion(cliente, "crear", `Tercero para empleado: ${nombreCompleto}`);
        const { rows: [nuevoTercero] } = await cliente.query<{ id: string }>(
          `INSERT INTO contabilidad.tercero
             (tipo_persona, tipo_id, identificacion, nombre_razon_social, es_empleado, usuario_id, activo, creado_por)
           VALUES ('fisica', $1, $2, $3, true, $4::uuid, true, $5::uuid)
           RETURNING id`,
          [docTercero.tipoId, docTercero.identificacion, nombreCompleto, usuarioId, usuario.id],
        );
        terceroId = nuevoTercero.id;
      }

      // 5) Insertar o actualizar empleado
      if (id) {
        await fijarAccion(cliente, "editar", `Actualizar empleado: ${nombreCompleto}`);
        await cliente.query(
          `UPDATE contabilidad.empleado
              SET tercero_id = $2::uuid,
                  usuario_id = $3::uuid,
                  programa_id = $4::uuid,
                  nombres = $5,
                  apellidos = $6,
                  documento_identidad = $7,
                  sexo = $8,
                  departamento = $9,
                  fecha_ingreso = $10::date,
                  salario_base = $11,
                  estado = $12,
                  actualizado_en = now()
            WHERE id = $1::uuid`,
          [
            id,
            terceroId,
            usuarioId,
            programa.id,
            nombres,
            apellidos,
            documentoRaw,
            sexo,
            programa.nombre,
            fechaIso,
            salario,
            estado,
          ],
        );
        return id;
      }

      // Centro de costo predeterminado para mantener compatibilidad con corridas de nómina
      const { rows: [cc] } = await cliente.query<{ id: string }>(
        `SELECT id
           FROM contabilidad.centro_costo
          ORDER BY (codigo = 'CC-ADMIN') DESC, codigo ASC
          LIMIT 1`,
      );
      if (!cc) throw new RechazoEmpleado("error");

      // Código correlativo EMP-001, EMP-002...
      const { rows: [seq] } = await cliente.query<{ siguiente: number }>(
        `SELECT COALESCE(
                  MAX(
                    CASE WHEN codigo_empleado ~ '^EMP-[0-9]+$'
                         THEN substring(codigo_empleado FROM 5)::int
                         ELSE 0 END
                  ),
                  0
                ) + 1 AS siguiente
           FROM contabilidad.empleado`,
      );
      const codigoEmpleado = `EMP-${String(seq.siguiente).padStart(3, "0")}`;

      await fijarAccion(cliente, "crear", `Crear empleado: ${nombreCompleto}`);
      const { rows: [nuevo] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.empleado
           (tercero_id, usuario_id, centro_costo_id, programa_id, codigo_empleado,
            nombres, apellidos, documento_identidad, sexo, cargo, departamento,
            fecha_ingreso, estado, tipo_contrato, salario_base, cotiza_tss, aplica_isr)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5,
                 $6, $7, $8, $9, 'Colaborador', $10,
                 $11::date, $12, 'indefinido', $13, true, true)
         RETURNING id`,
        [
          terceroId,
          usuarioId,
          cc.id,
          programa.id,
          codigoEmpleado,
          nombres,
          apellidos,
          documentoRaw,
          sexo,
          programa.nombre,
          fechaIso,
          estado,
          salario,
        ],
      );
      return nuevo.id;
    });

    revalidatePath("/[locale]/contabilidad/nomina", "layout");
    return { ok: true, id: empleadoId };
  } catch (err) {
    if (err instanceof RechazoEmpleado) {
      return { ok: false, error: err.clave };
    }
    const pgErr = err as { code?: string; constraint?: string };
    if (pgErr?.code === "23505" && pgErr?.constraint === "uq_empleado_documento_identidad") {
      return { ok: false, error: "documento_duplicado" };
    }
    console.error("[nomina/guardarEmpleadoAction]", err);
    return { ok: false, error: "error" };
  }
}

export type CrearEmpleadoInput = {
  tercero_id: string;
  usuario_id?: string | null;
  centro_costo_id: string;
  codigo_empleado: string;
  cargo: string;
  departamento: string;
  fecha_ingreso: string;
  tipo_contrato: "indefinido" | "fijo" | "proyecto" | "pasantia";
  salario_base: number;
  banco_nombre?: string;
  banco_cuenta?: string;
  banco_tipo_cuenta?: "ahorros" | "corriente";
  cotiza_tss?: boolean;
  aplica_isr?: boolean;
};

export type CrearNominaInput = {
  anio: number;
  mes: number;
  periodo_tipo: "mensual" | "primera_quincena" | "segunda_quincena" | "regalia_pascual";
  fecha_corte: string;
  fecha_pago: string;
  notas?: string;
};

/**
 * Calcula la retención mensual del ISR para un salario gravable según
 * la escala de la DGII vigente en la fecha indicada.
 */
function calcularIsrMensual(
  salarioGravableMensual: number,
  tramos: Array<{ desde: number; hasta: number | null; tasa: number; cuota_fija: number }>,
): number {
  const salarioAnual = salarioGravableMensual * 12;

  for (const tramo of tramos) {
    if (tramo.hasta === null) {
      if (salarioAnual > tramo.desde) {
        const excedente = salarioAnual - tramo.desde;
        const impuestoAnual = tramo.cuota_fija + excedente * tramo.tasa;
        return Math.round((impuestoAnual / 12) * 100) / 100;
      }
    } else if (salarioAnual > tramo.desde && salarioAnual <= tramo.hasta) {
      const excedente = salarioAnual - tramo.desde;
      const impuestoAnual = tramo.cuota_fija + excedente * tramo.tasa;
      return Math.round((impuestoAnual / 12) * 100) / 100;
    }
  }

  return 0;
}

/**
 * Registra un nuevo empleado en el catálogo institucional.
 * Requiere el permiso `contabilidad.nomina`.
 */
export async function crearEmpleado(input: CrearEmpleadoInput): Promise<{ id: string }> {
  const usuario = await requerirPermiso("contabilidad.nomina");
  const ctx = await contextoDe(usuario);

  if (input.salario_base <= 0) {
    throw new Error("El salario base debe ser mayor a cero.");
  }

  const res = await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "crear_empleado");

    const { rows } = await cliente.query<{ id: string }>(
      `INSERT INTO contabilidad.empleado
         (tercero_id, usuario_id, centro_costo_id, codigo_empleado, cargo,
          departamento, fecha_ingreso, tipo_contrato, salario_base,
          banco_nombre, banco_cuenta, banco_tipo_cuenta, cotiza_tss, aplica_isr)
       VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id`,
      [
        input.tercero_id,
        input.usuario_id || null,
        input.centro_costo_id,
        input.codigo_empleado.trim(),
        input.cargo.trim(),
        input.departamento.trim(),
        input.fecha_ingreso,
        input.tipo_contrato,
        input.salario_base,
        input.banco_nombre?.trim() || null,
        input.banco_cuenta?.trim() || null,
        input.banco_tipo_cuenta || null,
        input.cotiza_tss ?? true,
        input.aplica_isr ?? true,
      ],
    );

    return rows[0];
  });

  revalidatePath("/contabilidad/nomina");
  return res;
}

/**
 * Actualiza el expediente y condiciones de un empleado.
 */
export async function actualizarEmpleado(
  id: string,
  cambios: Partial<CrearEmpleadoInput> & {
    estado?: "activo" | "licencia" | "suspendido" | "desvinculado";
    fecha_salida?: string | null;
  },
): Promise<void> {
  const usuario = await requerirPermiso("contabilidad.nomina");
  const ctx = await contextoDe(usuario);

  await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "actualizar_empleado");

    const campos: string[] = [];
    const valores: unknown[] = [id];

    if (cambios.cargo) {
      valores.push(cambios.cargo.trim());
      campos.push(`cargo = $${valores.length}`);
    }
    if (cambios.departamento) {
      valores.push(cambios.departamento.trim());
      campos.push(`departamento = $${valores.length}`);
    }
    if (cambios.centro_costo_id) {
      valores.push(cambios.centro_costo_id);
      campos.push(`centro_costo_id = $${valores.length}`);
    }
    if (cambios.salario_base !== undefined) {
      if (cambios.salario_base <= 0) throw new Error("El salario debe ser mayor a cero.");
      valores.push(cambios.salario_base);
      campos.push(`salario_base = $${valores.length}`);
    }
    if (cambios.estado) {
      valores.push(cambios.estado);
      campos.push(`estado = $${valores.length}`);
    }
    if (cambios.fecha_salida !== undefined) {
      valores.push(cambios.fecha_salida ? cambios.fecha_salida : null);
      campos.push(`fecha_salida = $${valores.length}::date`);
    }
    if (cambios.banco_nombre !== undefined) {
      valores.push(cambios.banco_nombre ? cambios.banco_nombre.trim() : null);
      campos.push(`banco_nombre = $${valores.length}`);
    }
    if (cambios.banco_cuenta !== undefined) {
      valores.push(cambios.banco_cuenta ? cambios.banco_cuenta.trim() : null);
      campos.push(`banco_cuenta = $${valores.length}`);
    }
    if (cambios.banco_tipo_cuenta !== undefined) {
      valores.push(cambios.banco_tipo_cuenta || null);
      campos.push(`banco_tipo_cuenta = $${valores.length}`);
    }
    if (cambios.cotiza_tss !== undefined) {
      valores.push(cambios.cotiza_tss);
      campos.push(`cotiza_tss = $${valores.length}`);
    }
    if (cambios.aplica_isr !== undefined) {
      valores.push(cambios.aplica_isr);
      campos.push(`aplica_isr = $${valores.length}`);
    }

    if (campos.length > 0) {
      campos.push(`actualizado_en = now()`);
      await cliente.query(
        `UPDATE contabilidad.empleado
            SET ${campos.join(", ")}
          WHERE id = $1`,
        valores,
      );
    }
  });

  revalidatePath("/contabilidad/nomina");
}

/**
 * Genera una nueva corrida de nómina con cálculo automático de aportes
 * y retenciones para todos los empleados activos según los parámetros
 * vigentes en la fecha de corte.
 */
export async function crearNomina(input: CrearNominaInput): Promise<{ id: string; codigo: string }> {
  const usuario = await requerirPermiso("contabilidad.nomina");
  const ctx = await contextoDe(usuario);

  const res = await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "crear_nomina");

    const sufijoPeriodo =
      input.periodo_tipo === "mensual"
        ? "M"
        : input.periodo_tipo === "primera_quincena"
        ? "Q1"
        : input.periodo_tipo === "segunda_quincena"
        ? "Q2"
        : "REG";

    const codigo = `NOM-${input.anio}-${String(input.mes).padStart(2, "0")}-${sufijoPeriodo}`;

    // Obtener parámetros vigentes
    const { rows: rowsParametros } = await cliente.query<{ clave: string; valor: any }>(
      `SELECT clave, valor
         FROM contabilidad.parametro
        WHERE vigente_desde <= $1::date
          AND (vigente_hasta IS NULL OR vigente_hasta > $1::date)`,
      [input.fecha_corte],
    );

    const params: Record<string, any> = {};
    for (const p of rowsParametros) {
      params[p.clave] = p.valor;
    }

    const tasaAfpEmpleado = Number(params["tss.afp.empleado.tasa"] ?? TASA_POR_DEFECTO["tss.afp.empleado.tasa"]);
    const tasaSfsEmpleado = Number(params["tss.sfs.empleado.tasa"] ?? TASA_POR_DEFECTO["tss.sfs.empleado.tasa"]);
    const topeAfpMensual = Number(params["tss.afp.tope_mensual"] ?? 464460.0);
    const topeSfsMensual = Number(params["tss.sfs.tope_mensual"] ?? 232230.0);
    const topeSrlMensual = Number(params["tss.srl.tope_mensual"] ?? 92892.0);

    const tasaAfpPatronal = Number(params["tss.afp.empleador.tasa"] ?? TASA_POR_DEFECTO["tss.afp.empleador.tasa"]);
    const tasaSfsPatronal = Number(params["tss.sfs.empleador.tasa"] ?? TASA_POR_DEFECTO["tss.sfs.empleador.tasa"]);
    const tasaSrlPatronal = Number(params["tss.srl.empleador.tasa"] ?? TASA_POR_DEFECTO["tss.srl.empleador.tasa"]);
    const tasaInfotepPatronal = Number(params["tss.infotep.empleador.tasa"] ?? TASA_POR_DEFECTO["tss.infotep.empleador.tasa"]);

    const escalaIsr = params["isr.escala"]?.tramos ?? [
      { desde: 0, hasta: 416220, tasa: 0, cuota_fija: 0 },
      { desde: 416220, hasta: 624329, tasa: 0.15, cuota_fija: 0 },
      { desde: 624329, hasta: 867123, tasa: 0.2, cuota_fija: 31216.35 },
      { desde: 867123, hasta: null, tasa: 0.25, cuota_fija: 79776.15 },
    ];

    // Obtener empleados activos
    const { rows: empleados } = await cliente.query<{
      id: string;
      salario_base: string;
      centro_costo_id: string;
      cotiza_tss: boolean;
      aplica_isr: boolean;
    }>(
      `SELECT id, salario_base::text AS salario_base, centro_costo_id, cotiza_tss, aplica_isr
         FROM contabilidad.empleado
        WHERE estado = 'activo'
        ORDER BY codigo_empleado ASC`,
    );

    if (empleados.length === 0) {
      throw new Error("No hay empleados activos registrados para procesar la nómina.");
    }

    const esQuincenal = input.periodo_tipo.includes("quincena");
    const factorPeriodo = esQuincenal ? 0.5 : 1.0;
    const diasPeriodo = esQuincenal ? 15 : 30;

    // Insertar cabecera en borrador
    const { rows: rowsNomina } = await cliente.query<{ id: string }>(
      `INSERT INTO contabilidad.nomina
         (codigo, anio, mes, periodo_tipo, fecha_corte, fecha_pago, estado, notas, creado_por)
       VALUES ($1, $2, $3, $4, $5::date, $6::date, 'borrador', $7, $8)
       RETURNING id`,
      [
        codigo,
        input.anio,
        input.mes,
        input.periodo_tipo,
        input.fecha_corte,
        input.fecha_pago,
        input.notas?.trim() || null,
        usuario.id,
      ],
    );
    const nominaId = rowsNomina[0].id;

    let totDevengado = 0;
    let totAfpEmp = 0;
    let totSfsEmp = 0;
    let totIsrEmp = 0;
    let totOtrasDed = 0;
    let totNeto = 0;
    let totAfpPat = 0;
    let totSfsPat = 0;
    let totSrlPat = 0;
    let totInfotepPat = 0;

    for (const emp of empleados) {
      const salarioBaseMes = Number(emp.salario_base);
      const salarioPeriodo = Math.round(salarioBaseMes * factorPeriodo * 100) / 100;

      let afpEmp = 0;
      let sfsEmp = 0;
      let afpPat = 0;
      let sfsPat = 0;
      let srlPat = 0;
      let infotepPat = 0;
      let isrEmp = 0;

      if (emp.cotiza_tss) {
        const cotizableAfp = Math.min(salarioPeriodo, topeAfpMensual * factorPeriodo);
        const cotizableSfs = Math.min(salarioPeriodo, topeSfsMensual * factorPeriodo);
        const cotizableSrl = Math.min(salarioPeriodo, topeSrlMensual * factorPeriodo);

        afpEmp = Math.round(cotizableAfp * tasaAfpEmpleado * 100) / 100;
        sfsEmp = Math.round(cotizableSfs * tasaSfsEmpleado * 100) / 100;

        afpPat = Math.round(cotizableAfp * tasaAfpPatronal * 100) / 100;
        sfsPat = Math.round(cotizableSfs * tasaSfsPatronal * 100) / 100;
        srlPat = Math.round(cotizableSrl * tasaSrlPatronal * 100) / 100;
        infotepPat = Math.round(salarioPeriodo * tasaInfotepPatronal * 100) / 100;
      }

      if (emp.aplica_isr) {
        // En República Dominicana, las cotizaciones a la TSS (AFP y SFS) son deducibles de la base del ISR
        const gravableMensual = salarioBaseMes - (afpEmp / factorPeriodo) - (sfsEmp / factorPeriodo);
        const isrMensualTotal = calcularIsrMensual(gravableMensual, escalaIsr);
        isrEmp = Math.round(isrMensualTotal * factorPeriodo * 100) / 100;
      }

      const totalDeducciones = afpEmp + sfsEmp + isrEmp;
      const netoPagar = salarioPeriodo - totalDeducciones;

      await cliente.query(
        `INSERT INTO contabilidad.nomina_linea
           (nomina_id, empleado_id, centro_costo_id, salario_base, dias_trabajados,
            total_devengado, deduccion_afp, deduccion_sfs, deduccion_isr,
            total_deducciones, neto_a_pagar, aporte_afp_patronal, aporte_sfs_patronal,
            aporte_srl_patronal, aporte_infotep_patronal)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [
          nominaId,
          emp.id,
          emp.centro_costo_id,
          salarioBaseMes,
          diasPeriodo,
          salarioPeriodo,
          afpEmp,
          sfsEmp,
          isrEmp,
          totalDeducciones,
          netoPagar,
          afpPat,
          sfsPat,
          srlPat,
          infotepPat,
        ],
      );

      totDevengado += salarioPeriodo;
      totAfpEmp += afpEmp;
      totSfsEmp += sfsEmp;
      totIsrEmp += isrEmp;
      totNeto += netoPagar;
      totAfpPat += afpPat;
      totSfsPat += sfsPat;
      totSrlPat += srlPat;
      totInfotepPat += infotepPat;
    }

    const totCostoPatronal = totAfpPat + totSfsPat + totSrlPat + totInfotepPat;

    await cliente.query(
      `UPDATE contabilidad.nomina
          SET total_devengado         = $2,
              total_afp_empleado      = $3,
              total_sfs_empleado      = $4,
              total_isr_empleado      = $5,
              total_otras_deducciones = $6,
              total_neto              = $7,
              total_afp_empleador     = $8,
              total_sfs_empleador     = $9,
              total_srl_empleador     = $10,
              total_infotep_empleador = $11,
              total_costo_patronal    = $12
        WHERE id = $1`,
      [
        nominaId,
        totDevengado,
        totAfpEmp,
        totSfsEmp,
        totIsrEmp,
        totOtrasDed,
        totNeto,
        totAfpPat,
        totSfsPat,
        totSrlPat,
        totInfotepPat,
        totCostoPatronal,
      ],
    );

    return { id: nominaId, codigo };
  });

  revalidatePath("/contabilidad/nomina");
  return res;
}

/**
 * Aprueba una corrida de nómina. El asiento contable nace al pagarla (ver
 * `pagarNomina`): el catálogo vigente no tiene pasivo de sueldos.
 */
export async function aprobarNomina(nominaId: string): Promise<{ asientoId: null }> {
  const usuario = await requerirPermiso("contabilidad.aprobar");
  const ctx = await contextoDe(usuario);

  const res = await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "aprobar_nomina");

    const { rows: nomRows } = await cliente.query<{
      id: string;
      codigo: string;
      estado: string;
      anio: number;
      mes: number;
      fecha_corte: string;
      total_devengado: string;
      total_afp_empleado: string;
      total_sfs_empleado: string;
      total_isr_empleado: string;
      total_neto: string;
      total_costo_patronal: string;
      total_afp_empleador: string;
      total_sfs_empleador: string;
      total_srl_empleador: string;
      total_infotep_empleador: string;
    }>(
      `SELECT id, codigo, estado, anio, mes,
              to_char(fecha_corte, 'YYYY-MM-DD') AS fecha_corte,
              total_devengado::text AS total_devengado,
              total_afp_empleado::text AS total_afp_empleado,
              total_sfs_empleado::text AS total_sfs_empleado,
              total_isr_empleado::text AS total_isr_empleado,
              total_neto::text AS total_neto,
              total_costo_patronal::text AS total_costo_patronal,
              total_afp_empleador::text AS total_afp_empleador,
              total_sfs_empleador::text AS total_sfs_empleador,
              total_srl_empleador::text AS total_srl_empleador,
              total_infotep_empleador::text AS total_infotep_empleador
         FROM contabilidad.nomina
        WHERE id = $1
          FOR UPDATE`,
      [nominaId],
    );

    const nom = nomRows[0];
    if (!nom) throw new Error("Nómina no encontrada.");
    if (nom.estado !== "borrador") {
      throw new Error(`La nómina está en estado '${nom.estado}' y no puede ser aprobada.`);
    }

    // El catálogo de la Fundación no tiene «Sueldos por pagar»: no se puede
    // devengar la nómina (gasto contra pasivo). El asiento se hace al pagar,
    // gasto contra banco y por pagar. Aprobar solo exige que cada código de
    // transacción usado tenga cuenta, para fallar aquí y no después de que
    // alguien preparó el pago (el banco se elige al pagar, por eso va vacío).
    const { partidas, neto } = await partidasDeNomina(cliente, nominaId, nom.codigo);
    const previa = await previsualizarLineasPorCodigo(cliente, partidas, [
      { cuenta_id: null, debe: 0, haber: neto, descripcion: "" },
    ]);
    if (previa.sinCuenta.length || previa.cuentaInactiva.length) {
      const faltan = [...previa.sinCuenta, ...previa.cuentaInactiva];
      throw new ErrorCodigosTransaccion(
        previa.sinCuenta.length ? "codigo_sin_cuenta" : "cuenta_no_usable",
        `Estos códigos de transacción de nómina no tienen una cuenta válida: ${faltan.join(", ")}. Asígnalos en Configuración contable > Catálogo.`,
        faltan,
      );
    }

    // Actualizar estado de la nómina (sin asiento: nace al pagarse)
    await cliente.query(
      `UPDATE contabilidad.nomina
          SET estado = 'aprobada',
              aprobado_por = $2,
              aprobado_en = now()
        WHERE id = $1`,
      [nominaId, usuario.id],
    );

    return { asientoId: null as null, codigo: nom.codigo };
  });

  // Avisa al equipo contable y dirección para proceder con el desembolso.
  try {
    await consultar(
      `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
       SELECT u.id, $2, $3, 'nomina', '/contabilidad/nomina'
         FROM public.usuario u
         JOIN public.permiso p ON p.codigo = 'contabilidad.aprobar'
        WHERE u.activo
          AND u.id <> $1
          AND coalesce(
                (SELECT up.concedido FROM public.usuario_permiso up
                  WHERE up.usuario_id = u.id AND up.permiso_id = p.id),
                EXISTS (SELECT 1 FROM public.rol_permiso rp
                         WHERE rp.rol_id = u.rol_id AND rp.permiso_id = p.id))`,
      [usuario.id, `Nómina aprobada · ${res.codigo}`, `La corrida ${res.codigo} fue aprobada y está lista para pago.`],
    );
    await despacharColaCorreo();
  } catch (errAviso) {
    console.error("[nomina] no se pudo notificar aprobación", errAviso);
  }

  revalidatePath("/contabilidad/nomina");
  return { asientoId: res.asientoId };
}

/**
 * Paga una nómina aprobada: un solo asiento con los sueldos por programa, los
 * aportes patronales, lo que queda por pagar a la TSS y la DGII y el
 * desembolso del neto por el banco. Las cuentas y los lados salen de los
 * códigos de transacción de nómina (Configuración contable). Pasa la nómina
 * a 'pagada'.
 */
export async function pagarNomina(
  nominaId: string,
  cuentaBancoId: string,
): Promise<{ asientoPagoId: string }> {
  const usuario = await requerirPermiso("contabilidad.aprobar");
  const ctx = await contextoDe(usuario);

  const res = await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "pagar_nomina");

    const { rows: nomRows } = await cliente.query<{
      id: string;
      codigo: string;
      estado: string;
      anio: number;
      mes: number;
      fecha_pago: string;
    }>(
      `SELECT id, codigo, estado, anio, mes,
              to_char(fecha_pago, 'YYYY-MM-DD') AS fecha_pago
         FROM contabilidad.nomina
        WHERE id = $1
          FOR UPDATE`,
      [nominaId],
    );

    const nom = nomRows[0];
    if (!nom) throw new Error("Nómina no encontrada.");
    if (nom.estado !== "aprobada") {
      throw new Error(`La nómina debe estar aprobada para poder pagarse (actual: '${nom.estado}').`);
    }

    const { partidas, neto } = await partidasDeNomina(cliente, nominaId, nom.codigo);
    // El banco es una elección de quien paga, no un proceso con código: va como línea extra.
    const lineas = await construirLineasPorCodigo(cliente, partidas, [
      { cuenta_id: cuentaBancoId, debe: 0, haber: neto, descripcion: descripcionDesembolso(nom.codigo) },
    ]);

    const { rows: asRows } = await cliente.query<{ id: string }>(
      `SELECT contabilidad.crear_asiento($1::date, $2, 'ajuste', 'contabilidad.nomina', $3, $4::jsonb) AS id`,
      [nom.fecha_pago, `Nómina ${nom.codigo}: gastos, TSS por pagar y desembolso`, nominaId, JSON.stringify(lineas)],
    );
    const asientoPagoId = asRows[0].id;

    await cliente.query(
      `UPDATE contabilidad.nomina
          SET estado = 'pagada',
              asiento_id = $2,
              actualizado_en = now()
        WHERE id = $1`,
      [nominaId, asientoPagoId],
    );

    return { asientoPagoId };
  });

  // Envío de volantes de pago por correo tras confirmar el pago contable.
  try {
    await enviarVolantesNomina(nominaId);
  } catch (errCorreo) {
    console.error("[nomina] no se pudieron encolar volantes de pago", errCorreo);
  }

  revalidatePath("/contabilidad/nomina");
  return res;
}

/**
 * Anula una corrida de nómina que esté en borrador.
 */
export async function anularNomina(nominaId: string, motivo: string): Promise<void> {
  const usuario = await requerirPermiso("contabilidad.aprobar");
  const ctx = await contextoDe(usuario);

  await enTransaccionComo(ctx, async (cliente) => {
    await fijarAccion(cliente, "anular_nomina");

    const { rows } = await cliente.query<{ estado: string }>(
      `SELECT estado FROM contabilidad.nomina WHERE id = $1 FOR UPDATE`,
      [nominaId],
    );

    if (!rows[0]) throw new Error("Nómina no encontrada.");
    if (rows[0].estado !== "borrador") {
      throw new Error(`Solo se pueden anular nóminas en estado 'borrador' (actual: '${rows[0].estado}').`);
    }

    await cliente.query(
      `UPDATE contabilidad.nomina
          SET estado = 'anulada',
              notas = COALESCE(notas || ' | ', '') || 'Anulada: ' || $2,
              actualizado_en = now()
        WHERE id = $1`,
      [nominaId, motivo.trim()],
    );
  });

  revalidatePath("/contabilidad/nomina");
}

export async function obtenerDetalleNominaAccion(nominaId: string) {
  const { obtenerNomina } = await import("./consultas");
  return obtenerNomina(nominaId);
}

export async function generarTxtTssAccion(nominaId: string) {
  const { generarTxtTssSuirPlus } = await import("./consultas");
  return generarTxtTssSuirPlus(nominaId);
}

/**
 * Opción «Asiento» de la nómina (ejemplo canónico del contrato
 * `VistaAsiento`): mismo motor y mismas partidas que `pagarNomina`, pero sin
 * escribir nada (por eso no necesita la transacción con usuario que exige la
 * bitácora). El permiso es el del módulo; otros módulos usan `contabilidad.leer`.
 */
export async function previsualizarAsientoNominaAccion(nominaId: string, cuentaBancoId: string | null): Promise<VistaAsiento> {
  await requerirPermiso("contabilidad.nomina");
  return enTransaccion(async (cliente) => {
    const nom = (await cliente.query<{ codigo: string; estado: string }>(
      `SELECT codigo, estado FROM contabilidad.nomina WHERE id = $1`, [nominaId],
    )).rows[0];
    if (!nom) throw new Error("Nómina no encontrada.");
    const { partidas, neto } = await partidasDeNomina(cliente, nominaId, nom.codigo);
    return vistaDeLineasPorCodigo(cliente, partidas, {
      descripcion: nom.codigo,
      lineasExtra: [{ cuenta_id: cuentaBancoId, debe: 0, haber: neto, descripcion: descripcionDesembolso(nom.codigo) }],
    });
  });
}

function etiquetaPeriodoNomina(
  periodoTipo: string,
  mes: number,
  anio: number,
  idioma: IdiomaCorreo,
): string {
  const mapaEs: Record<string, string> = {
    mensual: "Mensual",
    primera_quincena: "Primera quincena",
    segunda_quincena: "Segunda quincena",
    regalia_pascual: "Regalía pascual",
    liquidacion: "Liquidación",
  };
  const mapaEn: Record<string, string> = {
    mensual: "Monthly",
    primera_quincena: "First fortnight",
    segunda_quincena: "Second fortnight",
    regalia_pascual: "Christmas bonus",
    liquidacion: "Severance",
  };
  const etiqueta = (idioma === "en" ? mapaEn : mapaEs)[periodoTipo] ?? periodoTipo;
  return `${etiqueta} · ${String(mes).padStart(2, "0")}/${anio}`;
}

/**
 * Envía los volantes de pago por correo (y aviso interno en el portal) a cada
 * colaborador de una corrida de nómina pagada.
 */
async function enviarVolantesNomina(
  nominaId: string,
): Promise<{ enviados: number; sinCorreo: number }> {
  const filas = await consultar<{
    codigo: string;
    anio: number;
    mes: number;
    periodo_tipo: string;
    fecha_corte: string;
    fecha_pago: string;
    empleado_nombre: string;
    codigo_empleado: string;
    cargo: string;
    departamento: string;
    banco_nombre: string | null;
    banco_cuenta: string | null;
    usuario_id: string | null;
    usuario_idioma: string | null;
    correo_destino: string | null;
    salario_base: string;
    total_devengado: string;
    deduccion_afp: string;
    deduccion_sfs: string;
    deduccion_isr: string;
    otras_deducciones: string;
    total_deducciones: string;
    neto_a_pagar: string;
  }>(
    `SELECT n.codigo,
            n.anio,
            n.mes,
            n.periodo_tipo,
            to_char(n.fecha_corte, 'DD/MM/YYYY') AS fecha_corte,
            to_char(n.fecha_pago, 'DD/MM/YYYY') AS fecha_pago,
            t.nombre_razon_social AS empleado_nombre,
            e.codigo_empleado,
            e.cargo,
            e.departamento,
            e.banco_nombre,
            e.banco_cuenta,
            e.usuario_id,
            u.idioma AS usuario_idioma,
            coalesce(nullif(trim(u.email::text), ''), nullif(trim(t.email::text), '')) AS correo_destino,
            l.salario_base::text AS salario_base,
            l.total_devengado::text AS total_devengado,
            l.deduccion_afp::text AS deduccion_afp,
            l.deduccion_sfs::text AS deduccion_sfs,
            l.deduccion_isr::text AS deduccion_isr,
            l.otras_deducciones::text AS otras_deducciones,
            l.total_deducciones::text AS total_deducciones,
            l.neto_a_pagar::text AS neto_a_pagar
       FROM contabilidad.nomina n
       JOIN contabilidad.nomina_linea l ON l.nomina_id = n.id
       JOIN contabilidad.empleado e ON e.id = l.empleado_id
       JOIN contabilidad.tercero t ON t.id = e.tercero_id
  LEFT JOIN public.usuario u ON u.id = e.usuario_id AND u.activo
      WHERE n.id = $1`,
    [nominaId],
  );

  if (filas.length === 0) return { enviados: 0, sinCorreo: 0 };

  const cabeceras = await headers().catch(() => null);
  const origen = origenDelSitio(cabeceras);
  let enviados = 0;
  let sinCorreo = 0;

  for (const f of filas) {
    const idioma: IdiomaCorreo = f.usuario_idioma === "en" ? "en" : "es";

    if (f.usuario_id) {
      // Aviso interno 'info' (no dispara segundo correo genérico: abajo va el volante detallado).
      await consultarUna(
        `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
         VALUES ($1, $2, $3, 'info', '/inicio')
         RETURNING id`,
        [
          f.usuario_id,
          `Volante disponible · ${f.codigo}`,
          `Pago acreditado el ${f.fecha_pago}: RD$ ${Number(f.neto_a_pagar).toLocaleString("es-DO", { minimumFractionDigits: 2 })}`,
        ],
      ).catch(() => null);
    }

    if (!f.correo_destino || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.correo_destino)) {
      sinCorreo++;
      continue;
    }

    const ultimos = f.banco_cuenta && f.banco_cuenta.trim().length >= 4
      ? f.banco_cuenta.trim().slice(-4)
      : null;

    const correo = armarCorreoVolanteNomina({
      empleadoNombre: f.empleado_nombre,
      codigoEmpleado: f.codigo_empleado,
      cargo: f.cargo,
      departamento: f.departamento,
      nominaCodigo: f.codigo,
      periodoLabel: etiquetaPeriodoNomina(f.periodo_tipo, f.mes, f.anio, idioma),
      fechaCorte: f.fecha_corte,
      fechaPago: f.fecha_pago,
      salarioBase: Number(f.salario_base),
      totalDevengado: Number(f.total_devengado),
      afp: Number(f.deduccion_afp),
      sfs: Number(f.deduccion_sfs),
      isr: Number(f.deduccion_isr),
      otrasDeducciones: Number(f.otras_deducciones),
      totalDeducciones: Number(f.total_deducciones),
      netoPagar: Number(f.neto_a_pagar),
      bancoNombre: f.banco_nombre,
      ultimosDigitosCuenta: ultimos,
      enlacePortal: urlConIdioma("/inicio", idioma, origen),
      idioma,
    });

    await encolarCorreo({
      destinatario: f.correo_destino,
      asunto: correo.asunto,
      cuerpoHtml: correo.html,
      cuerpoTexto: correo.texto,
      tipo: "nomina",
      inmediato: false,
    });
    enviados++;
  }

  if (enviados > 0) {
    await despacharColaCorreo(Math.max(25, enviados + 5));
  }

  return { enviados, sinCorreo };
}

/** Reenvía manualmente los volantes de pago de una corrida ya pagada. */
export async function reenviarVolantesNominaAccion(
  nominaId: string,
): Promise<{ enviados: number; sinCorreo: number }> {
  await requerirPermiso("contabilidad.nomina");

  const nom = await consultarUna<{ estado: string }>(
    `SELECT estado FROM contabilidad.nomina WHERE id = $1`,
    [nominaId],
  );
  if (!nom) throw new Error("Nómina no encontrada.");
  if (nom.estado !== "pagada") {
    throw new Error("Solo se pueden enviar volantes de nóminas pagadas.");
  }

  return enviarVolantesNomina(nominaId);
}

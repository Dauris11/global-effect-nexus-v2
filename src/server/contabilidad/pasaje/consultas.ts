import { requerirPermiso } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { esUuid, type Moneda } from "@/lib/contabilidad/formato";
import {
  calcularPasajePorPeriodo,
  type DiaSemanaPasaje,
  type PeriodoPasaje,
} from "@/lib/solicitudes";
import type { DesgloseDenominacion } from "@/server/contabilidad/cajas/consultas";

export type EstadoPasajeModulo = "pendiente" | "entregado";
export type EstadoFondoPasaje = "solicitado" | "en_fondo" | "cerrado" | "rechazado";

export type FilaSolicitudPasaje = {
  id: string;
  folio: number;
  solicitante_id: string | null;
  solicitante: string | null;
  lugar_pasaje_id: string | null;
  lugar_pasaje: string | null;
  lugar_pasaje_otro: boolean;
  /** Etiqueta final de lugar («Otro» o nombre del catálogo). */
  lugar_visible: string;
  motivo_pasaje: string | null;
  /** Si el lugar no es «Otro», se muestra «Pasaje»; si es «Otro», el motivo ingresado. */
  motivo_visible: string;
  periodo_pasaje: PeriodoPasaje | null;
  dias_pasaje: DiaSemanaPasaje[] | null;
  multiplicar_por_dias: boolean;
  monto_base: number;
  factor_periodo: number;
  monto_a_entregar: number;
  monto_entregado: number | null;
  moneda: Moneda;
  detalle: string | null;
  estado_solicitud: string;
  estado_pasaje: EstadoPasajeModulo;
  entregado_por_nombre: string | null;
  entregado_en: string | null;
  en_historial_pasaje: boolean;
  creada: string;
};

export type FondoPasajeResumen = {
  id: string;
  numero: number;
  fecha: string;
  solicitadoPorId: string;
  solicitadoPorNombre: string;
  origen: "caja" | "banco";
  cajaId: string | null;
  cajaNombre: string | null;
  cuentaBancariaId: string | null;
  bancoNombre: string | null;
  moneda: Moneda;
  monto: string;
  utilizado: string;
  estado: EstadoFondoPasaje;
  desglose: DesgloseDenominacion[];
  cajaDesglose: DesgloseDenominacion[];
  cajaSaldoActual: string | null;
  creadoEn: string;
};

export type OpcionCajaFondo = {
  id: string;
  codigo: string;
  nombre: string;
  moneda: Moneda;
  saldoActual: string;
};

export type OpcionBancoFondo = {
  id: string;
  nombre: string;
  banco: string;
  moneda: Moneda;
  saldoActual: string;
};

type FilaPasajeCruda = {
  id: string;
  folio: number;
  solicitante_id: string | null;
  solicitante: string | null;
  lugar_pasaje_id: string | null;
  lugar_pasaje: string | null;
  lugar_pasaje_otro: boolean;
  motivo_pasaje: string | null;
  periodo_pasaje: PeriodoPasaje | null;
  dias_pasaje: DiaSemanaPasaje[] | null;
  multiplicar_por_dias: boolean;
  monto_base: number | null;
  monto_entregado: number | null;
  moneda: Moneda;
  detalle: string | null;
  estado_solicitud: string;
  entregado_por_nombre: string | null;
  entregado_en: string | null;
  en_historial_pasaje: boolean;
  creada: string;
};

type FilaFondoCruda = {
  id: string;
  numero: number;
  fecha: string;
  solicitado_por: string;
  solicitado_por_nombre: string;
  origen: "caja" | "banco";
  caja_id: string | null;
  caja_nombre: string | null;
  cuenta_bancaria_id: string | null;
  banco_nombre: string | null;
  moneda: Moneda;
  monto: string;
  utilizado: string;
  estado: EstadoFondoPasaje;
  desglose: DesgloseDenominacion[] | null;
  caja_desglose: DesgloseDenominacion[] | null;
  caja_saldo_actual: string | null;
  creado_en: string;
};

const SELECT_PASAJE = `
  SELECT s.id,
         s.folio::int AS folio,
         s.solicitante_id,
         so.nombre AS solicitante,
         s.lugar_pasaje_id,
         lp.nombre AS lugar_pasaje,
         COALESCE(s.lugar_pasaje_otro, FALSE) AS lugar_pasaje_otro,
         s.motivo_pasaje,
         s.periodo_pasaje,
         s.dias_pasaje,
         COALESCE(lp.multiplicar_por_dias, TRUE) AS multiplicar_por_dias,
         s.monto::float8 AS monto_base,
         s.monto_entregado::float8 AS monto_entregado,
         COALESCE(s.moneda, 'DOP') AS moneda,
         s.detalle,
         s.estado AS estado_solicitud,
         ue.nombre AS entregado_por_nombre,
         s.entregado_en::text AS entregado_en,
         COALESCE(s.en_historial_pasaje, FALSE) AS en_historial_pasaje,
         s.created_at::text AS creada
    FROM public.solicitud s
    LEFT JOIN public.usuario so       ON so.id = s.solicitante_id
    LEFT JOIN public.lugar_pasaje lp  ON lp.id = s.lugar_pasaje_id
    LEFT JOIN public.usuario ue       ON ue.id = s.entregado_por
`;

const SELECT_FONDO = `
  SELECT f.id,
         f.numero::int AS numero,
         to_char(f.fecha, 'YYYY-MM-DD') AS fecha,
         f.solicitado_por,
         u.nombre AS solicitado_por_nombre,
         f.origen,
         f.caja_id,
         cj.nombre AS caja_nombre,
         f.cuenta_bancaria_id,
         cb.nombre AS banco_nombre,
         f.moneda,
         f.monto::text AS monto,
         f.utilizado::text AS utilizado,
         f.estado,
         COALESCE((
           SELECT json_agg(
                    json_build_object(
                      'denominacion', d.denominacion::float8,
                      'tipo', d.tipo,
                      'cantidad', d.cantidad::int
                    ) ORDER BY d.denominacion DESC
                  )
             FROM contabilidad.fondo_pasaje_desglose d
            WHERE d.fondo_pasaje_id = f.id
         ), '[]'::json) AS desglose,
         COALESCE((
           SELECT json_agg(
                    json_build_object(
                      'denominacion', cd.denominacion::float8,
                      'tipo', cd.tipo,
                      'cantidad', cd.cantidad::int
                    ) ORDER BY cd.denominacion DESC
                  )
             FROM contabilidad.caja_desglose cd
            WHERE cd.caja_id = f.caja_id
         ), '[]'::json) AS caja_desglose,
         cj.saldo_actual::text AS caja_saldo_actual,
         f.creado_en::text AS creado_en
    FROM contabilidad.fondo_pasaje f
    JOIN public.usuario u ON u.id = f.solicitado_por
    LEFT JOIN contabilidad.caja cj ON cj.id = f.caja_id
    LEFT JOIN contabilidad.cuenta_bancaria cb ON cb.id = f.cuenta_bancaria_id
`;

function mapearFilaPasaje(fila: FilaPasajeCruda): FilaSolicitudPasaje {
  const dias = Array.isArray(fila.dias_pasaje) ? fila.dias_pasaje : null;
  const base = Number(fila.monto_base ?? 0);
  const { factor, total } = calcularPasajePorPeriodo(
    base,
    fila.periodo_pasaje,
    dias,
    fila.multiplicar_por_dias,
  );
  const lugarVisible = fila.lugar_pasaje_otro
    ? "Otro"
    : (fila.lugar_pasaje ?? "-");
  const motivoVisible = fila.lugar_pasaje_otro
    ? (fila.motivo_pasaje?.trim() || "Otro")
    : "Pasaje";

  return {
    id: fila.id,
    folio: fila.folio,
    solicitante_id: fila.solicitante_id,
    solicitante: fila.solicitante,
    lugar_pasaje_id: fila.lugar_pasaje_id,
    lugar_pasaje: fila.lugar_pasaje,
    lugar_pasaje_otro: fila.lugar_pasaje_otro,
    lugar_visible: lugarVisible,
    motivo_pasaje: fila.motivo_pasaje,
    motivo_visible: motivoVisible,
    periodo_pasaje: fila.periodo_pasaje,
    dias_pasaje: dias,
    multiplicar_por_dias: fila.multiplicar_por_dias,
    monto_base: base,
    factor_periodo: factor,
    monto_a_entregar: total,
    monto_entregado: fila.monto_entregado,
    moneda: fila.moneda,
    detalle: fila.detalle,
    estado_solicitud: fila.estado_solicitud,
    estado_pasaje: fila.estado_solicitud === "entregado" ? "entregado" : "pendiente",
    entregado_por_nombre: fila.entregado_por_nombre,
    entregado_en: fila.entregado_en,
    en_historial_pasaje: fila.en_historial_pasaje,
    creada: fila.creada,
  };
}

function mapearFondo(f: FilaFondoCruda): FondoPasajeResumen {
  return {
    id: f.id,
    numero: f.numero,
    fecha: f.fecha,
    solicitadoPorId: f.solicitado_por,
    solicitadoPorNombre: f.solicitado_por_nombre,
    origen: f.origen,
    cajaId: f.caja_id,
    cajaNombre: f.caja_nombre,
    cuentaBancariaId: f.cuenta_bancaria_id,
    bancoNombre: f.banco_nombre,
    moneda: f.moneda,
    monto: f.monto,
    utilizado: f.utilizado,
    estado: f.estado,
    desglose: Array.isArray(f.desglose) ? f.desglose : [],
    cajaDesglose: Array.isArray(f.caja_desglose) ? f.caja_desglose : [],
    cajaSaldoActual: f.caja_saldo_actual,
    creadoEn: f.creado_en,
  };
}

/**
 * Solicitudes activas e historial del módulo Contabilidad > Pasaje.
 *
 * Al entregarse, el registro permanece en `solicitudes` con estado `entregado`
 * (`en_historial_pasaje = FALSE`) y pasa a `historial` al cerrar el fondo.
 */
export async function listarSolicitudesPasaje(): Promise<{
  solicitudes: FilaSolicitudPasaje[];
  historial: FilaSolicitudPasaje[];
}> {
  const [activas, archivadas] = await Promise.all([
    consultar<FilaPasajeCruda>(
      `${SELECT_PASAJE}
        WHERE s.tipo = 'PASAJE'
          AND s.estado NOT IN ('cancelada', 'rechazada')
          AND COALESCE(s.en_historial_pasaje, FALSE) = FALSE
        ORDER BY s.created_at DESC
        LIMIT 200`,
    ),
    consultar<FilaPasajeCruda>(
      `${SELECT_PASAJE}
        WHERE s.tipo = 'PASAJE'
          AND COALESCE(s.en_historial_pasaje, FALSE) = TRUE
        ORDER BY COALESCE(s.entregado_en, s.updated_at) DESC
        LIMIT 200`,
    ),
  ]);

  return {
    solicitudes: activas.map(mapearFilaPasaje),
    historial: archivadas.map(mapearFilaPasaje),
  };
}

/** Todos los fondos de pasaje (para la ventana «Ver fondos» y estado del fondo activo). */
export async function listarFondosPasaje(): Promise<FondoPasajeResumen[]> {
  const filas = await consultar<FilaFondoCruda>(
    `${SELECT_FONDO}
      ORDER BY (f.estado = 'en_fondo') DESC,
               (f.estado = 'solicitado') DESC,
               f.fecha DESC,
               f.numero DESC
      LIMIT 200`,
  );
  return filas.map(mapearFondo);
}

/**
 * Solicitudes de fondo pendientes de aprobación («Solicitado») para el botón
 * «Solicitudes» dentro de Caja. Si se indica `cajaId`, devuelve las dirigidas
 * a esa caja más las de origen Banco (para que también puedan aprobarse allí).
 */
export async function listarSolicitudesFondoPendientes(
  cajaId?: string,
): Promise<FondoPasajeResumen[]> {
  const filas = cajaId && esUuid(cajaId)
    ? await consultar<FilaFondoCruda>(
        `${SELECT_FONDO}
          WHERE f.estado = 'solicitado'
            AND (f.caja_id = $1 OR f.origen = 'banco')
          ORDER BY f.fecha ASC, f.numero ASC
          LIMIT 100`,
        [cajaId],
      )
    : await consultar<FilaFondoCruda>(
        `${SELECT_FONDO}
          WHERE f.estado = 'solicitado'
          ORDER BY f.fecha ASC, f.numero ASC
          LIMIT 100`,
      );
  return filas.map(mapearFondo);
}

/** Cajas Generales activas/abiertas y cuentas bancarias activas para «Solicitar fondo» y cierre. */
export async function opcionesOrigenFondoPasaje(): Promise<{
  cajas: OpcionCajaFondo[];
  bancos: OpcionBancoFondo[];
}> {
  const [cajas, bancos] = await Promise.all([
    consultar<{
      id: string;
      codigo: string;
      nombre: string;
      moneda: Moneda;
      saldo_actual: string;
    }>(
      `SELECT c.id, c.codigo, c.nombre, c.moneda, c.saldo_actual::text AS saldo_actual
         FROM contabilidad.caja c
        WHERE c.eliminada_en IS NULL
          AND c.estado = 'activa'
          AND c.tipo = 'caja'
          AND COALESCE(c.abierta, true) = true
        ORDER BY c.nombre ASC`,
    ),
    consultar<{
      id: string;
      nombre: string;
      banco: string;
      moneda: Moneda;
      saldo: string;
    }>(
      `SELECT cb.id, cb.nombre, b.nombre AS banco, cb.moneda,
              (cb.saldo_inicial + COALESCE((
                SELECT sum(m.importe) FROM contabilidad.movimiento_bancario m
                 WHERE m.cuenta_id = cb.id AND m.estado = 'vigente'
              ), 0))::text AS saldo
         FROM contabilidad.cuenta_bancaria cb
         JOIN contabilidad.banco b ON b.id = cb.banco_id
        WHERE cb.estado = 'activa'
        ORDER BY b.nombre ASC, cb.nombre ASC`,
    ),
  ]);

  return {
    cajas: cajas.map((c) => ({
      id: c.id,
      codigo: c.codigo,
      nombre: c.nombre,
      moneda: c.moneda,
      saldoActual: c.saldo_actual,
    })),
    bancos: bancos.map((b) => ({
      id: b.id,
      nombre: b.nombre,
      banco: b.banco,
      moneda: b.moneda,
      saldoActual: b.saldo,
    })),
  };
}

/** Datos completos de una entrega de pasaje para generar su comprobante PDF imprimible. */
export async function obtenerPasajeParaPdf(
  id: string,
): Promise<FilaSolicitudPasaje | null> {
  await requerirPermiso("contabilidad.leer");
  if (!esUuid(id)) return null;

  const fila = await consultarUna<FilaPasajeCruda>(
    `${SELECT_PASAJE}
      WHERE s.id = $1
        AND s.tipo = 'PASAJE'`,
    [id],
  );
  return fila ? mapearFilaPasaje(fila) : null;
}

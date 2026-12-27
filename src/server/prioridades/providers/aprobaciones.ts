import { UMBRAL_CAJA_BAJA } from "@/lib/contabilidad/cajas";
import { consultar, consultarUna } from "@/lib/db";
import { usuarioTienePermiso, type Permiso } from "@/lib/rbac";
import { otrosConPermiso } from "@/server/contabilidad/sesion";

import type { ItemCrudo, Proveedor } from "../tipos";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/**
 * Lo que otra persona ya hizo y espera un sí: facturas, órdenes de compra, rendiciones y evidencias del servicio; y el
 * trabajo contable de cada mes (reponer cajas chicas, conciliar y cerrar). Cada consulta pide el MISMO permiso que la
 * acción que lo resuelve: a quien no puede hacerlo no se le pone en su lista.
 *
 * Va aparte de `contabilidad.ts` porque las evidencias y las rendiciones también las atiende quien no lleva los libros.
 */
export const proveedorAprobaciones: Proveedor = {
  nombre: "aprobaciones",
  tipos: ["factura_por_aprobar", "orden_compra_por_aprobar", "rendicion_por_revisar", "evidencia_servicio_por_revisar", "caja_chica_baja", "conciliacion_pendiente", "cierre_mes_pendiente"],
  async getItems({ usuario, hoy }) {
    const puede = (p: Permiso) => usuarioTienePermiso(usuario, p);
    /** «Quien registra no aprueba»: lo propio solo sale si nadie más puede aprobarlo. */
    const ajenoA = async (p: Permiso) => ((await otrosConPermiso(usuario.id, p)) > 0 ? usuario.id : null);

    return (
      await Promise.all([
        puede("contabilidad.aprobar") ? ajenoA("contabilidad.aprobar").then((yo) => Promise.all([facturas(yo), ordenes(yo)]).then((l) => l.flat())) : [],
        puede("rendicion.revisar") ? ajenoA("rendicion.revisar").then(rendiciones) : [],
        puede("operaciones.escribir") ? evidencias() : [],
        puede("contabilidad.registrar") ? cajasBajas() : [],
        puede("contabilidad.conciliar") ? conciliaciones() : [],
        puede("contabilidad.cerrar_periodo") ? mesesSinCerrar(hoy) : [],
      ])
    ).flat();
  },
};

async function facturas(yo: string | null): Promise<ItemCrudo[]> {
  const filas = await consultar<{ id: string; numero: string; proveedor: string; concepto: string; creado: string }>(
    `SELECT f.id, f.numero::text, p.nombre AS proveedor, f.concepto, f.creado_en::text AS creado
       FROM contabilidad.factura_proveedor f JOIN contabilidad.proveedor p ON p.id = f.proveedor_id
      WHERE f.estado = 'borrador' AND f.creado_por IS DISTINCT FROM $1::uuid
      ORDER BY f.creado_en LIMIT 50`,
    [yo],
  );

  return filas.map((f) => ({
    id: `factura_por_aprobar:${f.id}`,
    tipo: "factura_por_aprobar",
    titulo: `Aprobar la factura de ${f.proveedor}`,
    contexto: `FP-${f.numero} · ${f.concepto}`,
    modulo: "contabilidad",
    href: `/contabilidad/facturas/${f.id}`,
    creadoEn: new Date(f.creado),
    bloquea: true,
    accion: { label: "Revisar", kind: "link" },
  }));
}

async function ordenes(yo: string | null): Promise<ItemCrudo[]> {
  const filas = await consultar<{ id: string; numero: string; justificacion: string | null; pide: string; creado: string }>(
    `SELECT o.id, o.numero::text, o.justificacion, u.nombre AS pide, o.creado_en::text AS creado
       FROM contabilidad.orden_compra o JOIN public.usuario u ON u.id = o.creado_por
      WHERE o.estado = 'pendiente_aprobacion' AND o.creado_por IS DISTINCT FROM $1::uuid
      ORDER BY o.creado_en LIMIT 50`,
    [yo],
  );

  return filas.map((o) => ({
    id: `orden_compra_por_aprobar:${o.id}`,
    tipo: "orden_compra_por_aprobar",
    titulo: `Aprobar la orden de compra OC-${o.numero}`,
    contexto: [o.pide, o.justificacion].filter(Boolean).join(" · "),
    modulo: "contabilidad",
    href: "/contabilidad/ordenes-compra",
    creadoEn: new Date(o.creado),
    bloquea: true,
    accion: { label: "Revisar", kind: "link" },
  }));
}

async function rendiciones(yo: string | null): Promise<ItemCrudo[]> {
  const filas = await consultar<{ id: string; codigo: string; persona: string; concepto: string; creado: string }>(
    `SELECT r.id, r.codigo, u.nombre AS persona, r.concepto, r.created_at::text AS creado
       FROM public.rendicion_gasto r JOIN public.usuario u ON u.id = r.empleado_id
      WHERE r.estado IN ('enviada', 'en_revision') AND r.empleado_id IS DISTINCT FROM $1::uuid
      ORDER BY r.created_at LIMIT 50`,
    [yo],
  );

  // Sin monto: también la revisa administración, y las cifras son de contabilidad.
  return filas.map((r) => ({
    id: `rendicion_por_revisar:${r.id}`,
    tipo: "rendicion_por_revisar",
    titulo: `Revisar el gasto rendido por ${r.persona}`,
    contexto: `${r.codigo} · ${r.concepto}`,
    modulo: "contabilidad",
    href: "/operaciones/rendiciones",
    creadoEn: new Date(r.creado),
    bloquea: true,
    accion: { label: "Revisar", kind: "link" },
  }));
}

/** Una línea por mes, no por estudiante: se revisan juntas en la planilla. Solo cuenta la última que subió cada quien. */
async function evidencias(): Promise<ItemCrudo[]> {
  const filas = await consultar<{ mes: string; n: number; creado: string }>(
    `SELECT mes, count(*)::int AS n, min(creado_en)::text AS creado
       FROM (SELECT DISTINCT ON (estudiante_id, mes) mes, estado, creado_en
               FROM evidencia_servicio ORDER BY estudiante_id, mes, creado_en DESC) ultima
      WHERE estado = 'pendiente' GROUP BY mes ORDER BY mes`,
  );

  return filas.map((f) => ({
    id: `evidencia_servicio_por_revisar:${f.mes}`,
    tipo: "evidencia_servicio_por_revisar",
    titulo: f.n === 1 ? "Revisar una evidencia de servicio" : `Revisar ${f.n} evidencias de servicio`,
    contexto: `Servicio de ${nombreDelMes(f.mes)}`,
    modulo: "servicios",
    href: `/operaciones/servicios-mensuales?mes=${f.mes}`,
    creadoEn: new Date(f.creado),
    bloquea: true,
    cantidad: f.n,
    accion: { label: "Revisar", kind: "link" },
  }));
}

async function cajasBajas(): Promise<ItemCrudo[]> {
  const filas = await consultar<{ id: string; nombre: string }>(
    `SELECT id, nombre FROM contabilidad.caja
      WHERE tipo = 'caja_chica' AND estado = 'activa' AND eliminada_en IS NULL AND fondo_fijo > 0 AND saldo_actual < fondo_fijo * $1
      ORDER BY nombre`,
    [UMBRAL_CAJA_BAJA],
  );

  return filas.map((c) => ({
    id: `caja_chica_baja:${c.id}`,
    tipo: "caja_chica_baja",
    titulo: `Reponer ${c.nombre}`,
    contexto: `Le queda menos del ${UMBRAL_CAJA_BAJA * 100} % de su fondo`,
    modulo: "contabilidad",
    href: `/contabilidad/cajas/${c.id}`,
    accion: { label: "Ver caja", kind: "link" },
  }));
}

async function conciliaciones(): Promise<ItemCrudo[]> {
  const filas = await consultar<{ id: string; cuenta_id: string; cuenta: string; hasta: string; creado: string }>(
    `SELECT c.id, c.cuenta_id, b.nombre AS cuenta, to_char(c.hasta, 'DD/MM/YYYY') AS hasta, c.creado_en::text AS creado
       FROM contabilidad.conciliacion c JOIN contabilidad.cuenta_bancaria b ON b.id = c.cuenta_id
      WHERE c.estado = 'abierta' ORDER BY c.hasta LIMIT 20`,
  );

  return filas.map((c) => ({
    id: `conciliacion_pendiente:${c.id}`,
    tipo: "conciliacion_pendiente",
    titulo: `Terminar de conciliar ${c.cuenta}`,
    contexto: `Hasta el ${c.hasta}`,
    modulo: "contabilidad",
    href: `/contabilidad/bancos/${c.cuenta_id}`,
    creadoEn: new Date(c.creado),
    accion: { label: "Conciliar", kind: "link" },
  }));
}

/** El mes más viejo sin cerrar que tuvo movimiento, y cuántos van detrás. El mes en curso todavía no toca. */
async function mesesSinCerrar(hoy: string): Promise<ItemCrudo[]> {
  const f = await consultarUna<{ id: string; mes: string; n: number }>(
    `SELECT p.id, p.anio || '-' || lpad(p.mes::text, 2, '0') AS mes, count(*) OVER ()::int AS n
       FROM contabilidad.periodo_contable p
      WHERE p.estado = 'abierto' AND make_date(p.anio, p.mes, 1) < date_trunc('month', $1::date)
        AND EXISTS (SELECT 1 FROM contabilidad.asiento a WHERE a.periodo_id = p.id AND NOT a.anulado)
      ORDER BY p.anio, p.mes LIMIT 1`,
    [hoy],
  );
  if (!f) return [];

  const [anio, mes] = f.mes.split("-").map(Number);

  return [{
    id: `cierre_mes_pendiente:${f.id}`,
    tipo: "cierre_mes_pendiente",
    titulo: `Cerrar ${nombreDelMes(f.mes)}`,
    contexto: f.n === 1 ? "Mes contable abierto" : `Y ${f.n - 1} más sin cerrar`,
    modulo: "contabilidad",
    href: "/contabilidad/cierre",
    creadoEn: new Date(Date.UTC(anio, mes, 1, 12)),
    cantidad: f.n,
    accion: { label: "Ver cierre", kind: "link" },
  }];
}

const nombreDelMes = (clave: string) => `${MESES[Number(clave.slice(5)) - 1]} de ${clave.slice(0, 4)}`;

import { claveDia, fechaDdMmYyyy } from "@/lib/fechas";
import { ETIQUETA_ROL_ES } from "@/server/exportar/etiquetas";
import { equiposFuera, inventarioPorCategoria, inventarioPorCustodio, inventarioPorUbicacion, resumenInventario, type GrupoInventario } from "@/server/reportes/inventario";
import { resumenSolicitudes, solicitudesEnEspera, solicitudesPorEstado, solicitudesPorRol, solicitudesPorTipo } from "@/server/reportes/solicitudes";

import mensajes from "../../../../messages/es.json";
import type { Bloque, Celda, Documento } from "../documento";

/** Solicitudes e Inventario sin pantalla, para el envío por correo: las mismas consultas que sus páginas. */
const tabla = (titulo: string, columnas: string[], filas: Celda[][], numeros: number): Bloque[] => [
  { tipo: "seccion", titulo },
  { tipo: "tabla", nombreHoja: titulo.slice(0, 31), columnas, alinear: columnas.map((_, i) => (i >= columnas.length - numeros ? "r" : "l")), filas },
];
const { type: TIPO, status: ESTADO } = mensajes.requests;
const { categorias: CATEGORIA, estados: ESTADO_ACTIVO } = mensajes.admin.inventario;

function haceDias(hoy: string, n: number): string {
  const d = new Date(`${hoy}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);

  return d.toISOString().slice(0, 10);
}

/** Los últimos 30 días y no el mes en curso: el envío mensual sale el día 1 y llegaría vacío. */
export async function documentoReporteSolicitudes(): Promise<Documento> {
  const hoy = claveDia();
  const p = { desde: haceDias(hoy, 30), hasta: haceDias(hoy, -1) };
  const [r, tipos, estados, roles, espera] = await Promise.all([resumenSolicitudes(p), solicitudesPorTipo(p), solicitudesPorEstado(p), solicitudesPorRol(p), solicitudesEnEspera()]);

  return {
    titulo: "Reporte de solicitudes",
    subtitulo: "Últimos 30 días",
    horizontal: true,
    nombreArchivo: "reporte-solicitudes",
    bloques: [
      { tipo: "datos", filas: [["Recibidas", r.recibidas], ["Abiertas", r.abiertas], ["Rechazadas", r.rechazadas], ["Canceladas", r.canceladas], ["Días en resolverse (promedio)", r.dias ?? "—"], ["Esperando hoy, de cualquier fecha", espera.length]] },
      ...tabla("Por tipo", ["Tipo", "Recibidas", "Abiertas", "Rechazadas", "Días en resolverse"], tipos.map((x) => [TIPO[x.tipo], x.recibidas, x.abiertas, x.rechazadas, x.dias ?? "—"]), 4),
      ...tabla("Por estado", ["Estado", "Cantidad"], estados.map((x) => [ESTADO[x.estado], x.total]), 1),
      ...tabla("Quién pide", ["Rol", "Cantidad"], roles.map((x) => [x.rol ? ETIQUETA_ROL_ES(x.rol) : "Sin cuenta", x.total]), 1),
      ...tabla("Esperando respuesta hoy", ["Folio", "Solicitud", "Quién pide", "Tipo", "Estado", "La tiene", "Días"], espera.map((s) => [`#${s.folio}`, s.titulo, s.pide ?? "Sin cuenta", TIPO[s.tipo], ESTADO[s.estado], s.responsable ?? "Nadie todavía", s.dias]), 1),
    ],
  };
}

export async function documentoReporteInventario(): Promise<Documento> {
  const [r, categorias, ubicaciones, custodios, fuera] = await Promise.all([resumenInventario(), inventarioPorCategoria(), inventarioPorUbicacion(), inventarioPorCustodio(), equiposFuera()]);
  const grupo = (titulo: string, primera: string, filas: GrupoInventario[]) => tabla(titulo, [primera, "Equipos", "Valor estimado (RD$)"], filas.map((f) => [f.nombre, f.equipos, f.valor]), 2);

  return {
    titulo: "Reporte de inventario",
    horizontal: true,
    nombreArchivo: "reporte-inventario",
    bloques: [
      { tipo: "datos", filas: [["Equipos", r.equipos], ["Operativos", r.operativos], ["Prestados", r.prestados], ["En mantenimiento", r.mantenimiento], ["Con la devolución vencida", r.vencidos], ["Dados de baja", r.bajas], ["Nunca verificados con QR", r.sinVerificar], ["Valor estimado (RD$)", r.valor]] },
      ...tabla("Equipos fuera", ["Código", "Equipo", "Estado", "Custodio", "Debe volver"], fuera.map((f) => [f.codigo, f.nombre, ESTADO_ACTIVO[f.estado], f.custodio ?? "Sin custodio", f.devolucion ? `${fechaDdMmYyyy(f.devolucion)}${f.vencido ? " · vencida" : ""}` : "Sin fecha"]), 0),
      ...grupo("Por categoría", "Categoría", categorias.map((c) => ({ ...c, nombre: CATEGORIA[c.nombre] }))),
      ...grupo("Por ubicación", "Ubicación", ubicaciones),
      ...grupo("Por custodio", "Custodio", custodios.map((c) => ({ ...c, nombre: c.nombre ?? "Sin custodio" }))),
    ],
  };
}

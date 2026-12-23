import type { IconoDeAccion } from "@/lib/acciones/iconos-de-accion";
import type { TipoEntidad } from "@/lib/acciones/entidades";
import type { Permiso } from "@/lib/rbac";

/**
 * Registro central de acciones por entidad (ronda 4, docs/referencia/acciones-por-entidad.md). Una acción se declara UNA
 * vez y la usan la vista rápida, la barra de acciones del detalle y el menú ⋯; el formulario de cada una vive
 * en `components/acciones/formulario-accion.tsx` y llama a la server action que ya existía.
 *
 * `permiso` solo decide si se OFRECE: la server action vuelve a exigirlo (esconder un botón no es control de
 * acceso). `visible` mira el contexto que trae la vista rápida (p. ej. no se «devuelve» un activo que no está
 * prestado). Solo entran acciones con una server action detrás: lo que no tiene modelo de datos no se finge.
 */

export type IdAccion =
  | "estudiante.requisitos"
  | "estudiante.situacion"
  | "estudiante.patrocinador"
  | "estudiante.sancion"
  | "estudiante.tarea"
  | "activo.prestar"
  | "activo.devolver"
  | "activo.custodio"
  | "activo.mantenimiento"
  | "activo.baja"
  | "activo.tarea"
  | "patrocinador.tarea"
  | "liceo.tarea";

export type ContextoAccion = Record<string, string | boolean | null>;

export type AccionEntidad = {
  id: IdAccion;
  entidad: TipoEntidad;
  icono: IconoDeAccion;
  permiso: Permiso;
  peligro?: boolean;
  visible?: (contexto: ContextoAccion) => boolean;
};

const esBecadoActivo = (c: ContextoAccion) => c.becado === true && c.activo === true;

export const ACCIONES: readonly AccionEntidad[] = [
  { id: "estudiante.requisitos", entidad: "estudiante", icono: "requisitos", permiso: "operaciones.escribir", visible: esBecadoActivo },
  { id: "estudiante.tarea", entidad: "estudiante", icono: "tarea", permiso: "operaciones.escribir" },
  { id: "estudiante.patrocinador", entidad: "estudiante", icono: "patrocinador", permiso: "patrocinadores.escribir", visible: (c) => c.becado === true },
  { id: "estudiante.situacion", entidad: "estudiante", icono: "situacion", permiso: "expedientes.escribir", visible: (c) => c.becado === true },
  { id: "estudiante.sancion", entidad: "estudiante", icono: "sancion", permiso: "expedientes.escribir", visible: (c) => c.becado === true },
  { id: "activo.prestar", entidad: "activo", icono: "prestar", permiso: "inventario.escribir", visible: (c) => c.estado === "operativo" },
  { id: "activo.devolver", entidad: "activo", icono: "devolver", permiso: "inventario.escribir", visible: (c) => c.estado === "prestado" || c.estado === "mantenimiento" },
  { id: "activo.custodio", entidad: "activo", icono: "custodio", permiso: "inventario.escribir", visible: (c) => c.estado !== "baja" },
  { id: "activo.mantenimiento", entidad: "activo", icono: "mantenimiento", permiso: "inventario.escribir", visible: (c) => c.estado === "operativo" },
  { id: "activo.tarea", entidad: "activo", icono: "tarea", permiso: "operaciones.escribir" },
  { id: "activo.baja", entidad: "activo", icono: "baja", permiso: "inventario.eliminar", peligro: true, visible: (c) => c.estado !== "baja" },
  { id: "patrocinador.tarea", entidad: "patrocinador", icono: "tarea", permiso: "operaciones.escribir" },
  { id: "liceo.tarea", entidad: "liceo", icono: "tarea", permiso: "operaciones.escribir" },
];

/** Las acciones de una entidad que esta persona puede hacer ahora, en el orden del registro. */
export function accionesDe(tipo: TipoEntidad, puede: (permiso: Permiso) => boolean, contexto: ContextoAccion): AccionEntidad[] {
  return ACCIONES.filter((a) => a.entidad === tipo && puede(a.permiso) && (a.visible?.(contexto) ?? true));
}

/**
 * La acción primaria según el estado (una por pantalla): la que falta. Un becado al que le falta el servicio
 * o la reunión del mes → registrar los requisitos. Sin patrocinador NO es una urgencia: quien beca es la
 * Fundación, así que «Asignar patrocinador» nunca sube a primaria.
 */
export function accionPrimaria(acciones: readonly AccionEntidad[], contexto: ContextoAccion): AccionEntidad | null {
  const requisitos = acciones.find((a) => a.id === "estudiante.requisitos");

  if (requisitos && ((contexto.servicio === false && !contexto.servicioExcusado) || (contexto.reunion === false && !contexto.reunionExcusada))) return requisitos;
  if (acciones.some((a) => a.id === "activo.devolver")) return acciones.find((a) => a.id === "activo.devolver") ?? null;

  return null;
}

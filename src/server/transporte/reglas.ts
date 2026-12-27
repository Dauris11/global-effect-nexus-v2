import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { sqlEstadoEnFecha } from "@/server/expedientes/estado-en-fecha";

/**
 * Fragmentos de SQL que comparten las consultas del transporte, para que la lista del chofer, la espera de la noche y los
 * avisos cuenten a las mismas personas. Constantes escritas aquí: no llevan valores.
 */

/** La inscripción semanal vale mientras el estudiante (`e`) siga en la Fundación; al salir, deja de contar sin borrarse. */
const FUERA = `('inactivo', 'graduado', 'suspendido', 'retirado')`;
export const SQL_SIGUE_VIAJANDO = `e.estado::text NOT IN ${FUERA}`;

/** Lo mismo, pero el día de un viaje ya hecho: quien viajó y salió después sigue contando en los viajes de entonces. */
export const sqlSeguiaViajando = (estudiante: string, fecha: string) => `${sqlEstadoEnFecha(estudiante, fecha)} NOT IN ${FUERA}`;

/** Lo que el chofer hace en ruta (posición, parada, avería) es siempre sobre un viaje de hoy que sigue abierto. */
export const SQL_VIAJE_DE_HOY_ABIERTO = `v.fecha = ${SQL_HOY_RD} AND v.estado IN ('en_curso', 'averiado')`;

/**
 * Qué inscripción manda (la menor) cuando una persona tiene dos para el mismo viaje: la puntual que hizo alguien con sesión
 * cambia la semanal; la del formulario público no. Su parada se enseña aparte.
 */
export const SQL_ORDEN_PUNTUAL = `CASE WHEN d.via = 'publica' THEN 3 ELSE 1 END`;
export const ORDEN_RECURRENTE = 2;

/**
 * La situación que tenía un estudiante un día: la del último cambio hasta esa fecha; si todos fueron después, la que tenía
 * antes del primero; y sin historial, la de hoy. `estudiante` y `fecha` son columnas de la consulta, no valores, y la
 * del estudiante SIEMPRE con su alias (`e.id`, `$1::uuid`): suelta, Postgres la toma por la del historial y mira el de todos.
 */
export const sqlEstadoEnFecha = (estudiante: string, fecha: string) => `coalesce(
  (SELECT h.estado_nuevo FROM estudiante_etapa h WHERE h.estudiante_id = ${estudiante} AND h.fecha_efectiva <= ${fecha} ORDER BY h.fecha_efectiva DESC, h.id DESC LIMIT 1),
  (SELECT h.estado_anterior FROM estudiante_etapa h WHERE h.estudiante_id = ${estudiante} AND h.fecha_efectiva > ${fecha} ORDER BY h.fecha_efectiva, h.id LIMIT 1),
  (SELECT x.estado FROM estudiante x WHERE x.id = ${estudiante}))::text`;

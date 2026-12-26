/**
 * Dos estudiantes pueden llamarse igual: quién es quién lo dicen la cédula, la matrícula y la carrera, nunca el nombre
 * (decisión del usuario, 26 dic 2026). Son fragmentos de SQL: solo se interpolan alias escritos en el código.
 */

/** El nombre sin diferencias de mayúsculas ni espacios, para comparar texto escrito a mano. */
export const nombreComparable = (expresion: string) => `lower(regexp_replace(btrim(${expresion}), '\\s+', ' ', 'g'))`;

/**
 * El nombre para una lista donde se ELIGE o se reconoce a una persona. Si otro estudiante se llama igual, lleva detrás
 * su matrícula o, si no la tiene, la carrera y las cuatro últimas cifras de la cédula. Si no, el nombre solo.
 *
 * Se compara con TODOS los estudiantes y no con la lista: si la tocaya ya se apuntó y salió de ella, el nombre suelto
 * volvería a no decir cuál de las dos queda.
 */
export const nombreDistinguible = (e: string, nombre = `${e}.nombre`) =>
  `${nombre} || CASE WHEN EXISTS (SELECT 1 FROM public.estudiante h WHERE h.id <> ${e}.id AND ${nombreComparable("h.nombre")} = ${nombreComparable(nombre)})
     THEN coalesce(' · ' || coalesce(nullif(btrim(${e}.matricula), ''),
            nullif(concat_ws(' · ', (SELECT hc.nombre FROM carrera hc WHERE hc.id = ${e}.carrera_id),
                                    '…' || nullif(right(regexp_replace(${e}.cedula::text, '\\D', '', 'g'), 4), '')), '')), '')
     ELSE '' END`;

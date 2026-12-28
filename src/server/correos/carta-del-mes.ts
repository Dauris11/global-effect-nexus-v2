/**
 * La carta de un becado en un mes, igual en la planilla, su expediente, el patrocinador y la pantalla de cartas.
 *
 * Llegar después del día límite solo la marca tardía: cumple lo mismo (decisión de la Fundación, 27 dic 2026). Lo que no
 * cumple es la que nadie ha aprobado todavía, llegara cuando llegara.
 */
export const unirCartaDelMes = (estudiante: string, mes: string): string => `LEFT JOIN LATERAL (
              SELECT bool_or(estado = 'reenviado' AND a_tiempo)     AS ok,
                     bool_or(estado = 'reenviado' AND NOT a_tiempo) AS tarde,
                     bool_or(estado = 'retenido')                   AS rev
                FROM correo_patrocinador
               WHERE estudiante_id = ${estudiante} AND mes = ${mes}) c ON TRUE`;

/** Los casos de un `CASE`, con `c` de `unirCartaDelMes`. */
export const CASOS_CARTA = `WHEN c.ok THEN 'cumplio' WHEN c.tarde THEN 'tardia' WHEN c.rev THEN 'en_revision' ELSE 'no_envio'`;

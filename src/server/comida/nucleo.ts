import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { SQL_HORA_RD, SQL_HOY_RD } from "@/lib/fecha-rd";
import type { FaseComedor } from "@/lib/comedor";
import { parametros } from "@/server/parametros/consultas";
import { faseComedor } from "@/server/comida/consultas";

/**
 * Las reglas del comedor, sin sesión ni permisos: las llaman las acciones de servidor (que sí los
 * comprueban) y la prueba contra la base (`scripts/probar-comida-espera-bd.ts`).
 *
 * El duplicado lo decide `UNIQUE (nombre, fecha)`, no un SELECT previo: entre comprobar y escribir
 * cabe otra petición con el mismo nombre. Fecha y hora explícitas en hora de La Vega: los valores
 * por defecto de la tabla usan la zona de la sesión (UTC).
 */

export type ResultadoInscripcion = "inscrito" | "espera" | "duplicado" | "fuera_de_hora" | "invalido";

export async function inscribirEnBase(
  nombre: string,
  estudianteId: string | null,
  /** Solo para la prueba: forzar la fase en vez de leer la hora. */
  faseForzada?: FaseComedor,
): Promise<ResultadoInscripcion> {
  // Un nombre de una letra no identifica a nadie a la hora de servir.
  if (nombre.length < 3) return "invalido";

  const fase = faseForzada ?? (await faseComedor());

  if (fase === "antes" || fase === "cerrado") return "fuera_de_hora";

  // Antes del cierre entra a la lista; después, a la espera (sin plato asegurado).
  const estado = fase === "abierto" ? "inscrito" : "espera";

  /*
   * Si ya tenía fila y se había quitado (o se la rechazaron), vuelve: antes del cierre a la lista y
   * después a la espera, conservando su hora original (la cifra de cocina no cambia). Si ya estaba
   * inscrito o en espera, no se toca nada: es un duplicado.
   */
  const fila = await consultarUna<{ estado: string }>(
    `INSERT INTO inscripcion_comida (nombre, fecha, hora_inscripcion, estado, estudiante_id)
     VALUES ($1, ${SQL_HOY_RD}, to_char(${SQL_HORA_RD}, 'HH24:MI:SS'), $2, $3)
     ON CONFLICT (nombre, fecha) DO UPDATE
        SET estado = EXCLUDED.estado,
            retirado_en = NULL,
            revisado_por = NULL,
            revisado_en = NULL,
            estudiante_id = coalesce(inscripcion_comida.estudiante_id, EXCLUDED.estudiante_id)
      WHERE inscripcion_comida.estado IN ('retirado', 'rechazado')
     RETURNING estado`,
    [nombre, estado, estudianteId],
  );

  return fila ? (fila.estado as "inscrito" | "espera") : "duplicado";
}

/** Quién puede comer: los becados activos, los mismos que se apuntan solos desde su portal (`requerirBeneficiosBeca`). */
const SQL_CON_ALMUERZO = "e.tipo = 'becado' AND e.estado = 'activo'";

/** La fila de una persona: por su expediente o, si se apuntó en la página pública (sin expediente), por el nombre. */
const SQL_ES_SUYA = `(i.estudiante_id = e.id
   OR (i.estudiante_id IS NULL AND lower(regexp_replace(btrim(i.nombre), '\\s+', ' ', 'g')) = lower(regexp_replace(btrim(e.nombre), '\\s+', ' ', 'g'))))`;

export type EstudianteParaComer = { id: string; nombre: string };

/** Los becados que hoy todavía no están ni en la lista ni en la espera, para que administración los apunte. */
export function estudiantesSinInscribir(): Promise<EstudianteParaComer[]> {
  return consultar<EstudianteParaComer>(
    `SELECT e.id, e.nombre
       FROM estudiante e
      WHERE ${SQL_CON_ALMUERZO}
        AND NOT EXISTS (SELECT 1 FROM inscripcion_comida i
                         WHERE i.fecha = ${SQL_HOY_RD} AND i.estado IN ('inscrito', 'espera') AND ${SQL_ES_SUYA})
      ORDER BY e.nombre`,
  );
}

/** La inscripción viva de un becado HOY (lista o espera), para poder quitarlo sabiendo solo quién es. */
export async function inscripcionDeHoy(estudianteId: string): Promise<string | null> {
  const fila = await consultarUna<{ id: string }>(
    `SELECT i.id FROM estudiante e JOIN inscripcion_comida i ON ${SQL_ES_SUYA}
      WHERE e.id = $1 AND i.fecha = ${SQL_HOY_RD} AND i.estado IN ('inscrito', 'espera') LIMIT 1`,
    [estudianteId],
  );

  return fila?.id ?? null;
}

/**
 * Administración apunta a un becado. Mismas horas que si se apuntara él: antes del cierre a la lista y
 * después a la espera.
 */
export async function inscribirEstudianteEnBase(estudianteId: string, faseForzada?: FaseComedor): Promise<ResultadoInscripcion> {
  const estudiante = await consultarUna<{ nombre: string; fila: string | null; ajena: boolean }>(
    `SELECT e.nombre,
            (SELECT i.nombre FROM inscripcion_comida i WHERE i.fecha = ${SQL_HOY_RD} AND ${SQL_ES_SUYA}
              ORDER BY i.estado IN ('inscrito', 'espera') DESC LIMIT 1) AS fila,
            EXISTS (SELECT 1 FROM inscripcion_comida i
                     WHERE i.fecha = ${SQL_HOY_RD} AND i.nombre = regexp_replace(btrim(e.nombre), '\\s+', ' ', 'g')
                       AND i.estudiante_id <> e.id) AS ajena
       FROM estudiante e
      WHERE e.id = $1 AND ${SQL_CON_ALMUERZO}`,
    [estudianteId],
  );

  if (!estudiante) return "invalido";
  // Dos personas con el mismo nombre comparten `UNIQUE (nombre, fecha)`: apuntar a una no puede revivir la fila de la otra.
  if (estudiante.ajena && !estudiante.fila) return "duplicado";

  // Con el nombre de su fila, si ya tuvo una: escrito distinto en la página pública abriría una segunda.
  return inscribirEnBase(estudiante.fila ?? estudiante.nombre.trim().replace(/\s+/g, " "), estudianteId, faseForzada);
}

/** Administración quita a alguien de la lista o de la espera de HOY. Sale tachado; a quien ya comió no se le quita. */
export async function retirarPorIdEnBase(id: string, faseForzada?: FaseComedor): Promise<"ok" | "no_inscrito" | "fuera_de_hora"> {
  const fase = faseForzada ?? (await faseComedor());

  if (fase === "antes" || fase === "cerrado") return "fuera_de_hora";

  const fila = await consultarUna<{ id: string }>(
    `UPDATE inscripcion_comida
        SET estado = 'retirado', retirado_en = now()
      WHERE id = $1 AND fecha = ${SQL_HOY_RD} AND estado IN ('inscrito', 'espera') AND NOT servido
      RETURNING id`,
    [id],
  );

  return fila ? "ok" : "no_inscrito";
}

/**
 * Quitarse de la lista (o de la espera) de HOY. Se puede hasta la hora del almuerzo. No se borra:
 * en la lista impresa sale tachado, porque la cocina ya contó ese plato.
 */
export async function retirarEnBase(
  nombre: string,
  faseForzada?: FaseComedor,
): Promise<"ok" | "no_inscrito" | "fuera_de_hora"> {
  const fase = faseForzada ?? (await faseComedor());

  if (fase === "antes" || fase === "cerrado") return "fuera_de_hora";

  const fila = await consultarUna<{ id: string }>(
    `UPDATE inscripcion_comida
        SET estado = 'retirado', retirado_en = now()
      WHERE fecha = ${SQL_HOY_RD}
        AND lower(btrim(nombre)) = lower(btrim($1))
        AND estado IN ('inscrito', 'espera')
      RETURNING id`,
    [nombre],
  );

  return fila ? "ok" : "no_inscrito";
}

/**
 * Aprobar o rechazar a alguien de la lista de espera.
 *
 * Aprobar solo si hay cupo: un plato que dejó libre alguien de la lista del cierre y que todavía no
 * se le dio a otro de la espera. Quien se quitó y volvió a pedir plato tampoco come todavía: el suyo
 * sigue libre, y por eso cuenta cualquier estado que no sea `inscrito`. Se bloquean las filas del día (`FOR UPDATE`) para que dos personas
 * aprobando a la vez no repartan el mismo plato dos veces.
 */
export async function revisarEsperaEnBase(
  id: string,
  decision: "inscrito" | "rechazado",
  revisorId: string,
): Promise<"ok" | "sin_cupo" | "ya_revisada"> {
  const p = await parametros();

  return enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<{ fecha: string; estado: string }>(
      `SELECT fecha::text AS fecha, estado FROM inscripcion_comida WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const fila = rows[0];

    if (!fila || fila.estado !== "espera") return "ya_revisada";

    if (decision === "inscrito") {
      const { rows: cupo } = await cliente.query<{ cupos: number }>(
        `SELECT (count(*) FILTER (WHERE estado <> 'inscrito' AND hora_inscripcion::time < $2::time)
               - count(*) FILTER (WHERE estado = 'inscrito' AND hora_inscripcion::time >= $2::time))::int AS cupos
           FROM (SELECT estado, hora_inscripcion FROM inscripcion_comida WHERE fecha = $1::date FOR UPDATE) d`,
        [fila.fecha, p["comedor.cierre"]],
      );

      if ((cupo[0]?.cupos ?? 0) <= 0) return "sin_cupo";
    }

    await cliente.query(
      `UPDATE inscripcion_comida SET estado = $2, revisado_por = $3, revisado_en = now() WHERE id = $1`,
      [id, decision, revisorId],
    );

    return "ok";
  });
}

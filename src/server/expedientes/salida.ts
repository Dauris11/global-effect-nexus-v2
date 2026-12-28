import type { PoolClient } from "pg";

import { registrar } from "@/lib/auditoria";
import { consultar } from "@/lib/db";
import { esSalida } from "@/lib/expedientes";
import { definicionDe, validarParametro } from "@/lib/parametros";
import { notificarUsuario } from "@/server/compartidos/notificaciones";

type Cliente = Pick<PoolClient, "query">;

/**
 * Lo que pasa cuando alguien sale de la Fundación (27 dic 2026): libera su cupo de Global Effect 360, deja de salir en las
 * listas de sus docentes y su patrocinio se cierra o espera la decisión del owner, según la regla de esa situación en
 * Configuración (28 dic 2026: un suspendido espera). Es una regla, no una opción de quien cambia la situación, y vale por cualquier camino. Nada se borra: la beca queda con su fecha de fin y las clases, como retiradas
 * con su asistencia y sus entregas. Lo ya aprobado o reprobado no se toca.
 */
export type Salida = { becas: string[]; patrocinadores: string[]; porDecidir: string[]; clases360: number; materias: number };

/** Qué dice Configuración para esa situación. Se lee en la misma transacción; sin fila, vale lo de `lib/parametros.ts`. */
async function reglaDelPatrocinio(cliente: Cliente, situacion: string): Promise<"cerrar" | "decidir"> {
  const def = definicionDe(`patrocinio.${situacion}`);

  if (!def) return "decidir";
  const { rows } = await cliente.query<{ valor: string }>(`SELECT valor FROM parametro_institucional WHERE clave = $1`, [def.clave]);
  const valor = validarParametro(def, rows[0]?.valor ?? String(def.defecto));

  return valor.ok && valor.valor === "cerrar" ? "cerrar" : "decidir";
}

/** Cierra la beca activa y suelta el espejo `estudiante.patrocinador_id`. Devuelve sus ids: vacío si no había. */
export async function cerrarPatrocinio(cliente: Cliente, estudianteId: string, fecha: string): Promise<{ id: string; patrocinador: string }[]> {
  const { rows } = await cliente.query<{ id: string; patrocinador: string }>(
    // Una beca no puede terminar antes de empezar, aunque la salida se registre con fecha anterior.
    `UPDATE asignacion_beca a SET estado = 'finalizado', fecha_fin = greatest($2::date, a.fecha_inicio)
       FROM patrocinador p
      WHERE p.id = a.patrocinador_id AND a.estudiante_id = $1 AND a.estado = 'activo'
      RETURNING a.id, p.nombre AS patrocinador`,
    [estudianteId, fecha],
  );

  if (rows.length > 0) await cliente.query(`UPDATE estudiante SET patrocinador_id = NULL WHERE id = $1`, [estudianteId]);

  return rows;
}

/**
 * En la misma transacción que cambia la situación. Devuelve `null` si no es una salida. Quien ya estaba fuera no vuelve a
 * soltar clases, y su patrocinio solo se cierra si venía de una situación que esperaba decisión (suspendido → retirado): lo que
 * quedó abierto de antes sigue esperando al owner.
 */
export async function aplicarSalida(cliente: Cliente, estudianteId: string, anterior: string, nuevo: string, fecha: string): Promise<Salida | null> {
  if (!esSalida(nuevo) || anterior === nuevo) return null;

  const yaEstabaFuera = esSalida(anterior);
  const cierra = (await reglaDelPatrocinio(cliente, nuevo)) === "cerrar" && (!yaEstabaFuera || (await reglaDelPatrocinio(cliente, anterior)) === "decidir");
  const becas = cierra ? await cerrarPatrocinio(cliente, estudianteId, fecha) : [];
  const abiertos = cierra
    ? []
    : (
        await cliente.query<{ patrocinador: string }>(
          `SELECT p.nombre AS patrocinador FROM asignacion_beca a JOIN patrocinador p ON p.id = a.patrocinador_id WHERE a.estudiante_id = $1 AND a.estado = 'activo'`,
          [estudianteId],
        )
      ).rows;
  const porDecidir = abiertos.map((b) => b.patrocinador);

  if (yaEstabaFuera) return { becas: becas.map((b) => b.id), patrocinadores: becas.map((b) => b.patrocinador), porDecidir, clases360: 0, materias: 0 };

  const clases = await cliente.query(
    `UPDATE inscripcion_360 SET estado = 'retirada' WHERE estudiante_id = $1 AND estado IN ('prematriculada', 'cursando')`,
    [estudianteId],
  );
  const materias = await cliente.query(`UPDATE inscripcion SET estado = 'retirada', updated_at = now() WHERE estudiante_id = $1 AND estado = 'activa'`, [estudianteId]);

  return { becas: becas.map((b) => b.id), patrocinadores: becas.map((b) => b.patrocinador), porDecidir, clases360: clases.rowCount ?? 0, materias: materias.rowCount ?? 0 };
}

/** Tras guardar: deja constancia y avisa a Administración de cada patrocinio cerrado. A nadie más: ni al patrocinador ni al estudiante. */
export async function anunciarSalida(salida: Salida | null, usuarioId: string, estudianteId: string, nuevo: string): Promise<void> {
  if (!salida) return;

  try {
    for (const beca of salida.becas) {
      await registrar({ usuarioId, accion: "beca.desvinculada", entidad: "asignacion_beca", entidadId: beca, datos: { estudiante: estudianteId, porSituacion: nuevo } });
    }
    if (salida.clases360 + salida.materias > 0) {
      await registrar({
        usuarioId,
        accion: "expediente.clases_liberadas",
        entidad: "estudiante",
        entidadId: estudianteId,
        datos: { clases360: salida.clases360, materias: salida.materias, porSituacion: nuevo },
      });
    }
    const decide = salida.porDecidir.length > 0;

    if (salida.becas.length === 0 && !decide) return;

    // Cerrado: lo saben Administración y los dueños. Por decidir: solo los dueños, que son quienes deciden.
    const [para, ficha] = await Promise.all([
      consultar<{ id: string }>(`SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo AND r.nombre = ANY($1)`, [decide ? ["owner"] : ["admin", "owner"]]),
      consultar<{ nombre: string }>(`SELECT nombre FROM estudiante WHERE id = $1`, [estudianteId]),
    ]);

    for (const u of para) {
      await notificarUsuario({
        usuarioId: u.id,
        titulo: decide ? "Decide un patrocinio" : "Patrocinio cerrado por salida",
        mensaje: decide
          ? `${ficha[0]?.nombre ?? "Un estudiante"} pasó a «${nuevo}» y lo patrocina ${salida.porDecidir.join(", ")}. ¿Se mantiene o se cierra?`
          : `${ficha[0]?.nombre ?? "Un estudiante"} pasó a «${nuevo}»: se cerró su patrocinio de ${salida.patrocinadores.join(", ")}.`,
        tipo: "aviso",
        enlace: decide ? "/patrocinadores/por-decidir" : `/estudiantes/expedientes/${estudianteId}?seccion=followUp`,
      });
    }
  } catch (error) {
    console.error("[expedientes] no se pudo anunciar la salida", error);
  }
}

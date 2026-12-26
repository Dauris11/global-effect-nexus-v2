import { consultar, consultarUna } from "@/lib/db";
import { SQL_HORA_RD, SQL_HOY_RD } from "@/lib/fecha-rd";
import type { FaseComedor } from "@/lib/comedor";
import { nombreDistinguible } from "@/server/estudiantes/homonimos";
import { parametros } from "@/server/parametros/consultas";

/**
 * Lecturas del comedor.
 *
 * El día tiene cuatro fases, con las horas de Configuración › Parámetros:
 *   antes    → todavía no abre (`comedor.apertura`)
 *   abierto  → se inscribe a la lista (hasta `comedor.cierre`, 8:30)
 *   espera   → después del cierre y hasta `comedor.almuerzo`: solo lista de espera, y quitarse
 *   cerrado  → pasada la hora del almuerzo, ya no se toca la lista
 *
 * La hora sale de la BASE (hora de La Vega), no del proceso de Node: así la fase es la misma la
 * despliegue quien la despliegue, y es la misma que usan las acciones al validar.
 *
 * La cifra para cocina es la del cierre: quien se inscribió ANTES de `comedor.cierre`, se haya
 * quitado después o no. Sale de `hora_inscripcion`, que nunca se reescribe.
 */

/** La fase del comedor AHORA. */
export async function faseComedor(): Promise<FaseComedor> {
  const p = await parametros();
  const fila = await consultarUna<{ fase: FaseComedor }>(
    `SELECT CASE
              WHEN ${SQL_HORA_RD} <  $1::time THEN 'antes'
              WHEN ${SQL_HORA_RD} <  $2::time THEN 'abierto'
              WHEN ${SQL_HORA_RD} <  $3::time THEN 'espera'
              ELSE 'cerrado'
            END AS fase`,
    [p["comedor.apertura"], p["comedor.cierre"], p["comedor.almuerzo"]],
  );

  return fila?.fase ?? "cerrado";
}

/** Fase de hoy y cuántos comen (inscritos, sin retirados ni espera). Lo usan la portada y `/comida`. */
export async function estadoComedor(): Promise<{
  abierto: boolean;
  fase: FaseComedor;
  inscritos: number;
}> {
  const [fase, fila] = await Promise.all([
    faseComedor(),
    consultarUna<{ inscritos: number }>(
      `SELECT count(*)::int AS inscritos
         FROM inscripcion_comida
        WHERE fecha = ${SQL_HOY_RD} AND estado = 'inscrito'`,
    ),
  ]);

  return { abierto: fase === "abierto", fase, inscritos: fila?.inscritos ?? 0 };
}

export type EstadoInscripcion = "inscrito" | "espera" | "retirado" | "rechazado";

export type ComensalDelDia = {
  id: string;
  nombre: string;
  hora_inscripcion: string;
  estado: EstadoInscripcion;
  /** La cocina ya le sirvió. */
  servido: boolean;
  /** Se inscribió antes del cierre: cuenta en la cifra que se mandó a cocina. */
  a_tiempo: boolean;
};

/**
 * Los comensales de una fecha, en el orden en que se apuntaron.
 *
 * Por orden de inscripción y no alfabético: la lista se usa para servir, y en la espera ese orden
 * es el turno.
 */
export async function comensalesDelDia(
  /** `YYYY-MM-DD`, o `null` para hoy SEGÚN LA BASE. */
  fecha: string | null,
): Promise<ComensalDelDia[]> {
  const p = await parametros();

  return consultar<ComensalDelDia>(
    `SELECT i.id,
            ${nombreDistinguible("e", "i.nombre")} AS nombre,
            i.hora_inscripcion,
            i.estado,
            i.servido,
            (i.hora_inscripcion::time < $2::time) AS a_tiempo
       FROM inscripcion_comida i LEFT JOIN estudiante e ON e.id = i.estudiante_id
      WHERE i.fecha = coalesce($1::date, ${SQL_HOY_RD})
      ORDER BY i.hora_inscripcion, i.nombre`,
    [fecha, p["comedor.cierre"]],
  );
}

export type ResumenComedor = {
  /** Lo que se mandó a cocina: inscritos antes del cierre, se quitaran (y volvieran a la espera) o no después. */
  para_cocina: number;
  /** Los que comen ahora (estado `inscrito`). */
  comen: number;
  retirados: number;
  en_espera: number;
  /** Platos mandados a cocina que hoy no come nadie: los que dejó la lista del cierre y aún no se dieron a la espera. */
  cupos: number;
  /** Fase de HOY (si la fecha consultada es otra, da igual: la pantalla no ofrece acciones). */
  fase: FaseComedor;
  /** La fecha de hoy según la base, para el selector y la navegación. */
  hoy: string;
};

/**
 * Las cifras del día.
 *
 * `coalesce($1::date, hoy en La Vega)` y no un valor por omisión en TypeScript: «hoy» lo decide la
 * base, igual que la hora de corte.
 */
export async function resumenDelComedor(fecha: string | null): Promise<ResumenComedor> {
  const p = await parametros();
  const [fase, fila] = await Promise.all([
    faseComedor(),
    consultarUna<Omit<ResumenComedor, "fase">>(
      `SELECT count(*) FILTER (WHERE hora_inscripcion::time < $2::time)::int AS para_cocina,
              count(*) FILTER (WHERE estado = 'inscrito')::int AS comen,
              count(*) FILTER (WHERE estado = 'retirado')::int AS retirados,
              count(*) FILTER (WHERE estado = 'espera')::int AS en_espera,
              greatest(0,
                count(*) FILTER (WHERE estado <> 'inscrito' AND hora_inscripcion::time < $2::time)
              - count(*) FILTER (WHERE estado = 'inscrito' AND hora_inscripcion::time >= $2::time))::int AS cupos,
              (SELECT ${SQL_HOY_RD}::text) AS hoy
         FROM inscripcion_comida
        WHERE fecha = coalesce($1::date, ${SQL_HOY_RD})`,
      [fecha, p["comedor.cierre"]],
    ),
  ]);

  return { para_cocina: 0, comen: 0, retirados: 0, en_espera: 0, cupos: 0, hoy: "", ...fila, fase };
}

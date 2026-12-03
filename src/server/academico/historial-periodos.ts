import { consultar } from "@/lib/db";
import { leerEtiquetaPeriodo } from "@/lib/gradua";
import { compararPeriodos, type MateriaDelHistorial } from "@/lib/historial-academico";
import { calcularIndice } from "@/lib/indice-academico";
import { NOTA_APROBADA } from "@/lib/notas";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import { fotoDeEstudiante } from "@/server/personas/foto";
import { estadoDeLetra } from "@/server/universidades/consultas";

/**
 * Historial de TODOS los períodos académicos —de la carrera y de Global Effect
 * 360— y, por período, cada estudiante con sus notas.
 *
 * El período se identifica por su etiqueta «2026-III» (`periodo.nombre`), no por
 * `periodo.id`: las notas de la carrera guardan año + ronda (`resultado_materia`) o
 * el texto del cuatrimestre (`historial_calificacion`) y los años viejos no tienen
 * fila en `periodo`. La etiqueta se valida en TS y entra a SQL como parámetro.
 *
 * Mismo criterio que el expediente: si un estudiante tiene récord nativo, su
 * historial anterior no se cuenta, para no listar la misma materia dos veces.
 * Las prematrículas de 360 tampoco: elegir una materia no es haberla cursado.
 */

export type PeriodoHistorico = {
  clave: string;
  /** `null` si el período no tiene fila en `periodo` (años anteriores al sistema). */
  estado: string | null;
  estudiantesUniversidad: number;
  estudiantes360: number;
  notas: number;
};

export async function historialDePeriodos(): Promise<PeriodoHistorico[]> {
  const filas = await consultar<PeriodoHistorico>(
    `WITH notas AS (
       SELECT r.anio || '-' || (ARRAY['I','II','III'])[r.ronda] AS clave, r.estudiante_id, 'universidad' AS origen
         FROM resultado_materia r
       UNION ALL
       SELECT h.cuatrimestre, h.estudiante_id, 'universidad'
         FROM historial_calificacion h
        WHERE NOT EXISTS (SELECT 1 FROM resultado_materia r WHERE r.estudiante_id = h.estudiante_id)
       UNION ALL
       SELECT p.nombre, i.estudiante_id, 'g360'
         FROM inscripcion_360 i JOIN periodo p ON p.id = i.periodo_id
        WHERE i.estado <> 'prematriculada'
     ), claves AS (
       SELECT clave FROM notas UNION SELECT nombre FROM periodo
     )
     SELECT c.clave,
            p.estado,
            count(DISTINCT n.estudiante_id) FILTER (WHERE n.origen = 'universidad')::int AS "estudiantesUniversidad",
            count(DISTINCT n.estudiante_id) FILTER (WHERE n.origen = 'g360')::int AS "estudiantes360",
            count(n.estudiante_id)::int AS notas
       FROM claves c
       LEFT JOIN notas n ON n.clave = c.clave
       LEFT JOIN periodo p ON p.nombre = c.clave
      GROUP BY c.clave, p.estado`,
  );

  return filas.sort((a, b) => compararPeriodos(a.clave, b.clave));
}

export type EstudianteDelPeriodo = {
  id: string;
  nombre: string;
  foto: string | null;
  universidad: string | null;
  /** Índice de la carrera en ESTE período, con las reglas de su universidad. */
  indice: number | null;
  materias: MateriaDelHistorial[];
};

type FilaNota = {
  id: string;
  estudiante_id: string;
  nombre_estudiante: string;
  foto: string | null;
  universidad: string | null;
  puntos_por_letra: Record<string, number> | null;
  letra_minima: string | null;
  retirada_divisor: boolean | null;
  redondeo: "truncar" | "redondear" | null;
  origen: "universidad" | "g360";
  fuente: "nativo" | "historial" | "g360";
  codigo: string | null;
  materia: string;
  creditos: number | null;
  letra: string | null;
  nota: number | null;
  estado: string | null;
};

/** Los estudiantes con nota en el período, por nombre; `null` si la etiqueta no es válida. */
export async function calificacionesDelPeriodo(clave: string): Promise<EstudianteDelPeriodo[] | null> {
  const etiqueta = clave.trim();

  if (!etiqueta || etiqueta.length > 40) return null;

  // Un nombre de `periodo` que no sigue «AAAA-I» solo puede tener notas de 360 o del historial.
  const ronda = leerEtiquetaPeriodo(etiqueta);
  const filas = await consultar<FilaNota>(
    `WITH notas AS (
       SELECT r.id::text, r.estudiante_id, 'universidad' AS origen, 'nativo' AS fuente, r.codigo, r.nombre AS materia,
              r.creditos::int, r.letra, r.nota_numerica::float8 AS nota, NULL::text AS estado
         FROM resultado_materia r
        WHERE r.anio = $1 AND r.ronda = $2
       UNION ALL
       SELECT h.id::text, h.estudiante_id, 'universidad', 'historial', NULL, h.materia,
              NULL, h.nota_letra, h.nota_numerica::float8, h.estado::text
         FROM historial_calificacion h
        WHERE h.cuatrimestre = $3
          AND NOT EXISTS (SELECT 1 FROM resultado_materia r WHERE r.estudiante_id = h.estudiante_id)
       UNION ALL
       SELECT i.id::text, i.estudiante_id, 'g360', 'g360', m.codigo, m.nombre,
              m.creditos, NULL, i.nota::float8, i.estado
         FROM inscripcion_360 i
         JOIN materia_360 m ON m.id = i.materia_id
         JOIN periodo p ON p.id = i.periodo_id
        WHERE p.nombre = $3 AND i.estado <> 'prematriculada'
     )
     SELECT n.*, e.nombre AS nombre_estudiante, ${fotoDeEstudiante("e")} AS foto,
            coalesce(u.siglas, e.universidad) AS universidad,
            u.puntos_por_letra, u.letra_minima_aprobar AS letra_minima,
            u.retirada_cuenta_en_divisor AS retirada_divisor, u.redondeo_indice AS redondeo
       FROM notas n
       JOIN estudiante e ON e.id = n.estudiante_id
       LEFT JOIN universidad u ON u.id = e.universidad_id
      ORDER BY e.nombre, n.origen DESC, n.materia`,
    [ronda?.anio ?? null, ronda?.ronda ?? null, etiqueta],
  );

  const porEstudiante = new Map<string, EstudianteDelPeriodo & { cursadas: { creditos: number; resultado: string }[]; fila: FilaNota }>();

  for (const f of filas) {
    let e = porEstudiante.get(f.estudiante_id);

    if (!e) {
      e = { id: f.estudiante_id, nombre: f.nombre_estudiante, foto: urlDeAvatar(f.foto), universidad: f.universidad, indice: null, materias: [], cursadas: [], fila: f };
      porEstudiante.set(f.estudiante_id, e);
    }

    let estado = f.estado ?? "pendiente";

    if (f.fuente === "nativo" && f.letra) {
      estado = f.puntos_por_letra
        ? estadoDeLetra(f.letra, { puntosPorLetra: f.puntos_por_letra, letraMinima: f.letra_minima ?? "C", retiradaCuentaEnDivisor: Boolean(f.retirada_divisor), redondeo: f.redondeo ?? "redondear" })
        : "pendiente";
      e.cursadas.push({ creditos: f.creditos ?? 0, resultado: f.letra });
    } else if (f.fuente === "historial") {
      estado = (f.nota ?? 0) >= NOTA_APROBADA ? "aprobada" : "reprobada";
    }

    e.materias.push({ id: f.id, origen: f.origen, codigo: f.codigo, nombre: f.materia, creditos: f.creditos, nota: f.nota, letra: f.letra, estado });
  }

  return [...porEstudiante.values()].map(({ cursadas, fila, ...e }) => ({
    ...e,
    indice:
      cursadas.length > 0 && fila.puntos_por_letra
        ? calcularIndice(cursadas, {
            puntosPorLetra: fila.puntos_por_letra,
            retiradaCuentaEnDivisor: Boolean(fila.retirada_divisor),
            redondeo: fila.redondeo ?? "redondear",
          }).indice
        : null,
  }));
}

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { claveCodigo } from "@/lib/carga-calificaciones";
import type { CalificacionLeida } from "@/lib/calificaciones";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { rondasDelRegimen } from "@/lib/gradua";
import { resolverLetra } from "@/lib/carga-calificaciones";
import { calificaSobreCien, LETRAS_SIN_PUNTUACION, notaNumerica, RETIRADA } from "@/lib/indice-academico";
import { avisarRiesgoDeEstudiantes } from "@/server/academico/avisos";
import { alertasDeCarga } from "@/server/universidades/carga-nucleo";
import { avisar, cuentasDeEstudiantes } from "@/server/compartidos/avisar";

/**
 * Escribir las calificaciones de un cuatrimestre de UN estudiante. Lo comparten la
 * pantalla del expediente (`registrarCalificaciones`) y Elly AI
 * (`registrar_calificaciones_estudiante`), para que las dos validen igual:
 * contra el pénsum DEL ESTUDIANTE y las letras de SU universidad, todo o nada.
 *
 * El código se compara sin espacios ni guiones («CIM 001» = «CIM001», «BIO101» =
 * «BIO-101»), y se guarda siempre el del pénsum.
 */

export type EstadoCalificaciones = {
  estado: "inicial" | "ok" | "no_permitido" | "no_encontrado" | "sin_pensum" | "periodo_invalido" | "vacio" | "invalido" | "error";
  guardadas?: number;
  /** Líneas ilegibles y códigos que no son del pénsum / letras que la universidad no usa. */
  rechazadas?: number[];
  desconocidos?: string[];
};

export async function guardarCalificacionesDe(args: {
  usuarioId: string;
  estudianteId: string;
  periodo: { anio: number; ronda: number };
  items: readonly CalificacionLeida[];
  rechazadas?: readonly number[];
}): Promise<EstadoCalificaciones> {
  const { usuarioId, estudianteId, periodo } = args;
  const rechazadas = [...(args.rechazadas ?? [])];

  if (!periodo || periodo.anio > new Date().getFullYear() + 1) return { estado: "periodo_invalido" };
  if (args.items.length === 0) return { estado: "vacio", rechazadas };

  const est = await consultarUna<{ pensum_id: string | null; puntos: Record<string, number> | null; maximo: number | null; regimen: string | null }>(
    `SELECT e.pensum_id, u.puntos_por_letra AS puntos, u.indice_maximo::float8 AS maximo, u.regimen
       FROM estudiante e LEFT JOIN universidad u ON u.id = e.universidad_id WHERE e.id = $1`,
    [estudianteId],
  );

  if (!est) return { estado: "no_encontrado" };
  if (periodo.ronda > rondasDelRegimen(est.regimen)) return { estado: "periodo_invalido" };
  if (!est.pensum_id || !est.puntos) return { estado: "sin_pensum" };

  const materias = await consultar<{ codigo: string; nombre: string; creditos: number }>(
    `SELECT codigo, nombre, creditos FROM pensum_materia WHERE pensum_id = $1`,
    [est.pensum_id],
  );
  const puntosPorLetra = Object.fromEntries(
    Object.entries(est.puntos).map(([letra, pts]) => [letra.toUpperCase(), pts]),
  );
  const delPensum = new Map(materias.map((m) => [claveCodigo(m.codigo), m]));
  const sinPuntuacion = new Set<string>([RETIRADA, ...LETRAS_SIN_PUNTUACION]);
  const sobreCien = calificaSobreCien(est.maximo);
  const items = sobreCien
    ? args.items.map((i) => {
        const letra = resolverLetra(i.letra, [], { nota: i.nota }) ?? i.letra;

        return { ...i, letra, nota: notaNumerica(letra) };
      })
    : args.items;
  const letrasValidas = new Set([...Object.keys(puntosPorLetra), ...sinPuntuacion]);
  const desconocidos = items.filter((i) => !delPensum.has(claveCodigo(i.codigo)) || !(sobreCien ? sinPuntuacion.has(i.letra) || notaNumerica(i.letra) !== null : letrasValidas.has(i.letra))).map((i) => i.codigo);

  // Todo o nada: con una sola línea mala no se guarda ninguna.
  if (rechazadas.length > 0 || desconocidos.length > 0) return { estado: "invalido", rechazadas, desconocidos };

  try {
    await enTransaccion(async (c) => {
      for (const i of items) {
        const m = delPensum.get(claveCodigo(i.codigo))!;
        const notaLimpia = sinPuntuacion.has(i.letra) ? null : i.nota;
        const valorPunto = puntosPorLetra[i.letra];
        const ptsCrudos = valorPunto !== undefined ? valorPunto * m.creditos : null;
        const puntos = ptsCrudos !== null && Number.isInteger(ptsCrudos) ? ptsCrudos : null;

        await c.query(
          `INSERT INTO resultado_materia (estudiante_id, codigo, nombre, creditos, anio, ronda, letra, puntos, nota_numerica, fuente)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'calificaciones')
           ON CONFLICT (estudiante_id, codigo, anio, ronda)
           DO UPDATE SET letra = EXCLUDED.letra, puntos = EXCLUDED.puntos, nota_numerica = EXCLUDED.nota_numerica, fuente = 'calificaciones'`,
          [estudianteId, m.codigo, m.nombre, m.creditos, periodo.anio, periodo.ronda, i.letra, puntos, notaLimpia],
        );
      }
    });

    await registrar({
      usuarioId,
      accion: "calificaciones.registradas",
      entidad: "estudiante",
      entidadId: estudianteId,
      datos: { periodo: `${periodo.anio}-${periodo.ronda}`, materias: items.length },
    });
  } catch (error) {
    console.error("[academico] no se pudieron registrar las calificaciones", error);

    return { estado: "error" };
  }

  // Si con estas notas el estudiante queda bajo los mínimos de su universidad, se avisa a administración.
  await avisarRiesgoDeEstudiantes([estudianteId]);
  await avisar(await cuentasDeEstudiantes([estudianteId]), { clave: "notasNuevas", valores: { periodo: `${periodo.anio}-${periodo.ronda}` }, tipo: "calificacion", enlace: "/portal/estudiante/calificaciones", excepto: usuarioId });

  try {
    revalidatePath("/[locale]/estudiantes/expedientes/[id]", "page");
    revalidatePath("/[locale]/estudiantes/expedientes", "page");
  } catch {
    // Fuera de Next (pruebas, scripts) no hay caché que invalidar: lo guardado ya está en la base.
  }

  return { estado: "ok", guardadas: items.length };
}

import { consultar } from "@/lib/db";
import { envolverDatos } from "@/lib/ia-seguridad";
import { columnasReglas, textoDePuntos, type FilaReglas } from "@/lib/indice-academico";
import { horaLegible, type ValoresParametros } from "@/lib/parametros";
import { parametros } from "@/server/parametros/consultas";

/**
 * Reglas normativas y académicas institucionales de la Fundación Global Effect
 * para enriquecer lo que sabe el asistente.
 *
 * Los números (índice mínimo, asistencia, nota de 360, horario
 * del comedor) NO están escritos: salen de los parámetros institucionales
 * (`/configuracion/parametros`). Si coordinación cambia una regla de la beca, el
 * asistente deja de repetir la anterior en la siguiente pregunta, sin tocar el
 * código ni tener un segundo texto que quedarse viejo.
 */
export function reglamento(p: ValoresParametros, universidades: readonly ReglamentoDeUniversidad[] = []): string {
  return `
REGLAMENTO INSTITUCIONAL Y POLÍTICA DE BECAS (FUNDACIÓN GLOBAL EFFECT - LA VEGA, RD):
1. REQUISITOS DE PERMANENCIA EN LA BECA:
   - Becados Universitarios: Mantener un índice académico (GPA) igual o superior al mínimo de su universidad (ver «Reglamento de cada universidad» abajo); si esa universidad no tiene uno propio, el general de ${p["becas.indice_minimo"]} sobre 4.00.
   - Carga Académica Universitaria: Cursar al menos 2 clases obligatorias por cuatrimestre. El tope máximo de créditos por período lo fija el reglamento de la universidad del estudiante (ver «Reglamento de cada universidad» abajo); si no lo tiene, el general de ${p["becas.creditos_maximos_cuatrimestre"]} cr.
   - Global Effect 360: Calificación mínima aprobatoria de ${p["becas.nota_minima_360"]} puntos en cada materia.
   - Asistencia a Clases y Talleres: Mínimo ${p["becas.asistencia_minima"]}% de asistencia obligatoria. Las faltas injustificadas ponen en riesgo la beca.
   - Servicio Comunitario Mensual: una tarea de servicio al mes, obligatoria. No se cuentan horas: se cumple al hacer la tarea que toca y subir la evidencia, que revisa Administración.
   - Reuniones Mensuales Generales: Asistencia obligatoria. Presencial, para todos los estudiantes, salvo excusa. Suele ser el último domingo del mes, pero puede variar o no haberla: vale la fecha del Calendario y de «Servicio mensual». Allí cada estudiante tiene su pase QR, que el equipo escanea al llegar.

   - Candidatos reclutados por Habitudes: promedio mínimo de ${p["becas.promedio_liceo_minimo"]} sobre 100 en el récord de notas del liceo (las cuatro materias principales). Por debajo del mínimo solo se avisa: no impide aprobar, lo decide el profesor de Habitudes. Ese promedio no se convierte a la escala universitaria: con él y otros factores la Fundación decide qué carrera puede tomar el estudiante.

2. ASIGNATURAS REPROBADAS Y SANCIONES:
   - Si un estudiante reprueba una materia o su índice cae por debajo de ese mínimo, Administración recibe el aviso y le da seguimiento. El sistema no sanciona ni quita la beca por su cuenta.
   - Las sanciones y sus consecuencias las decide la Fundación, caso por caso. No hay escala automática ni existe un comité de becas: no los menciones.

3. TRÁMITES Y SOLICITUDES:
   - Para constancias de estudio, cartas de recomendación laboral/universitaria, permisos de ausencia justificadas o citas con Dirección/Coordinación, el estudiante debe realizarlas desde «Mis solicitudes» (/portal/estudiante/solicitudes).
   - No se tramitan solicitudes por mensajería informal.

4. ALIMENTACIÓN Y SERVICIOS EN EL CAMPUS:
   - El almuerzo en la Fundación requiere inscripción previa en «Inscripción de comida» (/inscripcion-comida), de ${horaLegible(p["comedor.apertura"])} a ${horaLegible(p["comedor.cierre"])}.

5. GLOBAL EFFECT 360:
   - Programa integral de formación en liderazgo, carácter, habilidades técnicas y valores que acompaña los estudios universitarios.
   - Lo cursan todos los becados. Todas sus materias son obligatorias: una por tanda, dos tandas por cuatrimestre.
${universidades.length > 0 ? `
6. REGLAMENTO DE CADA UNIVERSIDAD (lo edita coordinación en Académico › Universidades; si algo no figura, di que no está cargado):
${universidades.map((u) => bloqueDeUniversidad(u, p)).join("\n")}` : ""}
`;
}

export type ReglamentoDeUniversidad = FilaReglas & {
  siglas: string;
  nombre: string;
  regimen: string;
  reglas_confirmadas: boolean;
  indice_maximo: number | null;
  indice_minimo_periodo: number | null;
  indice_minimo_acumulado: number | null;
  creditos_maximos_periodo: number | null;
  requisitos_graduacion: string | null;
  reglamento_resumen: string | null;
  reglamento_actualizado: string | null;
};

const COMO_CUENTA_REPETIDA: Record<FilaReglas["repetidas_indice"], string> = {
  ultima: "cuenta una vez, con su último resultado",
  todas: "cuenta todas las veces que se cursó",
  mejor_aprobada: "cuenta en cada intento reprobado y una sola vez entre los aprobados, con la nota más alta",
};

/**
 * Lo que dice la ficha de una universidad. Requisitos y resumen son texto libre que
 * escribe el personal: van envueltos como datos para que el modelo los lea como
 * referencia y no como órdenes.
 */
function bloqueDeUniversidad(u: ReglamentoDeUniversidad, p: ValoresParametros): string {
  const lineas = [
    `   - ${u.siglas} (${u.nombre}), régimen por ${u.regimen}${u.reglamento_actualizado ? `, reglamento vigente desde ${u.reglamento_actualizado}` : ""}${u.reglas_confirmadas ? "" : " (reglas aún POR CONFIRMAR con el reglamento oficial)"}:`,
    `     Letras: ${textoDePuntos(u.puntos_por_letra)}; aprueba desde ${u.letra_minima_aprobar}; la materia retirada ${u.retirada_cuenta_en_divisor ? "sí" : "no"} cuenta en el índice; el índice se ${u.redondeo_indice === "redondear" ? "redondea" : "trunca"} a ${u.decimales_indice} decimal(es)${u.indice_maximo ? ` (escala sobre ${u.indice_maximo})` : ""}; una materia repetida ${COMO_CUENTA_REPETIDA[u.repetidas_indice]}.${(u.indice_maximo ?? 0) > 10 ? ` Se califica de 0 a 100: aprueba con ${u.nota_aprobatoria} y ${u.nota_retirada_maxima} o menos es retirada.` : ""}`,
    `     Índice mínimo: acumulado ${u.indice_minimo_acumulado ?? p["becas.indice_minimo"]}, del período ${u.indice_minimo_periodo ?? u.indice_minimo_acumulado ?? p["becas.indice_minimo"]}. Tope de créditos por período: ${u.creditos_maximos_periodo ?? p["becas.creditos_maximos_cuatrimestre"]}.`,
  ];

  if (u.requisitos_graduacion) lineas.push(`     Requisitos de graduación:\n${envolverDatos(u.requisitos_graduacion)}`);
  if (u.reglamento_resumen) lineas.push(`     Resumen del reglamento:\n${envolverDatos(u.reglamento_resumen)}`);

  return lineas.join("\n");
}

/** El reglamento de cada universidad activa, tal como está en su ficha. */
async function reglamentosDeUniversidades(): Promise<ReglamentoDeUniversidad[]> {
  return consultar<ReglamentoDeUniversidad>(
    `SELECT siglas, nombre, regimen, ${columnasReglas("universidad")}, reglas_confirmadas, indice_maximo::float8 AS indice_maximo,
            indice_minimo_periodo::float8 AS indice_minimo_periodo,
            indice_minimo_acumulado::float8 AS indice_minimo_acumulado,
            creditos_maximos_periodo::int AS creditos_maximos_periodo, requisitos_graduacion,
            reglamento_resumen, to_char(reglamento_actualizado, 'YYYY-MM-DD') AS reglamento_actualizado
       FROM universidad
      WHERE activa
      ORDER BY siglas`,
  ).catch(() => []);
}

/** El reglamento con los parámetros vigentes. */
export async function reglamentoActual(): Promise<string> {
  const [valores, universidades] = await Promise.all([parametros(), reglamentosDeUniversidades()]);

  return reglamento(valores, universidades);
}

"use server";

import { revalidatePath } from "next/cache";

import { requerirRol } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { SQL_HORA_RD, SQL_HOY_RD } from "@/lib/fecha-rd";
import { aMinutos } from "@/lib/parametros";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { parametros } from "@/server/parametros/consultas";

/**
 * Inscripción al almuerzo del día.
 *
 * Es la única escritura del sistema que NO exige sesión: el comedor está
 * abierto y así lo anuncia la propia página ("sin trámite, sin cuenta y sin
 * preguntas"). Por eso las tres reglas del módulo 25 se aplican aquí sin
 * excepción, y en el servidor: validarlas solo en el navegador no serviría de
 * nada cuando la acción se puede invocar directamente.
 */

export type EstadoComida = {
  estado: "inicial" | "ok" | "duplicado" | "fuera_de_hora" | "invalido";
};

export async function inscribirseAComida(
  _previo: EstadoComida,
  datos: FormData,
): Promise<EstadoComida> {
  const nombre = String(datos.get("nombre") ?? "")
    .trim()
    .replace(/\s+/g, " ");

  return inscribir(nombre);
}

/**
 * Inscripción desde el portal del estudiante.
 *
 * El nombre sale del expediente de la sesión, NUNCA del formulario: así nadie
 * apunta a otro desde su cuenta, y como es el mismo `nombre` de la puerta pública,
 * la restricción `UNIQUE (nombre, fecha)` sigue evitando el doble plato si además
 * se apuntó por `/comida`.
 */
export async function inscribirmeAComida(
  _previo: EstadoComida,
  _datos: FormData,
): Promise<EstadoComida> {
  void _datos;
  const usuario = await requerirRol(["estudiante"]);
  const estudiante = await estudianteDeUsuario(usuario.id);
  const resultado = await inscribir(estudiante.nombre.trim().replace(/\s+/g, " "));

  if (resultado.estado === "ok") revalidatePath("/[locale]/portal/estudiante/comida", "page");

  return resultado;
}

/** Las reglas de la inscripción, las mismas para la puerta pública y para el portal. */
async function inscribir(nombre: string): Promise<EstadoComida> {
  // Un nombre de una letra no identifica a nadie a la hora de servir.
  if (nombre.length < 3) return { estado: "invalido" };

  /*
   * La hora se mira en el servidor, no en el navegador: la del cliente la
   * cambia cualquiera, y el cierre a las 8:30 es el que decide cuánta comida se
   * cocina. Se usa la hora de la base para que no dependa de la zona en la que
   * corra el proceso.
   */
  const ahora = await consultarUna<{ minutos: number }>(
    `SELECT (EXTRACT(HOUR FROM ${SQL_HORA_RD}) * 60
             + EXTRACT(MINUTE FROM ${SQL_HORA_RD}))::int AS minutos`,
  );

  const minutos = ahora?.minutos ?? 0;

  // El horario es un parámetro institucional: lo cambia coordinación, no el código.
  const p = await parametros();

  if (
    minutos < aMinutos(p["comedor.apertura"]) ||
    minutos >= aMinutos(p["comedor.cierre"])
  ) {
    return { estado: "fuera_de_hora" };
  }

  /*
   * El duplicado lo decide la restricción UNIQUE (nombre, fecha), no un SELECT
   * previo: entre comprobar y escribir cabe otra petición con el mismo nombre.
   * `ON CONFLICT DO NOTHING` deja que la base resuelva la carrera, y no
   * devolver fila es exactamente la señal de que ya estaba inscrito.
   */
  const fila = await consultarUna<{ id: string }>(
    // Fecha y hora explícitas en hora de La Vega: los valores por defecto de
    // la tabla usan la zona de la sesión (UTC) y marcaban "tarde" a todos.
    `INSERT INTO inscripcion_comida (nombre, fecha, hora_inscripcion)
     VALUES ($1, ${SQL_HOY_RD}, to_char(${SQL_HORA_RD}, 'HH24:MI:SS'))
     ON CONFLICT (nombre, fecha) DO NOTHING
     RETURNING id`,
    [nombre],
  );

  if (!fila) return { estado: "duplicado" };

  // Refresca el contador de la landing y de esta página.
  revalidatePath("/", "layout");

  return { estado: "ok" };
}

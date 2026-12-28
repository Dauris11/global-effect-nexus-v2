import { consultarUna } from "@/lib/db";
import { nombreComparable } from "@/server/estudiantes/homonimos";

import type { ClienteSql } from "./cuenta-estudiante";

/**
 * El expediente que ya tiene la persona del papel. Manda la cédula. El nombre solo cuenta si a uno de los dos le falta la
 * cédula: con cédulas distintas son dos personas que se llaman igual, y completar «su» expediente pisaría el de la otra.
 */
export async function buscarDuplicado(cedula: string | null, nombre: string | null): Promise<{ id: string; nombre: string } | null> {
  const digitos = cedula?.replace(/\D/g, "") ?? "";
  const conCedula = digitos.length >= 7;

  if (conCedula) {
    const fila = await consultarUna<{ id: string; nombre: string }>(
      `SELECT id, nombre FROM estudiante WHERE regexp_replace(coalesce(cedula, ''), '\\D', '', 'g') = $1 LIMIT 1`,
      [digitos],
    );

    if (fila) return fila;
  }

  if (!nombre) return null;

  return consultarUna<{ id: string; nombre: string }>(
    `SELECT e.id, e.nombre FROM estudiante e
      WHERE ${nombreComparable("e.nombre")} = ${nombreComparable("$1")}
        AND (NOT $2::boolean OR length(regexp_replace(coalesce(e.cedula, ''), '\\D', '', 'g')) < 7)
      LIMIT 1`,
    [nombre, conCedula],
  );
}

const SOLO_LETRAS_Y_NUMEROS = "[^A-Z0-9]";

/**
 * ¿Otra persona tiene ya este documento, aunque esté escrito con otros guiones o espacios? Se mira dentro de la transacción
 * que guarda. Al editar, `propioId` es la ficha que se guarda: si su documento no cambia, no se frena por uno repetido de antes.
 * No dice de quién es: quien pregunta puede no tener acceso a ese expediente.
 */
export async function cedulaRepetida(cliente: ClienteSql, cedula: string | null, propioId: string | null = null): Promise<boolean> {
  const limpia = (cedula ?? "").toUpperCase().replace(new RegExp(SOLO_LETRAS_Y_NUMEROS, "g"), "");

  if (!limpia) return false;
  const { rows } = await cliente.query(
    `SELECT id::text AS id FROM estudiante WHERE regexp_replace(upper(coalesce(cedula, '')), '${SOLO_LETRAS_Y_NUMEROS}', '', 'g') = $1`,
    [limpia],
  );

  return rows.length > 0 && !rows.some((f) => f.id === propioId);
}

/**
 * ¿Alguien guardó el expediente después de que esta pantalla lo abrió? `version` es su `updated_at` como texto (con los
 * microsegundos que un `Date` perdería). Un envío que no la trae, como el de un expediente en papel, no se compara.
 */
export function cambioDesde(datos: FormData, actual: string | undefined): boolean {
  const vista = String(datos.get("version") ?? "");

  return Boolean(vista && actual && vista !== actual);
}

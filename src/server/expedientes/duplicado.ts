import { consultarUna } from "@/lib/db";
import { nombreComparable } from "@/server/estudiantes/homonimos";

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

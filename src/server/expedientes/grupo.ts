import { parametros } from "@/server/parametros/consultas";

/**
 * ¿Existe ese grupo? Cada grupo es un ciclo de la Academia, así que uno posterior al ciclo en curso (`becas.grupo_actual`,
 * en Configuración) casi siempre es un dedazo: 100 por 10. Vacío vale, y también el que la ficha ya tenía: corregir otro
 * dato no obliga a corregir el grupo.
 */
export async function grupoPermitido(grupo: number | null, anterior: number | null = null): Promise<boolean> {
  if (grupo === null || grupo === anterior) return true;

  return Number.isInteger(grupo) && grupo > 0 && grupo <= Number((await parametros())["becas.grupo_actual"]);
}

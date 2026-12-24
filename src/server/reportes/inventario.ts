import { consultar, consultarUna } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import type { CategoriaActivo } from "@/lib/inventario";

/**
 * Reporte de inventario: la foto de hoy. Los repartos y el valor cuentan solo lo que la Fundación conserva; lo dado de
 * baja tiene su propia cifra y no infla nada.
 */
export type ResumenInventario = { equipos: number; operativos: number; prestados: number; mantenimiento: number; vencidos: number; bajas: number; valor: number; sinVerificar: number };

export async function resumenInventario(): Promise<ResumenInventario> {
  return (await consultarUna<ResumenInventario>(
    `SELECT count(*) FILTER (WHERE a.estado <> 'baja')::int AS equipos,
            count(*) FILTER (WHERE a.estado = 'operativo')::int AS operativos,
            count(*) FILTER (WHERE a.estado = 'prestado')::int AS prestados,
            count(*) FILTER (WHERE a.estado = 'mantenimiento')::int AS mantenimiento,
            count(*) FILTER (WHERE a.estado IN ('prestado', 'mantenimiento') AND a.fecha_devolucion < ${SQL_HOY_RD})::int AS vencidos,
            count(*) FILTER (WHERE a.estado = 'baja')::int AS bajas,
            coalesce(sum(a.valor_estimado) FILTER (WHERE a.estado <> 'baja'), 0)::float AS valor,
            count(*) FILTER (WHERE a.estado <> 'baja' AND NOT EXISTS (
              SELECT 1 FROM inventario_historial h WHERE h.activo_id = a.id AND h.accion = 'auditoria_qr'))::int AS "sinVerificar"
       FROM inventario_activo a`,
  ))!;
}

export type GrupoInventario<T = string> = { nombre: T; equipos: number; valor: number };

async function agrupado<T>(por: "categoria" | "ubicacion" | "custodio"): Promise<GrupoInventario<T>[]> {
  return consultar<GrupoInventario<T>>(
    `SELECT CASE $1::text WHEN 'categoria' THEN a.categoria::text WHEN 'ubicacion' THEN a.ubicacion ELSE u.nombre END AS nombre,
            count(*)::int AS equipos, coalesce(sum(a.valor_estimado), 0)::float AS valor
       FROM inventario_activo a LEFT JOIN usuario u ON u.id = a.responsable_id
      WHERE a.estado <> 'baja' GROUP BY 1 ORDER BY equipos DESC, nombre`,
    [por],
  );
}

export const inventarioPorCategoria = () => agrupado<CategoriaActivo>("categoria");
export const inventarioPorUbicacion = () => agrupado<string>("ubicacion");
/** `nombre` es NULL en lo que no tiene custodio. */
export const inventarioPorCustodio = () => agrupado<string | null>("custodio");

export type EquipoFuera = { id: string; codigo: string; nombre: string; estado: "prestado" | "mantenimiento"; custodio: string | null; devolucion: string | null; vencido: boolean };

/** Lo prestado o en mantenimiento: primero lo que ya debía haber vuelto y al final lo que no tiene fecha. */
export async function equiposFuera(): Promise<EquipoFuera[]> {
  return consultar<EquipoFuera>(
    `SELECT a.id, a.codigo, a.nombre, a.estado, u.nombre AS custodio, a.fecha_devolucion::text AS devolucion,
            coalesce(a.fecha_devolucion < ${SQL_HOY_RD}, false) AS vencido
       FROM inventario_activo a LEFT JOIN usuario u ON u.id = a.responsable_id
      WHERE a.estado IN ('prestado', 'mantenimiento')
      ORDER BY a.fecha_devolucion NULLS LAST, a.codigo`,
  );
}

import { consultar, consultarUna } from "@/lib/db";
import { esUuid, type Moneda } from "@/lib/contabilidad/formato";

export type Opcion = { id: string; nombre: string };
export type OpcionCategoria = Opcion & { tipo: "ingreso" | "egreso" | "ambos" };
export type OpcionCuenta = Opcion & { moneda: Moneda };

export type OpcionesContables = {
  cuentas: OpcionCuenta[];
  categorias: OpcionCategoria[];
  fondos: Opcion[];
  proyectos: Opcion[];
  patrocinadores: Opcion[];
};

/**
 * Catálogos activos compartidos por facturas, cuentas por pagar y
 * herramientas contables (bancos, categorías, fondos, proyectos, patrocinadores).
 */
export async function opcionesContables(): Promise<OpcionesContables> {
  const [cuentas, categorias, fondos, proyectos, patrocinadores] = await Promise.all([
    consultar<OpcionCuenta>(
      `SELECT id, nombre, moneda FROM contabilidad.cuenta_bancaria
        WHERE estado = 'activa' ORDER BY nombre`,
    ),
    consultar<OpcionCategoria>(
      `SELECT id, nombre, tipo FROM contabilidad.categoria
        WHERE activa AND cuenta_id IS NOT NULL ORDER BY tipo, nombre`,
    ),
    consultar<Opcion>(`SELECT id, nombre FROM contabilidad.fondo WHERE activo ORDER BY nombre`),
    consultar<Opcion>(`SELECT id, nombre FROM proyecto ORDER BY nombre`),
    consultar<Opcion>(`SELECT id, nombre FROM patrocinador ORDER BY nombre`),
  ]);
  return { cuentas, categorias, fondos, proyectos, patrocinadores };
}

/** Busca un adjunto contable activo para descarga autenticada. */
export async function adjuntoPorId(
  id: string,
): Promise<{ id: string; ruta: string; nombre: string } | null> {
  if (!esUuid(id)) return null;
  return consultarUna(
    `SELECT id, ruta, nombre FROM contabilidad.recibo_adjunto
      WHERE id = $1 AND activo`,
    [id],
  );
}

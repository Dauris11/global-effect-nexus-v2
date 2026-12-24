import { consultar } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";

import { diaComoFecha, type ItemCrudo, type Proveedor } from "../tipos";

type Fila = { id: string; codigo: string; nombre: string; estado: "prestado" | "mantenimiento"; devolucion: string; custodio: string | null };

/** Exportada para probarla dentro de una transacción que se deshace. */
export const SQL_POR_VOLVER = `
  SELECT a.id, a.codigo, a.nombre, a.estado, a.fecha_devolucion::text AS devolucion, u.nombre AS custodio
    FROM inventario_activo a
    LEFT JOIN usuario u ON u.id = a.responsable_id
   WHERE a.estado IN ('prestado', 'mantenimiento') AND a.fecha_devolucion <= $1::date
   ORDER BY a.fecha_devolucion
   LIMIT 100`;

/** Inventario: los equipos fuera que debían volver hoy o antes. Sin fecha anotada no hay aviso. */
export const proveedorInventario: Proveedor = {
  nombre: "inventario",
  tipos: ["prestamo_vencido", "activo_en_mantenimiento_vencido"],
  async getItems({ usuario, hoy }) {
    // El mismo permiso que exige marcarlo como devuelto: sin él, el aviso no se podría resolver.
    if (!usuarioTienePermiso(usuario, "inventario.escribir")) return [];

    const filas = await consultar<Fila>(SQL_POR_VOLVER, [hoy]);

    return filas.map((f): ItemCrudo => {
      const prestado = f.estado === "prestado";
      const tipo = prestado ? "prestamo_vencido" : "activo_en_mantenimiento_vencido";

      return {
        id: `${tipo}:${f.id}`,
        tipo,
        titulo: prestado ? `Recuperar «${f.nombre}»` : `Recoger «${f.nombre}» del mantenimiento`,
        // Sin `responsableId`: quien lo tiene no es quien atiende el aviso, y ponerlo se lo escondería a administración.
        contexto: [f.codigo, prestado && f.custodio ? `Lo tiene ${f.custodio}` : null].filter(Boolean).join(" · "),
        modulo: "inventario",
        href: `/operaciones/inventario/${f.id}`,
        venceEn: diaComoFecha(f.devolucion),
        entidad: { tipo: "activo", id: f.id },
        accionRegistro: "activo.devolver",
        accion: { label: "Marcar devuelto", kind: "panel" },
      };
    });
  },
};

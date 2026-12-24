import { usuarioTienePermiso } from "@/lib/rbac";
import { obtenerEstadoChofer } from "@/server/transporte/consultas";

import { diaComoFecha, type Proveedor } from "../tipos";

/** Transporte: el viaje que le toca ahora al chofer, el mismo que propone su pantalla. Sin más viajes hoy, nada. */
export const proveedorTransporte: Proveedor = {
  nombre: "transporte",
  tipos: ["viaje_del_turno"],
  async getItems({ usuario, userId, hoy }) {
    if (!usuarioTienePermiso(usuario, "transporte.operar")) return [];

    const { viajeActivo, horarioSugerido } = await obtenerEstadoChofer(userId);
    if (!horarioSugerido) return [];

    return [
      {
        id: `viaje_del_turno:${horarioSugerido.id}:${hoy}`,
        tipo: "viaje_del_turno",
        titulo: viajeActivo ? `Terminar el viaje ${horarioSugerido.nombre}` : `Hacer el viaje ${horarioSugerido.nombre}`,
        contexto: `Sale a las ${horarioSugerido.hora_salida.slice(0, 5)}`,
        modulo: "transporte",
        href: "/portal/chofer",
        // Sin `responsableId` a propósito: administración también tiene el permiso y el viaje no es suyo. Lo ve quien lo atiende.
        venceEn: diaComoFecha(hoy),
        accion: { label: viajeActivo ? "Ver viaje" : "Abrir turno", kind: "link" },
      },
    ];
  },
};

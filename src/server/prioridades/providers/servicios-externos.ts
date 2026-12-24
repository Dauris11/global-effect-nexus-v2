import { usuarioTienePermiso } from "@/lib/rbac";
import { diasEntre } from "@/lib/prioridades/score";
import { DIAS_AVISO_RENOVACION, proximaRenovacion, SERVICIOS_EXTERNOS, type PlanServicio } from "@/lib/servicios-externos";
import { planesDeServicios } from "@/server/servicios/planes";

import mensajes from "../../../../messages/es.json";
import { diaComoFecha, type ItemCrudo, type Proveedor } from "../tipos";

/** Los avisos que tocan `hoy`. Pura, para probarla sin base. */
export function renovacionesPorAvisar(planes: Partial<Record<string, PlanServicio>>, hoy: string): ItemCrudo[] {
  return SERVICIOS_EXTERNOS.flatMap(({ clave }): ItemCrudo[] => {
    const plan = planes[clave];
    const dia = plan && proximaRenovacion(plan.renueva_en, plan.cada, hoy);

    if (!plan || !dia || plan.cada === "ninguna" || diasEntre(hoy, dia) > DIAS_AVISO_RENOVACION[plan.cada]) return [];

    return [
      {
        // Con la fecha: posponer la de este mes no esconde la del que viene.
        id: `renovacion_servicio:${dia}:${clave}`,
        tipo: "renovacion_servicio",
        titulo: `Confirmar la renovación de ${mensajes.servicios.items[clave].name}`,
        contexto: [`Plan ${plan.plan}`, plan.pagador ? `Lo paga ${plan.pagador}` : null].filter(Boolean).join(" · "),
        modulo: "cuentas",
        href: "/configuracion/servicios",
        venceEn: diaComoFecha(dia),
        accion: { label: "Ver servicio", kind: "link" },
      },
    ];
  });
}

/** Servicios de fuera (Vercel, Supabase, el dominio…) cuyo plan se renueva pronto. Sin fecha anotada no hay aviso. */
export const proveedorServiciosExternos: Proveedor = {
  nombre: "servicios-externos",
  tipos: ["renovacion_servicio"],
  async getItems({ usuario, hoy }) {
    if (!usuarioTienePermiso(usuario, "servicios.leer")) return [];

    return renovacionesPorAvisar(await planesDeServicios(), hoy);
  },
};

import { usuarioTienePermiso } from "@/lib/rbac";
import { avisosDeGasto, cifraDeMedida, type AvisoGasto } from "@/lib/gastos-servicios";
import { diasEntre } from "@/lib/prioridades/score";
import { DIAS_AVISO_RENOVACION, proximaRenovacion, SERVICIOS_EXTERNOS, type PlanServicio } from "@/lib/servicios-externos";
import { panelDeGastos } from "@/server/servicios/gastos";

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
        href: "/configuracion/ia?tab=gastos",
        venceEn: diaComoFecha(dia),
        accion: { label: "Ver servicio", kind: "link" },
      },
    ];
  });
}

/** Un aviso por servicio y por cuota que pasa del 80 %. Pura, para probarla sin base. */
export function gastosPorAvisar(avisos: readonly AvisoGasto[], hoy: string): ItemCrudo[] {
  return avisos.map(({ servicio, medida, valor, limite, nivel }) => ({
    // Con el nivel y el período: posponer el aviso del 80 % no esconde el del 100 % ni el del mes que viene.
    id: `gasto_servicio:${medida.endsWith("Hoy") ? hoy : hoy.slice(0, 7)}:${nivel}:${servicio}:${medida}`,
    tipo: "gasto_servicio",
    titulo: servicio === "total" ? "Revisar el gasto total de los servicios" : `Revisar ${medida === "gasto" ? "el gasto" : "el uso"} de ${mensajes.servicios.items[servicio].name}`,
    contexto: `${mensajes.servicios.gastos.medida[medida]}: ${cifraDeMedida(medida, valor, "es-DO")} de ${cifraDeMedida(medida, limite, "es-DO")} (${Math.round((valor / limite) * 100)} %)`,
    modulo: "cuentas",
    href: "/configuracion/ia?tab=gastos",
    venceEn: nivel === "alcanzado" ? diaComoFecha(hoy) : undefined,
    accion: { label: "Ver gasto", kind: "link" },
  }));
}

/** Servicios de fuera (Vercel, Supabase, el dominio…) cuyo plan se renueva pronto. Sin fecha anotada no hay aviso. */
export const proveedorServiciosExternos: Proveedor = {
  nombre: "servicios-externos",
  tipos: ["renovacion_servicio", "gasto_servicio"],
  async getItems({ usuario, hoy }) {
    if (!usuarioTienePermiso(usuario, "servicios.leer")) return [];

    const panel = await panelDeGastos();

    return [...renovacionesPorAvisar(panel.planes, hoy), ...gastosPorAvisar(avisosDeGasto(panel.servicios, panel.topeTotal), hoy)];
  },
};

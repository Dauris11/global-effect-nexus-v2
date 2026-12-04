import type { PoolClient } from "pg";

import type { Partida } from "@/server/contabilidad/codigos-transaccion/asiento";

/**
 * De dónde salen los montos del asiento de una nómina. Vive aparte de
 * `acciones.ts` ("use server" solo admite funciones async exportadas) y lo
 * comparten el pago real y la vista previa, para que ambos armen lo mismo.
 */

function codigoSueldoParaPrograma(nombrePrograma: string): string {
  const norm = nombrePrograma
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (norm.includes("habitud")) return "NOM_SUELDO_HABITUDES";
  if (norm.includes("alojamiento") || norm.includes("casa mike") || norm.includes("comedor")) {
    return "NOM_SUELDO_ALOJAMIENTO";
  }
  if (norm.includes("360") || norm.includes("formacion")) return "NOM_SUELDO_FORMACION_360";
  if (norm.includes("beca") || norm.includes("educacion")) return "NOM_SUELDO_BECAS";
  if (norm.includes("juan bosch") || norm.includes("bosch")) return "NOM_SUELDO_JUAN_BOSCH";
  return "NOM_SUELDO_ADMINISTRATIVO";
}

export type LineaExtraNomina = {
  cuenta_id: string | null;
  debe: number;
  haber: number;
  descripcion: string;
};

export type NominaParaAsiento = {
  partidas: Partida[];
  /** Neto a desembolsar: va por el Banco o la Caja elegida como origen de fondos. */
  neto: number;
  /** Reversión en crédito de CxC Puente TSS Patronal cuando hay vacaciones aplicadas. */
  lineasExtraPuente: LineaExtraNomina[];
};

export async function partidasDeNomina(
  cliente: PoolClient,
  nominaId: string,
  codigoNomina: string,
): Promise<NominaParaAsiento> {
  // Sumar directamente desde las líneas para garantizar exactitud tras recálculos
  const { rows: [t] } = await cliente.query<{
    afp_emp: string;
    sfs_emp: string;
    isr: string;
    neto: string;
    afp_pat: string;
    sfs_pat: string;
    srl_pat: string;
    infotep_pat: string;
    vac_tss_pat: string;
  }>(
    `SELECT COALESCE(SUM(deduccion_afp), 0)::text AS afp_emp,
            COALESCE(SUM(deduccion_sfs), 0)::text AS sfs_emp,
            COALESCE(SUM(deduccion_isr), 0)::text AS isr,
            COALESCE(SUM(neto_a_pagar), 0)::text AS neto,
            COALESCE(SUM(aporte_afp_patronal), 0)::text AS afp_pat,
            COALESCE(SUM(aporte_sfs_patronal), 0)::text AS sfs_pat,
            COALESCE(SUM(aporte_srl_patronal), 0)::text AS srl_pat,
            COALESCE(SUM(aporte_infotep_patronal), 0)::text AS infotep_pat,
            COALESCE(SUM(vacaciones_tss_patronal), 0)::text AS vac_tss_pat
       FROM contabilidad.nomina_linea
      WHERE nomina_id = $1`,
    [nominaId],
  );
  if (!t) throw new Error("Nómina no encontrada.");

  // Agrupar sueldos devengados (restantes tras vacaciones) por el programa asignado a cada empleado
  const { rows: porPrograma } = await cliente.query<{ programa_nombre: string; devengado: string }>(
    `SELECT COALESCE(np.nombre, 'Administrativo') AS programa_nombre,
            SUM(nl.total_devengado)::text AS devengado
       FROM contabilidad.nomina_linea nl
       JOIN contabilidad.empleado e ON e.id = nl.empleado_id
  LEFT JOIN contabilidad.nomina_programa np ON np.id = e.programa_id
      WHERE nl.nomina_id = $1
      GROUP BY COALESCE(np.nombre, 'Administrativo')`,
    [nominaId],
  );

  const n = (v: string) => Math.round((Number(v) || 0) * 100) / 100;
  const gastoTss = Math.round((n(t.afp_pat) + n(t.sfs_pat) + n(t.srl_pat)) * 100) / 100;
  const vacTssPat = n(t.vac_tss_pat);
  // Al aplicar vacaciones, la parte de TSS patronal ya acreditada en el anticipo se reversa
  // contra CxC Puente TSS Patronal para que CxP TSS (2.3.1) refleje el total exacto del mes.
  const tssPorPagar = Math.max(
    0,
    Math.round((n(t.afp_emp) + n(t.sfs_emp) + gastoTss - vacTssPat) * 100) / 100,
  );
  const infotep = n(t.infotep_pat);
  const isr = n(t.isr);

  const lineasExtraPuente: LineaExtraNomina[] = [];
  if (vacTssPat > 0) {
    const { rows: [puente] } = await cliente.query<{ cuenta_id: string | null }>(
      `SELECT cuenta_id
         FROM contabilidad.codigo_transaccion
        WHERE codigo = 'NOM_PUENTE_TSS_PATRONAL'
        LIMIT 1`,
    );
    lineasExtraPuente.push({
      cuenta_id: puente?.cuenta_id ?? null,
      debe: 0,
      haber: vacTssPat,
      descripcion: `Reversión CxC Puente TSS Patronal vacaciones — nómina ${codigoNomina}`,
    });
  }

  // El orden es el del asiento: sueldos por programa, gasto TSS/INFOTEP, TSS/INFOTEP/ISR por pagar.
  // El motor fusiona las partidas que caigan en la misma cuenta y lado.
  const partidas: Partida[] = [
    ...porPrograma.map((f) => ({
      codigo: codigoSueldoParaPrograma(f.programa_nombre),
      monto: n(f.devengado),
      descripcion: `Sueldos ${f.programa_nombre} — nómina ${codigoNomina}`,
    })),
    {
      codigo: "NOM_TSS_GASTO",
      monto: gastoTss,
      descripcion: `Gasto patronal TSS nómina ${codigoNomina}`,
    },
    {
      codigo: "NOM_INFOTEP_EMPLEADOR_GASTO",
      monto: infotep,
      descripcion: `Gasto INFOTEP nómina ${codigoNomina}`,
    },
    {
      codigo: "NOM_TSS_X_PAGAR",
      monto: tssPorPagar,
      descripcion: `TSS por pagar (empleado y empleador) nómina ${codigoNomina}`,
    },
    {
      codigo: "NOM_INFOTEP_EMPLEADOR_X_PAGAR",
      monto: infotep,
      descripcion: `INFOTEP por pagar nómina ${codigoNomina}`,
    },
    {
      codigo: "NOM_ISR_X_PAGAR",
      monto: isr,
      descripcion: `ISR retenido por pagar nómina ${codigoNomina}`,
    },
  ];

  return { partidas, neto: n(t.neto), lineasExtraPuente };
}

export function descripcionDesembolso(codigoNomina: string): string {
  return `Desembolso de sueldos netos nómina ${codigoNomina}`;
}

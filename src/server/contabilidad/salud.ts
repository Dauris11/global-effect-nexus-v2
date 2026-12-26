import { consultar, consultarUna } from "@/lib/db";

/**
 * Comprobaciones de contabilidad para la vista del developer (`tecnico.contabilidad`). Cada una devuelve SÍ o NO:
 * ni montos, ni conteos, ni nombres, ni números de documento. Si hace falta el detalle, lo abre el contable.
 */
export type ComprobacionContable = "asientos_cuadrados" | "bitacora_integra" | "codigos_con_cuenta" | "periodo_abierto" | "contable_dos_pasos";

/** `null`: no se pudo comprobar (no es lo mismo que «está mal»). */
export type SaludContable = { clave: ComprobacionContable; bien: boolean | null }[];

export async function saludContable(): Promise<SaludContable> {
  const si = (sql: string) => () => consultarUna<{ bien: boolean }>(sql).then((f) => f?.bien ?? null);
  const pruebas: [ComprobacionContable, () => Promise<boolean | null>][] = [
    [
      "asientos_cuadrados",
      si(`SELECT NOT EXISTS (
            SELECT 1 FROM contabilidad.asiento a JOIN contabilidad.asiento_linea l ON l.asiento_id = a.id
             WHERE NOT a.anulado GROUP BY a.id HAVING abs(sum(l.debe) - sum(l.haber)) > 0.005) AS bien`),
    ],
    ["bitacora_integra", () => consultar(`SELECT 1 FROM contabilidad.verificar_bitacora(now() - interval '90 days', now()) LIMIT 1`).then((f) => f.length === 0)],
    ["codigos_con_cuenta", si(`SELECT NOT EXISTS (SELECT 1 FROM contabilidad.codigo_transaccion WHERE cuenta_id IS NULL) AS bien`)],
    [
      "periodo_abierto",
      // Sin fila todavía, el período se crea abierto con el primer asiento del mes (`periodo_para`).
      si(`SELECT NOT EXISTS (
            SELECT 1 FROM contabilidad.periodo_contable
             WHERE estado = 'cerrado' AND make_date(anio, mes, 1) = date_trunc('month', now() AT TIME ZONE 'America/Santo_Domingo')::date) AS bien`),
    ],
    [
      "contable_dos_pasos",
      si(`SELECT NOT EXISTS (
            SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id
             WHERE u.activo AND r.nombre = 'contabilidad'
               AND NOT EXISTS (SELECT 1 FROM segundo_factor s WHERE s.usuario_id = u.id)) AS bien`),
    ],
  ];

  return Promise.all(
    pruebas.map(async ([clave, probar]) => ({
      clave,
      bien: await probar().catch((error) => {
        console.error(`[contabilidad] comprobación ${clave}`, error);
        return null;
      }),
    })),
  );
}

import type { PoolClient } from "pg";

import { consultar } from "@/lib/db";
import { esDiaValido } from "@/lib/inventario";
import { RENOVACIONES, SERVICIOS_EXTERNOS, type PlanServicio, type Renovacion } from "@/lib/servicios-externos";

export async function planesDeServicios(): Promise<Partial<Record<string, PlanServicio>>> {
  const filas = await consultar<PlanServicio>(`SELECT clave, plan, pagador, cada, renueva_en::text AS renueva_en FROM servicio_plan`);

  return Object.fromEntries(filas.map((f) => [f.clave, f]));
}

export type ErrorPlan = "invalido" | "falta_plan" | "falta_fecha" | "tarjeta";

/** Lo que llega del formulario, revisado. `quitar`: se vació todo. */
export function leerPlan(datos: FormData): { ok: PlanServicio | { clave: string; quitar: true } } | { error: ErrorPlan } {
  const texto = (campo: string) => String(datos.get(campo) ?? "").replace(/\s+/g, " ").trim();
  const [clave, plan, pagador, fecha] = [texto("clave"), texto("plan"), texto("pagador"), texto("renueva_en")];
  const cada = texto("cada") as Renovacion;

  // Los que no tienen panel tampoco tienen cuenta ni plan que contratar.
  if (!SERVICIOS_EXTERNOS.some((s) => s.clave === clave && s.panel) || !RENOVACIONES.includes(cada)) return { error: "invalido" };
  if (!plan && !pagador && cada === "ninguna") return { ok: { clave, quitar: true } };
  if (!plan) return { error: "falta_plan" };
  if (plan.length > 80 || pagador.length > 120) return { error: "invalido" };
  // «Quién lo paga» invita a pegar la tarjeta: un número así de largo no se guarda.
  if ([plan, pagador].some((v) => /\d{12,}/.test(v.replace(/[\s.-]/g, "")))) return { error: "tarjeta" };
  if (cada !== "ninguna" && !esDiaValido(fecha)) return { error: "falta_fecha" };

  return { ok: { clave, plan, pagador: pagador || null, cada, renueva_en: cada === "ninguna" ? null : fecha } };
}

/** Guarda o quita el plan y devuelve lo que había. Aparte de la acción para probarlo contra la base sin dejar rastro. */
export async function guardarPlanEn(cliente: Pick<PoolClient, "query">, valor: PlanServicio | { clave: string; quitar: true }, por: string): Promise<PlanServicio | null> {
  const { rows } = await cliente.query<PlanServicio>(`SELECT clave, plan, pagador, cada, renueva_en::text AS renueva_en FROM servicio_plan WHERE clave = $1 FOR UPDATE`, [valor.clave]);

  if ("quitar" in valor) await cliente.query(`DELETE FROM servicio_plan WHERE clave = $1`, [valor.clave]);
  else
    await cliente.query(
      `INSERT INTO servicio_plan (clave, plan, pagador, cada, renueva_en, actualizado_por) VALUES ($1, $2, $3, $4, $5::date, $6)
       ON CONFLICT (clave) DO UPDATE SET plan = EXCLUDED.plan, pagador = EXCLUDED.pagador, cada = EXCLUDED.cada,
         renueva_en = EXCLUDED.renueva_en, actualizado_por = EXCLUDED.actualizado_por, actualizado_en = now()`,
      [valor.clave, valor.plan, valor.pagador, valor.cada, valor.renueva_en, por],
    );

  return rows[0] ?? null;
}

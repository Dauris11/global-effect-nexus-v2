import type { PoolClient } from "pg";

import { consultar, consultarUna } from "@/lib/db";
import { claveCosto, claveTope, costoAlMes, esPlanPro, LIMITES_PLAN, TOPE_TOTAL, type GastoServicio, type Medida, type MontosServicio } from "@/lib/gastos-servicios";
import { DEFECTOS, definicionDe } from "@/lib/parametros";
import { SERVICIOS_EXTERNOS, type ClaveServicio, type PlanServicio } from "@/lib/servicios-externos";
import { EXPR_COSTO, INICIO_MES_RD } from "@/server/ia/consultas-admin";
import { proveedorDeVoz } from "@/server/ia/voz";
import { planesDeServicios } from "@/server/servicios/planes";

const INICIO_HOY_RD = "(date_trunc('day', now() AT TIME ZONE 'America/Santo_Domingo') AT TIME ZONE 'America/Santo_Domingo')";

/** Montos anotados por servicio, más el tope del conjunto (`total`). */
export async function montosDeServicios(): Promise<Record<string, MontosServicio>> {
  const filas = await consultar<{ clave: string; valor: string }>(
    `SELECT clave, valor FROM parametro_institucional WHERE clave LIKE 'gasto.%' OR clave = ANY($1)`,
    [["asistente.presupuesto_mensual_usd", "voz.presupuesto_mensual_usd"]],
  );
  const valores: Record<string, string> = { ...DEFECTOS, ...Object.fromEntries(filas.map((f) => [f.clave, f.valor])) };
  const leer = (clave: string) => (valores[clave] === undefined || !Number.isFinite(Number(valores[clave])) ? null : Number(valores[clave]));

  return Object.fromEntries([...SERVICIOS_EXTERNOS.map((s) => s.clave), TOPE_TOTAL].map((s) => [s, { costo: leer(claveCosto(s)), tope: leer(claveTope(s)) }]));
}

/** Costo y tope del formulario. Vacío quita lo anotado (Claude y la voz vuelven a su tope de fábrica). */
export function leerMontos(clave: string, datos: FormData): MontosServicio | "monto" {
  const def = definicionDe(claveTope(clave));
  const [minimo, maximo] = def?.tipo === "numero" ? [def.minimo, def.maximo] : [0.01, 10_000];
  const leer = (campo: string, min: number, max: number) => {
    const texto = String(datos.get(campo) ?? "").trim().replace(",", ".");

    if (!texto) return null;
    const n = /^\d+(\.\d+)?$/.test(texto) ? Number(texto) : NaN;

    return n >= min && n <= max ? Math.round(n * 100) / 100 : NaN;
  };
  const montos = { costo: leer("costo", 0, 10_000), tope: leer("tope", minimo, maximo) };

  return Number.isNaN(montos.costo) || Number.isNaN(montos.tope) ? "monto" : montos;
}

export async function guardarMontosEn(cliente: Pick<PoolClient, "query">, servicio: string, montos: Partial<MontosServicio>, por: string): Promise<void> {
  for (const [clave, valor] of [
    [claveCosto(servicio), montos.costo],
    [claveTope(servicio), montos.tope],
  ] as const) {
    if (valor === undefined) continue;
    if (valor === null) await cliente.query(`DELETE FROM parametro_institucional WHERE clave = $1`, [clave]);
    else
      await cliente.query(
        `INSERT INTO parametro_institucional (clave, valor, actualizado_por, actualizado_en) VALUES ($1, $2, $3, now())
         ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_por = EXCLUDED.actualizado_por, actualizado_en = now()`,
        [clave, valor.toFixed(2), por],
      );
  }
}

type Uso = Record<"llamadas" | "tokens" | "ia" | "sin_precio" | "lecturas" | "caracteres" | "voz" | "caracteres_hoy" | "correos_mes" | "correos_hoy" | "correos_fallidos" | "base" | "archivos" | "usuarios" | "minutos", string>;

/** Todo lo que el portal puede contar por su cuenta, en una consulta. Solo cifras: ningún contenido ni persona. */
const usoDelMes = () =>
  consultarUna<Uso>(
    `SELECT ia.*, voz.*, correo.*, pg_database_size(current_database()) AS base,
            (SELECT COALESCE(sum((metadata->>'size')::bigint), 0) FROM storage.objects) AS archivos,
            (SELECT count(*) FROM auth.users WHERE last_sign_in_at >= ${INICIO_MES_RD}) AS usuarios,
            (SELECT COALESCE(round(sum(extract(epoch FROM COALESCE(salio_en, ultimo_latido) - entro_en)) / 60), 0) FROM reunion_entrada WHERE entro_en >= ${INICIO_MES_RD}) AS minutos
       FROM (SELECT count(*) AS llamadas, COALESCE(sum(u.tokens_entrada + u.tokens_salida), 0) AS tokens, COALESCE(sum(${EXPR_COSTO}), 0) AS ia,
                    count(*) FILTER (WHERE u.costo_usd IS NULL AND pm.modelo IS NULL) AS sin_precio
               FROM ai_uso u LEFT JOIN ai_precio_modelo pm ON pm.modelo = u.modelo
              WHERE u.modelo LIKE 'claude-%' AND u.created_at >= ${INICIO_MES_RD}) ia,
            (SELECT count(*) FILTER (WHERE ok) AS lecturas, COALESCE(sum(caracteres) FILTER (WHERE ok), 0) AS caracteres, COALESCE(sum(costo_usd), 0) AS voz,
                    COALESCE(sum(caracteres) FILTER (WHERE ok AND created_at >= ${INICIO_HOY_RD}), 0) AS caracteres_hoy
               FROM ai_uso_voz WHERE created_at >= ${INICIO_MES_RD}) voz,
            (SELECT count(*) FILTER (WHERE enviado_en >= ${INICIO_MES_RD}) AS correos_mes, count(*) FILTER (WHERE enviado_en >= ${INICIO_HOY_RD}) AS correos_hoy,
                    count(*) FILTER (WHERE estado = 'fallido' AND created_at >= ${INICIO_MES_RD}) AS correos_fallidos
               FROM correo_cola) correo`,
  );

export type PanelGastos = { servicios: GastoServicio[]; topeTotal: number | null; planes: Partial<Record<string, PlanServicio>>; montos: Record<string, MontosServicio> };

/** Gasto y uso de este mes (hora RD) de cada servicio que se paga o que tiene una cuota que se puede llenar. */
export async function panelDeGastos(): Promise<PanelGastos> {
  const [uso, planes, montos] = await Promise.all([usoDelMes(), planesDeServicios(), montosDeServicios()]);
  const n = (k: keyof Uso) => Number(uso?.[k] ?? 0);
  const proveedor = proveedorDeVoz();
  const supabase = LIMITES_PLAN.supabase[esPlanPro(planes.supabase) ? "pro" : "gratis"];
  const resend = LIMITES_PLAN.resend[esPlanPro(planes.resend) ? "pro" : "gratis"];
  const vozMedida: Medida[] = [
    { clave: "lecturas", valor: n("lecturas"), limite: null },
    { clave: "caracteres", valor: n("caracteres"), limite: null },
  ];

  const servicio = (clave: ClaveServicio, medidas: Medida[], medido: number | null = null): GastoServicio => {
    // Lo anotado manda sobre lo estimado: un plan fijo de voz no cuesta más por leer más.
    const anotado = costoAlMes(montos[clave].costo, planes[clave]?.cada);

    return {
      clave,
      gasto: anotado ?? medido,
      origen: anotado !== null ? "anotado" : medido !== null ? "medido" : null,
      tope: montos[clave].tope,
      corta: clave === "puertaIa" || clave === "elevenlabs",
      medidas,
    };
  };

  return {
    planes,
    montos,
    topeTotal: montos[TOPE_TOTAL].tope,
    servicios: [
      servicio(
        "claude",
        [
          { clave: "llamadas", valor: n("llamadas"), limite: null },
          { clave: "tokens", valor: n("tokens"), limite: null },
          // Sin tarifa cargada, su costo saldría cero sin decirlo.
          ...(n("sin_precio") > 0 ? [{ clave: "sinPrecio" as const, valor: n("sin_precio"), limite: null }] : []),
        ],
        n("ia"),
      ),
      // Una sola voz habla a la vez: se muestra la que está en uso, para no contar dos veces lo mismo.
      proveedor === "elevenlabs"
        ? servicio("elevenlabs", vozMedida, n("voz"))
        : servicio("puertaIa", [...vozMedida, { clave: "caracteresHoy", valor: n("caracteres_hoy"), limite: LIMITES_PLAN.vozCloudflareHoy }], n("voz")),
      servicio("supabase", [
        { clave: "base", valor: n("base"), limite: supabase.base },
        { clave: "archivos", valor: n("archivos"), limite: supabase.archivos },
        { clave: "usuarios", valor: n("usuarios"), limite: supabase.usuarios },
      ]),
      servicio("vercel", []),
      servicio("resend", [
        { clave: "correosMes", valor: n("correos_mes"), limite: resend.correosMes },
        { clave: "correosHoy", valor: n("correos_hoy"), limite: resend.correosHoy },
        { clave: "correosFallidos", valor: n("correos_fallidos"), limite: null },
      ]),
      servicio("sfu", [{ clave: "minutosVideo", valor: n("minutos"), limite: null }]),
      servicio("ionos", []),
    ],
  };
}

export type MesDeUso = { mes: string; ia: number; llamadas: number; tokens: number; voz: number; caracteres: number; correos: number };

/** Los últimos seis meses de lo que se mide. Lo fijo no entra: el portal no guarda qué se pagó cada mes. */
export async function historialDeUso(): Promise<MesDeUso[]> {
  const filas = await consultar<Record<keyof MesDeUso, string>>(
    `WITH meses AS (
       SELECT to_char(m, 'YYYY-MM') AS mes FROM generate_series(date_trunc('month', now() AT TIME ZONE 'America/Santo_Domingo') - interval '5 months',
         date_trunc('month', now() AT TIME ZONE 'America/Santo_Domingo'), interval '1 month') m),
     ia AS (SELECT to_char(u.created_at AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM') AS mes, sum(${EXPR_COSTO}) AS costo, count(*) AS llamadas, sum(u.tokens_entrada + u.tokens_salida) AS tokens
              FROM ai_uso u LEFT JOIN ai_precio_modelo pm ON pm.modelo = u.modelo WHERE u.modelo LIKE 'claude-%' GROUP BY 1),
     voz AS (SELECT to_char(created_at AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM') AS mes, sum(costo_usd) AS costo, sum(caracteres) FILTER (WHERE ok) AS caracteres FROM ai_uso_voz GROUP BY 1),
     correo AS (SELECT to_char(enviado_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM') AS mes, count(*) AS n FROM correo_cola WHERE enviado_en IS NOT NULL GROUP BY 1)
     SELECT meses.mes, COALESCE(ia.costo, 0) AS ia, COALESCE(ia.llamadas, 0) AS llamadas, COALESCE(ia.tokens, 0) AS tokens, COALESCE(voz.costo, 0) AS voz,
            COALESCE(voz.caracteres, 0) AS caracteres, COALESCE(correo.n, 0) AS correos
       FROM meses LEFT JOIN ia USING (mes) LEFT JOIN voz USING (mes) LEFT JOIN correo USING (mes) ORDER BY meses.mes`,
  );

  return filas.map((f) => ({ mes: f.mes, ia: Number(f.ia), llamadas: Number(f.llamadas), tokens: Number(f.tokens), voz: Number(f.voz), caracteres: Number(f.caracteres), correos: Number(f.correos) }));
}

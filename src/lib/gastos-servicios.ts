import type { ClaveServicio, PlanServicio } from "@/lib/servicios-externos";

/** Desde qué porcentaje del tope o de la cuota se avisa. */
export const PCT_AVISO_GASTO = 80;

/**
 * Lo que incluye cada plan de los que se pueden medir desde el portal (páginas de precios, 24 dic 2026). Sin plan
 * anotado se compara con el gratis: es el que se llena antes, y avisar de más es mejor que callar.
 */
export const LIMITES_PLAN = {
  supabase: {
    gratis: { base: 500e6, archivos: 1e9, usuarios: 50_000 },
    pro: { base: 8e9, archivos: 100e9, usuarios: 100_000 },
  },
  resend: { gratis: { correosMes: 3_000, correosHoy: 100 }, pro: { correosMes: 50_000, correosHoy: null } },
  /** Caracteres de voz gratis al día en Workers AI (10,000 neurons, que comparte con la transcripción). */
  vozCloudflareHoy: 3_600,
} as const;

export const esPlanPro = (plan: PlanServicio | undefined) => /\b(pro|team|scale)\b/i.test(plan?.plan ?? "");

/** Lo que se anota de cada servicio además del plan: cuánto se paga cada vez y desde cuánto avisar. */
export type MontosServicio = { costo: number | null; tope: number | null };

/** `parametro_institucional` guarda los montos; no están en `src/lib/parametros.ts` para que administración no los vea. */
export const claveCosto = (servicio: string) => `gasto.costo.${servicio}`;

/** El tope de Claude y el de la voz ya existían como presupuesto: aquí se editan los mismos, no unos segundos. */
export const claveTope = (servicio: string) =>
  servicio === "claude"
    ? "asistente.presupuesto_mensual_usd"
    : servicio === "puertaIa" || servicio === "elevenlabs"
      ? "voz.presupuesto_mensual_usd"
      : `gasto.tope.${servicio}`;

/** Tope del conjunto. No es un servicio, pero se guarda igual. */
export const TOPE_TOTAL = "total";

export type ClaveMedida = "base" | "archivos" | "usuarios" | "llamadas" | "tokens" | "sinPrecio" | "lecturas" | "caracteres" | "caracteresHoy" | "correosMes" | "correosHoy" | "correosFallidos" | "minutosVideo";

/** `limite` nulo: se cuenta, pero no hay cuota con la que comparar. */
export type Medida = { clave: ClaveMedida; valor: number; limite: number | null };

export type GastoServicio = {
  clave: ClaveServicio;
  /** Dólares de este mes. Nulo: ni se mide ni se ha anotado, que no es lo mismo que cero. */
  gasto: number | null;
  /** `medido`: lo calcula el portal por uso. `anotado`: el precio del plan que escribió una persona. */
  origen: "medido" | "anotado" | null;
  tope: number | null;
  /** La voz deja de gastar al llegar; los demás topes solo avisan. */
  corta: boolean;
  medidas: Medida[];
};

export const porcentaje = (valor: number, limite: number | null) => (limite && limite > 0 ? (valor / limite) * 100 : null);

/** Lo anual, repartido por mes, para poder sumarlo con lo demás. */
export const costoAlMes = (costo: number | null, cada: PlanServicio["cada"] | undefined) =>
  costo === null || !cada || cada === "ninguna" ? null : cada === "anual" ? costo / 12 : costo;

export type AvisoGasto = { servicio: ClaveServicio | typeof TOPE_TOTAL; medida: "gasto" | ClaveMedida; valor: number; limite: number; nivel: "cerca" | "alcanzado" };

export const totalDelMes = (servicios: readonly GastoServicio[]) => servicios.reduce((s, x) => s + (x.gasto ?? 0), 0);

/** Lo que pasó del 80 % de su tope o de su cuota, lo más lleno primero. Pura, para probarla sin base. */
export function avisosDeGasto(servicios: readonly GastoServicio[], topeTotal: number | null): AvisoGasto[] {
  const candidatos: Omit<AvisoGasto, "nivel">[] = [
    ...(topeTotal ? [{ servicio: TOPE_TOTAL as typeof TOPE_TOTAL, medida: "gasto" as const, valor: totalDelMes(servicios), limite: topeTotal }] : []),
    ...servicios.flatMap((s) => [
      ...(s.tope && s.gasto !== null ? [{ servicio: s.clave, medida: "gasto" as const, valor: s.gasto, limite: s.tope }] : []),
      ...s.medidas.flatMap((m) => (m.limite ? [{ servicio: s.clave, medida: m.clave, valor: m.valor, limite: m.limite }] : [])),
    ]),
  ];

  return candidatos
    .filter((c) => (c.valor / c.limite) * 100 >= PCT_AVISO_GASTO)
    .sort((a, b) => b.valor / b.limite - a.valor / a.limite)
    .map((c) => ({ ...c, nivel: c.valor >= c.limite ? "alcanzado" : "cerca" }));
}

/** Una cifra como la lee una persona: dólares, MB/GB o un número con separadores. */
export function cifraDeMedida(medida: AvisoGasto["medida"], valor: number, idioma: string): string {
  // «es» a secas escribe 0,70 y 50.000, como en España; aquí se escribe 0.70 y 50,000.
  const locale = idioma === "es" ? "es-DO" : idioma;

  if (medida === "gasto") return `US$${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(valor)}`;
  if (medida === "base" || medida === "archivos") {
    const [n, unidad] = valor >= 1e9 ? [valor / 1e9, "GB"] : [valor / 1e6, "MB"];

    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n)} ${unidad}`;
  }

  return new Intl.NumberFormat(locale).format(valor);
}

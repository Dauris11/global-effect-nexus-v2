/**
 * Los servicios de fuera de los que depende el portal, para Configuración › IA y gastos.
 * Los textos (qué hace, cuánto cuesta, qué pasa si falta) van en `messages/*.json` → `servicios.items`.
 * El detalle técnico está en `docs/estado/servicios-externos.md`: si entra o sale un servicio, se cambian los dos.
 */
export type GrupoServicio = "pago" | "limite" | "gratis";

export const GRUPOS_SERVICIO: readonly GrupoServicio[] = ["pago", "limite", "gratis"];

/** Día en que se miraron los precios en la página de cada proveedor. Se actualiza junto con los textos de costo. */
export const PRECIOS_REVISADOS = "2026-12-24";

type DefServicio = {
  clave: string;
  grupo: GrupoServicio;
  /** Archivo en `public/servicios/`. Sin logo propio se pinta un icono. */
  logo: string | null;
  panel: string | null;
  /** Donde se ve la factura o se recarga, si es otra dirección que el panel. */
  pagos?: string;
  /** Solo los planes de precio fijo: es lo único que se puede sumar sin inventar un consumo. */
  mensualUsd?: number;
};

/** Un proveedor, una fila: lo que da un mismo proveedor va dentro (`PARTES_CLOUDFLARE`), y no se listan dos para lo mismo. */
export const SERVICIOS_EXTERNOS = [
  { clave: "supabase", grupo: "pago", logo: "supabase.svg", panel: "https://supabase.com/dashboard", pagos: "https://supabase.com/dashboard/org/_/billing", mensualUsd: 25 },
  { clave: "vercel", grupo: "pago", logo: "vercel.svg", panel: "https://vercel.com/dashboard", pagos: "https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fsettings%2Fbilling", mensualUsd: 20 },
  { clave: "cloudflare", grupo: "pago", logo: "cloudflare.svg", panel: "https://dash.cloudflare.com", pagos: "https://dash.cloudflare.com/?to=/:account/ai/ai-gateway/credits" },
  { clave: "ionos", grupo: "pago", logo: "ionos.svg", panel: "https://my.ionos.com" },
  { clave: "resend", grupo: "limite", logo: "resend.svg", panel: "https://resend.com/domains", pagos: "https://resend.com/settings/billing" },
  { clave: "tasareal", grupo: "limite", logo: "tasareal.png", panel: "https://tasareal.com" },
  { clave: "google", grupo: "gratis", logo: "google.svg", panel: "https://console.cloud.google.com" },
  { clave: "github", grupo: "gratis", logo: "github.svg", panel: "https://github.com" },
  { clave: "esri", grupo: "gratis", logo: "esri.svg", panel: null },
  { clave: "push", grupo: "gratis", logo: null, panel: null },
  { clave: "rnc", grupo: "gratis", logo: null, panel: null },
] as const satisfies readonly DefServicio[];

/** Lo que el portal usa de Cloudflare. Las dos últimas son opcionales: su falta no deja nada sin funcionar. */
export const PARTES_CLOUDFLARE = ["claude", "voz", "video", "turn", "turnstile"] as const;
export type ParteCloudflare = (typeof PARTES_CLOUDFLARE)[number];

export type ClaveServicio = (typeof SERVICIOS_EXTERNOS)[number]["clave"];

export type EstadoServicio =
  | "conectado"
  | "clave_puesta"
  | "falta_clave"
  | "con_fallos"
  | "fuera_de_uso"
  | "en_su_panel"
  | "sin_clave";

export const RENOVACIONES = ["mensual", "anual", "ninguna"] as const;
export type Renovacion = (typeof RENOVACIONES)[number];

/** Con cuántos días se avisa en Inicio: lo anual (el dominio) se olvida más y cuesta más recuperarlo. */
export const DIAS_AVISO_RENOVACION = { mensual: 7, anual: 30 } as const;

/** Lo que se anotó del plan contratado. `renueva_en` (`YYYY-MM-DD`) es una renovación conocida, no la próxima. */
export type PlanServicio = { clave: string; plan: string; pagador: string | null; cada: Renovacion; renueva_en: string | null };

/**
 * La próxima renovación desde `hoy`, contando de mes en mes o de año en año desde la anotada, para no tener que
 * corregirla cada vez. Un día 31 cae en el último día de los meses cortos.
 */
export function proximaRenovacion(renuevaEn: string | null, cada: Renovacion, hoy: string): string | null {
  if (!renuevaEn || cada === "ninguna") return null;
  if (renuevaEn >= hoy) return renuevaEn;

  const [a, m, d] = renuevaEn.split("-").map(Number);
  const [ah, mh] = hoy.split("-").map(Number);
  const paso = cada === "mensual" ? 1 : 12;
  const en = (meses: number) => {
    const ultimo = new Date(Date.UTC(a, m + meses, 0)).getUTCDate();

    return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
  };
  const saltos = Math.floor(((ah - a) * 12 + mh - m) / paso);
  const candidata = en(saltos * paso);

  return candidata >= hoy ? candidata : en((saltos + 1) * paso);
}

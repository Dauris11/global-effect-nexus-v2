import { AZUL, AZUL_MEDIO, AZUL_OSCURO, AZUL_SUAVE, NEUTRO, PELIGRO, SERIE, TINTA } from "@/lib/paleta";

/**
 * Tema común de todos los gráficos (Apache ECharts).
 *
 * Los colores se declaran como variables CSS del sistema de diseño (`marca-*`,
 * `tinta`, `linea`, `card`, `est-*`) y se resuelven a RGB/RGBA en el navegador
 * para que cada `<canvas>` de ECharts siga el acento activo y el modo claro/oscuro.
 */
export const TONO = {
  suave: "var(--color-marca-300)",
  base: "var(--color-marca-500)",
  oscuro: "var(--color-marca-700)",
  tinta: "var(--tinta)",
  neutro: "var(--tinta-3)",
  ingreso: "var(--color-est-listo)",
  gasto: "var(--color-marca-700)",
  presupuesto: "var(--color-marca-300)",
  alerta: "var(--color-pri-urgente)",
} as const;

// La rampa de categorías de `paleta.ts`; el primer puesto va por variable para que siga el acento
// (azul o negro). Antes eran cinco azules y grises en ciclo: con tres series dos se confundían.
export const SERIE_GRAFICO = [TONO.base, ...SERIE.slice(1)] as const;

const EQUIVALENTE: Record<string, string> = {
  [AZUL.toLowerCase()]: TONO.base,
  [AZUL_MEDIO.toLowerCase()]: TONO.oscuro,
  [AZUL_OSCURO.toLowerCase()]: TONO.oscuro,
  [AZUL_SUAVE.toLowerCase()]: TONO.suave,
  [TINTA.toLowerCase()]: TONO.tinta,
  [NEUTRO.toLowerCase()]: TONO.neutro,
  [PELIGRO.toLowerCase()]: TONO.alerta,
};

export function resolverColor(color: string | undefined, indice: number): string {
  // Sin ciclo: repetir un color haría pasar dos series por una. De la novena en adelante, gris.
  if (!color) return SERIE_GRAFICO[indice] ?? TONO.neutro;
  return EQUIVALENTE[color.toLowerCase()] ?? color;
}

export const DURACION_ENTRADA = 600;

export function acortar(texto: string, maximo = 16): string {
  return texto.length > maximo ? `${texto.slice(0, maximo - 1)}…` : texto;
}

export type TemaEcharts = {
  tinta: string;
  tinta2: string;
  tinta3: string;
  linea: string;
  card: string;
  muted: string;
  fuente: string;
};

let ctxProbe: CanvasRenderingContext2D | null = null;

function contextoColor(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  if (!ctxProbe) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    ctxProbe = canvas.getContext("2d", { willReadFrequently: true });
  }
  return ctxProbe;
}

function resolverVariablesCss(valor: string): string {
  if (typeof window === "undefined") return valor;
  const estilos = getComputedStyle(document.documentElement);
  let actual = valor.trim();
  for (let i = 0; i < 4; i++) {
    const siguiente = actual.replace(
      /var\((--[^,)]+)(?:,\s*([^)]+))?\)/g,
      (original, nombre: string, respaldo?: string) => {
        const resuelto = estilos.getPropertyValue(nombre).trim();
        return resuelto || respaldo?.trim() || original;
      },
    );
    if (siguiente === actual) break;
    actual = siguiente;
  }
  return actual;
}

/**
 * Convierte cualquier color CSS (incluidos `var(--*)`, `oklch(...)` y `color-mix(...)`)
 * a `[r, g, b, a]` para que ECharts y sus degradados en Canvas lo pinten sin fallos.
 */
function rgbaComponentes(cssColor: string): [number, number, number, number] {
  const resuelto = resolverVariablesCss(cssColor);
  const ctx = contextoColor();
  if (!ctx) return [32, 150, 186, 1];
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "rgba(0, 0, 0, 0)";
  ctx.fillStyle = resuelto;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return [r, g, b, Math.round((a / 255) * 1000) / 1000];
}

export function colorParaCanvas(cssColor: string): string {
  const [r, g, b, a] = rgbaComponentes(cssColor);
  return a >= 0.999 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function colorConOpacidad(cssColor: string, alpha: number): string {
  const [r, g, b] = rgbaComponentes(cssColor);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function leerTemaEcharts(): TemaEcharts {
  const estilos =
    typeof window !== "undefined" ? getComputedStyle(document.documentElement) : null;
  const fuente =
    estilos?.getPropertyValue("--font-sans").trim() ||
    "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif";

  return {
    tinta: colorParaCanvas("var(--tinta)"),
    tinta2: colorParaCanvas("var(--tinta-2)"),
    tinta3: colorParaCanvas("var(--tinta-3)"),
    linea: colorParaCanvas("var(--linea)"),
    card: colorParaCanvas("var(--card)"),
    muted: colorParaCanvas("var(--muted)"),
    fuente,
  };
}

export function estiloTooltipBase(tema: TemaEcharts) {
  return {
    backgroundColor: tema.card,
    borderColor: tema.linea,
    borderWidth: 1,
    padding: [10, 14] as [number, number],
    textStyle: {
      color: tema.tinta,
      fontFamily: tema.fuente,
      fontSize: 12,
    },
    extraCssText:
      "border-radius: 12px; box-shadow: 0 10px 28px -6px rgba(15, 23, 42, 0.14), 0 4px 12px -4px rgba(15, 23, 42, 0.06);",
  };
}

export function formatoCompactoEje(valor: number): string {
  const abs = Math.abs(valor);
  if (abs >= 1_000_000) {
    const m = valor / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    const k = valor / 1_000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  // Por debajo de 10 los pasos pueden ser de centavos: redondeados, el eje repetía «1, 1, 1, 0, 0».
  return String(abs < 10 ? Number(valor.toFixed(2)) : Math.round(valor));
}

export function escaparHtmlTooltip(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

import { cn } from "@/lib/utils";

/**
 * Trazos del isotipo (el globo de Global Effect), calcados a mano sobre `public/isotipo.webp` en su caja de
 * 212 × 212. El logo solo existe en imagen; para dibujarlo línea a línea hace falta cada trazo por separado.
 * El orden es el de la animación: contorno, paralelos de arriba abajo, meridianos y el remate de abajo.
 */
const TRAZOS: { d: string; grosor: number }[] = [
  { d: "M108 45 C60 48 27 70 29 96 C31 126 70 149 110 152 C122 152 130 150 135 147", grosor: 3 },
  { d: "M75 38 C125 35 172 56 197 91", grosor: 3 },
  { d: "M50 58 C95 48 150 52 183 90", grosor: 4 },
  { d: "M27 80 C70 66 140 60 180 90", grosor: 3 },
  { d: "M38 110 C80 98 140 96 182 115", grosor: 3.5 },
  { d: "M62 135 C95 122 140 121 166 142", grosor: 3.5 },
  { d: "M108 42 C82 58 64 92 86 125", grosor: 2 },
  { d: "M138 38 C137 78 118 118 76 163", grosor: 4.5 },
  { d: "M152 62 C160 92 150 128 115 156", grosor: 2.5 },
  { d: "M140 48 C172 62 186 92 180 118 C176 134 150 152 116 157", grosor: 3 },
  { d: "M42 178 C80 170 112 160 135 147", grosor: 2.5 },
];

/**
 * El globo del logo dibujándose trazo a trazo (clase `trazo-globo` en `globals.css`). Pinta con
 * `currentColor`: el color lo pone quien lo usa, con tokens (`text-marca-500`), y sigue al acento elegido.
 */
export function GloboAnimado({ className }: { className?: string }) {
  return (
    <svg
      viewBox="20 25 185 165"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      aria-hidden
      className={cn("size-24", className)}
    >
      {TRAZOS.map((t, i) => (
        <path
          key={t.d}
          d={t.d}
          strokeWidth={t.grosor}
          pathLength={1}
          className="trazo-globo"
          style={{ "--i": i } as React.CSSProperties}
        />
      ))}
    </svg>
  );
}

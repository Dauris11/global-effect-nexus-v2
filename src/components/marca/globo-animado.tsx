import { GLOBO_TRAZOS, GLOBO_VIEWBOX } from "@/lib/marca/globo-trazos";
import { cn } from "@/lib/utils";

/**
 * El globo del logo dibujándose trazo a trazo (clase `trazo-globo` en `globals.css`). Pinta con
 * `currentColor`: el color lo pone quien lo usa, con tokens (`text-marca-500`), y sigue al acento elegido.
 */
export function GloboAnimado({ className }: { className?: string }) {
  return (
    <svg
      viewBox={GLOBO_VIEWBOX}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      aria-hidden
      className={cn("size-24", className)}
    >
      {GLOBO_TRAZOS.map((t, i) => (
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

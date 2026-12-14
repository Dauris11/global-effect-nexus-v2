import type { LucideIcon } from "@/components/ui/icon";

import { clasesDeClave } from "@/lib/paleta-ampliada";
import { cn } from "@/lib/utils";

type Base = { icon: LucideIcon; title: string; description?: string; className?: string };

/**
 * Estado vacío (docs/ux-rules.md §8): icono, una frase de qué pasa y UN botón con la
 * acción siguiente. Si el rol no puede actuar, `readOnly` permite omitirla, y entonces
 * `description` debería decir a quién pedirla. El tipo lo exige: sin `action` no compila
 * salvo con `readOnly`.
 */
export function EmptyState(props: Base & ({ action: React.ReactNode; readOnly?: false } | { readOnly: true; action?: React.ReactNode })) {
  const { icon: Icono, title, description, action, className } = props;
  const color = clasesDeClave(title);

  // Ilustración ligera (dic 2026, estilo cálido): el icono dentro de dos halos del tono, en vez del
  // círculo gris; anima al vacío sin dibujos que pesen ni distraigan.
  return (
    <div className={cn("flex flex-col items-center rounded-card border border-linea bg-card px-6 py-12 text-center", className)}>
      <span aria-hidden className={cn("flex size-24 items-center justify-center rounded-full", color.suave)}>
        <span className={cn("flex size-16 items-center justify-center rounded-full border-4 bg-card", color.borde, color.texto)}>
          <Icono className="size-7" strokeWidth={1.75} />
        </span>
      </span>
      <p className="mt-5 text-[17px] font-bold text-tinta">{title}</p>
      {description && <p className="text-meta mt-1 max-w-md">{description}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

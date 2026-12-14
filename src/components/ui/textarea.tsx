import { cn } from "@/lib/utils";

/**
 * Campo de texto largo. Los expedientes lo usan mucho: historia de vida,
 * situación familiar, situación económica, amonestaciones.
 */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        // 16px en móvil: por debajo de eso Safari en iOS amplía al enfocar y no
        // deshace el zoom al salir. Ver el mismo apunte en `input.tsx`.
        "campo flex field-sizing-content h-auto pointer-coarse:h-auto min-h-24 w-full rounded-area py-3",
        // Forma, alto, fondo, foco, deshabilitado e inválido (borde SEMAFORO, docs/09 §2.3) salen de
        // la utilidad `campo` de globals.css: la misma que usan los campos nativos sueltos.
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };

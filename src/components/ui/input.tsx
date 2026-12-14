import { CampoFechaHora, type TipoFecha } from "@/components/ui/campo-fecha";
import { cn } from "@/lib/utils";

const TIPOS_FECHA = new Set<string>(["date", "time", "datetime-local", "month"]);

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  // Fecha y hora llevan el selector del portal: el del navegador no se puede pintar con la marca.
  if (type && TIPOS_FECHA.has(type)) return <CampoFechaHora type={type as TipoFecha} className={className} {...props} />;

  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        // 16px en móvil y 14px a partir de `sm`. Safari en iOS hace zoom al
        // enfocar cualquier campo de menos de 16px, y al salir NO vuelve atrás:
        // el usuario se queda con la página ampliada y desplazada. Los 14px del
        // diseño se conservan desde tablet para arriba, que es donde no pasa.
        "campo file:text-foreground flex w-full py-2",
        "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium",
        // Forma, alto, fondo, foco, deshabilitado e inválido (borde SEMAFORO, docs/09 §2.3) salen de
        // la utilidad `campo` de globals.css: la misma que usan los campos nativos sueltos.
        className,
      )}
      {...props}
    />
  );
}

export { Input };

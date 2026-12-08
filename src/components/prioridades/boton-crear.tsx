"use client";

import { ChevronDown } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { variantesBoton } from "@/components/ui/button-variantes";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
/** Solo datos serializables: un componente de icono no cruza de servidor a cliente. */
type Opcion = { clave: string; href: string };

/**
 * El único botón primario de `/inicio`, dividido: el texto hace la acción principal (la primera opción,
 * p. ej. abrir el formulario de nueva solicitud) y la flecha abre el resto. Antes todo el botón era el
 * menú, y «Nueva solicitud» del menú llevaba al listado: dos clics de más para lo más frecuente.
 */
export function BotonCrear({ etiqueta, opciones }: { etiqueta: "newRequest" | "register"; opciones: readonly Opcion[] }) {
  const t = useTranslations("priorities");
  const [principal, ...resto] = opciones;

  if (!principal) return null;

  return (
    <div className="inline-flex">
      <Link href={principal.href} className={cn(variantesBoton({ variant: "default" }), resto.length > 0 && "rounded-r-none")}>
        {t(`primary.${etiqueta}`)}
      </Link>
      {resto.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon"
              aria-label={t("primary.more")}
              className="rounded-l-none border-l border-background/30"
            >
              <ChevronDown aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {resto.map((o) => (
              <DropdownMenuItem key={o.clave} asChild>
                <Link href={o.href}>{t(`quick.${o.clave}`)}</Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

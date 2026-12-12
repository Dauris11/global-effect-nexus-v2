"use client";

import { Copy, ExternalLink, MoreHorizontal, Video } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { abrirVentanaLlamada, enlaceSeguro, proveedorDeEnlace, urlParaNavegador } from "@/lib/enlaces-llamada";

/**
 * «Unirse» a una reunión o clase en línea. En computadora abre la llamada en una ventana
 * del portal (sin barras, encima de la página); en el teléfono y en la app instalada sigue
 * el enlace normal, porque Meet, Zoom y Teams lo pasan a su app, que es lo que funciona ahí.
 * Es un `<a>` de verdad: sin JavaScript, o si la ventana se bloquea, abre en pestaña.
 */
export function BotonUnirseLlamada({
  enlace,
  clave,
  etiqueta,
  tamano = "default",
  variante = "default",
}: {
  enlace: string | null | undefined;
  /** Id de la reunión o clase: un segundo clic trae al frente la misma ventana. */
  clave: string;
  /** Texto del botón; por defecto «Unirse por <plataforma>». */
  etiqueta?: string;
  tamano?: "default" | "sm";
  variante?: "default" | "outline";
}) {
  const t = useTranslations("llamadas");
  const avisar = useToast();
  const seguro = enlaceSeguro(enlace);

  if (!seguro) return null;

  const destino = urlParaNavegador(seguro);
  const texto = etiqueta ?? t("unirse", { proveedor: t(`proveedores.${proveedorDeEnlace(seguro)}`) });

  const alPulsar = (evento: React.MouseEvent<HTMLAnchorElement>) => {
    const enVentana =
      window.matchMedia("(pointer: fine) and (min-width: 768px)").matches &&
      !window.matchMedia("(display-mode: standalone)").matches;

    if (!enVentana) return;

    evento.preventDefault();
    // Sin `await` antes: fuera del clic, el bloqueador de ventanas la frena.
    if (!abrirVentanaLlamada(seguro, clave)) {
      window.open(destino, "_blank", "noopener");
      avisar({ titulo: t("bloqueada") });
    }
  };

  const copiar = () => {
    void navigator.clipboard
      ?.writeText(seguro)
      .then(() => avisar({ titulo: t("copiado") }))
      .catch(() => {});
  };

  return (
    <div className="inline-flex items-center gap-1">
      <Button asChild size={tamano} variant={variante}>
        <a href={destino} target="_blank" rel="noopener noreferrer" onClick={alPulsar}>
          <Video className="size-4" aria-hidden />
          {texto}
        </a>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size={tamano === "sm" ? "icon-sm" : "icon"} aria-label={t("copiar")} title={t("copiar")}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={copiar}>
            <Copy className="size-4" />
            {t("copiar")}
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={destino} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-4" />
              {t("abrirPestana")}
            </a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

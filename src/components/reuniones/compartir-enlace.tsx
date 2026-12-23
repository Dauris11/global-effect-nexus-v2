"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Copy, Share2 } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { enlaceDeReunionAction } from "@/server/reuniones/sala-acciones";

/**
 * Compartir una reunión de la sala del portal. El enlace se enseña siempre, además de copiarlo: después de esperar al
 * servidor algunos navegadores ya no dejan escribir en el portapapeles.
 */
export function CompartirEnlace({ reunionId, titulo }: { reunionId: string; titulo: string }) {
  const t = useTranslations("llamadas.compartirEnlace");
  const avisar = useToast();
  const [enlace, setEnlace] = useState<string | null>(null);

  const pedir = async () => {
    const r = await enlaceDeReunionAction(reunionId).catch(() => ({ token: undefined }));

    if (!r.token) return void avisar({ titulo: t("error") });
    setEnlace(`${window.location.origin}/reunion/${r.token}`);
  };
  const copiar = async () => {
    await navigator.clipboard.writeText(enlace!).then(
      () => avisar({ titulo: t("copiado") }),
      () => avisar({ titulo: t("copiaAMano") }),
    );
  };

  return (
    <>
      <Button type="button" variant="outline" onClick={pedir}>
        <Share2 className="size-4" />
        {t("boton")}
      </Button>
      <Dialog open={enlace !== null} onOpenChange={(v) => !v && setEnlace(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("titulo")}</DialogTitle>
            <DialogDescription>{t("titulo")}</DialogDescription>
          </DialogHeader>
          <p className="text-body text-tinta-2">{t("ayuda")}</p>
          <Input readOnly value={enlace ?? ""} aria-label={t("titulo")} onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2 max-sm:[&>button]:flex-1">
            <Button type="button" size="lg" onClick={copiar}>
              <Copy className="size-4" />
              {t("copiar")}
            </Button>
            {enlace && "share" in navigator && (
              <Button type="button" size="lg" variant="outline" onClick={() => void navigator.share({ title: titulo, url: enlace }).catch(() => undefined)}>
                <Share2 className="size-4" />
                {t("enviar")}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

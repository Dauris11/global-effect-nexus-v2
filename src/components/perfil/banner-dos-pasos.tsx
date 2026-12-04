"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Info, X } from "@/components/ui/icon";

const CLAVE = "ge-banner-2p-descartado";

const suscribir = (aviso: () => void) => {
  window.addEventListener("storage", aviso);
  return () => window.removeEventListener("storage", aviso);
};

/**
 * Recordatorio de Mi perfil para activar la verificación en dos pasos (ronda 4). Se puede descartar: el
 * recordatorio que no se va es el del Inicio, que además se pospone. Lo descartado vive en el aparato
 * (localStorage), no en la base: no es una preferencia de la cuenta.
 */
export function BannerDosPasos() {
  const t = useTranslations("segundoPaso");
  const descartado = useSyncExternalStore(suscribir, () => localStorage.getItem(CLAVE) === "1", () => true);

  if (descartado) return null;

  return (
    <div role="status" className="flex items-start gap-3 rounded-card bg-marca-50 p-3 text-marca-700">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
      <a href="#seguridad" className="flex-1 text-sm font-medium hover:underline">
        {t("avisoActivar")}
      </a>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={t("descartarAviso")}
        title={t("descartarAviso")}
        onClick={() => {
          localStorage.setItem(CLAVE, "1");
          window.dispatchEvent(new StorageEvent("storage", { key: CLAVE }));
        }}
      >
        <X />
      </Button>
    </div>
  );
}

"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

/** Lanza la app al cargar. El botón queda por si el navegador pide un clic o la persona cerró su pregunta. */
export function AbrirApp({ enlace }: { enlace: string }) {
  const t = useTranslations("auth.abrirApp");

  useEffect(() => {
    window.location.href = enlace;
  }, [enlace]);

  return (
    <div className="mt-8 space-y-4">
      <Button asChild size="lg" className="w-full">
        <a href={enlace}>{t("boton")}</a>
      </Button>
      <p className="text-sm text-tinta-2">{t("ayuda")}</p>
    </div>
  );
}

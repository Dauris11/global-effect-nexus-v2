"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { useLectura } from "@/components/expedientes/papel/use-lectura";
import { Button } from "@/components/ui/button";
import { FileScan, Loader2 } from "@/components/ui/icon";
import { useRouter } from "@/i18n/navigation";

/** El récord de este estudiante se está leyendo; al terminar la página se repinta con sus notas. */
export function LeyendoRecord({ id, enCola }: { id: string; enCola: boolean }) {
  const t = useTranslations("precalificacion");
  const router = useRouter();
  const { fallidos, leer } = useLectura(enCola ? [id] : [], () => router.refresh(), "/api/habitudes/precalificacion");
  const fallo = fallidos.has(id);

  useEffect(() => {
    if (enCola) return;
    const reloj = window.setInterval(() => router.refresh(), 10_000);

    return () => window.clearInterval(reloj);
  }, [enCola, router]);

  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-card border border-linea bg-card p-5">
      {!fallo && <Loader2 aria-hidden className="size-5 shrink-0 animate-spin text-marca-500" />}
      <p className="text-body min-w-0 flex-1">{t(fallo ? "noSeLeyo" : "revision.leyendo")}</p>
      {fallo && (
        <Button type="button" variant="outline" size="sm" onClick={() => void leer(id)}>
          <FileScan aria-hidden />
          {t("leer")}
        </Button>
      )}
    </div>
  );
}

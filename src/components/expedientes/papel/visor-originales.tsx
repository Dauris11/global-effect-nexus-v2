"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, ExternalLink, FileQuestion, ZoomIn, ZoomOut } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { Original } from "@/server/expedientes/borradores";

/** El papel, al lado del formulario: una página a la vez, con ampliar para la letra difícil. */
export function VisorOriginales({ paginas }: { paginas: readonly Original[] }) {
  const t = useTranslations("expedientesPapel.visor");
  const [actual, setActual] = useState(0);
  const [grande, setGrande] = useState(false);
  const pagina = paginas[actual];

  if (!pagina) return null;

  return (
    <section aria-label={t("titulo")} className="flex h-[60dvh] flex-col overflow-hidden rounded-card border border-linea bg-card lg:h-[calc(100dvh-8rem)]">
      <div className="flex items-center gap-1 border-b border-linea px-2 py-1.5">
        {paginas.length > 1 && (
          <>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={t("anterior")} disabled={actual === 0} onClick={() => setActual(actual - 1)}>
              <ChevronLeft />
            </Button>
            <span className="text-meta whitespace-nowrap tabular-nums" aria-live="polite">{t("de", { n: actual + 1, total: paginas.length })}</span>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={t("siguiente")} disabled={actual === paginas.length - 1} onClick={() => setActual(actual + 1)}>
              <ChevronRight />
            </Button>
          </>
        )}
        <p className="text-meta min-w-0 flex-1 truncate px-2">{pagina.nombre}</p>
        {pagina.mime !== "application/pdf" && (
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t(grande ? "reducir" : "ampliar")} aria-pressed={grande} onClick={() => setGrande(!grande)}>
            {grande ? <ZoomOut /> : <ZoomIn />}
          </Button>
        )}
        {pagina.enlace && (
          <Button asChild variant="ghost" size="icon-sm" aria-label={t("otraPestana")}>
            <a href={pagina.enlace} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
            </a>
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-muted">
        {!pagina.enlace ? (
          <p className="text-body flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-tinta-2">
            <FileQuestion aria-hidden className="size-5" />
            {t("noDisponible")}
          </p>
        ) : pagina.mime === "application/pdf" ? (
          <iframe key={pagina.id} src={pagina.enlace} title={pagina.nombre} className="size-full" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- enlace firmado y privado: el optimizador lo guardaría en su caché
          <img src={pagina.enlace} alt={t("pagina", { n: actual + 1 })} className={cn("mx-auto", grande ? "w-[200%] max-w-none" : "w-full")} />
        )}
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { FileSpreadsheet, FileText, Loader2, Printer, Table2 } from "@/components/ui/icon";

export type ValorExportable = string | number | null;

type Tabla = { titulo: string; columnas: string[]; numericas: boolean[]; filas: ValorExportable[][] };

const FORMATOS = [
  { formato: "pdf", icono: FileText },
  { formato: "xlsx", icono: FileSpreadsheet },
  { formato: "docx", icono: FileText },
  { formato: "csv", icono: Table2 },
] as const;

type Formato = (typeof FORMATOS)[number]["formato"];

/**
 * Exportar el reporte ENTERO (dic 2026): cada formato a la vista, sin menú, más «Imprimir». Recoge las tablas que
 * la página ya muestra (`data-tabla-reporte`) y el período (`data-periodo-reporte`), y `/api/exportar-tabla` las
 * arma en un solo documento: lo que se exporta es exactamente lo que se ve.
 */
export function BarraExportarReporte({ titulo }: { titulo: string }) {
  // `export` viaja siempre al navegador (armazón); `reports` no.
  const t = useTranslations("export.reporte");
  const [ocupado, setOcupado] = useState<Formato | null>(null);
  const avisar = useToast();

  const descargar = async (formato: Formato) => {
    const tablas = [...document.querySelectorAll<HTMLElement>("[data-tabla-reporte]")]
      .map((el) => JSON.parse(el.dataset.tablaReporte ?? "null") as Tabla | null)
      .filter((x): x is Tabla => Boolean(x && x.columnas.length > 0));

    if (tablas.length === 0) return;
    setOcupado(formato);
    try {
      const subtitulo = document.querySelector<HTMLElement>("[data-periodo-reporte]")?.textContent?.trim() || undefined;
      const r = await fetch("/api/exportar-tabla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titulo, subtitulo, tablas, formato }),
      });

      if (!r.ok) throw new Error(String(r.status));
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");

      a.href = url;
      a.download = r.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `reporte.${formato}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Antes un fallo no decía nada: el botón dejaba de girar y ya. Ahora se avisa y se ofrece repetir.
      avisar({ titulo: t("error"), accion: { etiqueta: t("reintentar"), alPulsar: () => void descargar(formato) } });
    } finally {
      setOcupado(null);
    }
  };

  return (
    <div role="toolbar" aria-label={t("exportar")} className="no-imprimir flex flex-wrap items-center gap-2">
      <span className="text-label mr-1 font-semibold text-tinta-2">{t("exportar")}</span>
      {FORMATOS.map(({ formato, icono: Icono }) => (
        <Button key={formato} variant="secondary" size="sm" className="pointer-coarse:h-11 pointer-coarse:px-4" aria-busy={ocupado === formato} disabled={ocupado !== null} onClick={() => void descargar(formato)}>
          {ocupado === formato ? <Loader2 className="size-4 animate-spin" /> : <Icono className="size-4" />}
          {t(`formato.${formato}`)}
        </Button>
      ))}
      <Button variant="ghost" size="sm" className="pointer-coarse:h-11 pointer-coarse:px-4" onClick={() => window.print()}>
        <Printer className="size-4" />
        {t("imprimir")}
      </Button>
    </div>
  );
}

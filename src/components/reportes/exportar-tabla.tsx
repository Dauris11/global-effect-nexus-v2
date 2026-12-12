"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2, Table2 } from "@/components/ui/icon";

export type ValorExportable = string | number | null;

const FORMATOS = [
  { formato: "xlsx", icono: FileSpreadsheet },
  { formato: "pdf", icono: FileText },
  { formato: "docx", icono: FileText },
  { formato: "csv", icono: Table2 },
] as const;

/**
 * «Exportar» de una tabla de reporte: manda lo que se ve a `/api/exportar-tabla` y descarga el archivo. Excel va
 * primero porque es lo que más se pide de un reporte.
 */
export function ExportarTabla({
  titulo,
  subtitulo,
  columnas,
  numericas,
  filas,
}: {
  titulo: string;
  subtitulo?: string;
  columnas: readonly string[];
  numericas: readonly boolean[];
  filas: readonly (readonly ValorExportable[])[];
}) {
  const t = useTranslations("export");
  const [ocupado, setOcupado] = useState(false);

  const descargar = async (formato: (typeof FORMATOS)[number]["formato"]) => {
    setOcupado(true);
    try {
      const r = await fetch("/api/exportar-tabla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titulo, subtitulo, columnas, numericas, filas, formato }),
      });

      if (!r.ok) return;
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");

      a.href = url;
      a.download = (r.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1]) ?? `reporte.${formato}`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={ocupado || filas.length === 0}>
          {ocupado ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
          {t("button")}
          <ChevronDown className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {FORMATOS.map(({ formato, icono: Icono }) => (
          <DropdownMenuItem key={formato} onSelect={() => void descargar(formato)}>
            <Icono />
            {t(`download.${formato}`)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

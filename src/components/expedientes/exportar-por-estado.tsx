"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { MenuExportar, type DocumentoExportable } from "@/components/compartido/menu-exportar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileSpreadsheet, FileText, Printer, Table2 } from "@/components/ui/icon";
import { enlaceExportar, type FormatoExportacion } from "@/lib/exportar";
import { cn } from "@/lib/utils";

const FORMATOS: readonly { formato: FormatoExportacion; icono: typeof FileText }[] = [
  { formato: "pdf", icono: FileText },
  { formato: "xlsx", icono: FileSpreadsheet },
  { formato: "docx", icono: FileText },
  { formato: "csv", icono: Table2 },
];

/**
 * El «Exportar» de la lista: los documentos de siempre y, al final, la lista por estado (20 dic 2026): uno, varios o todos, sin depender de los filtros de la
 * pantalla. Sale una tabla por estado (una hoja por estado en Excel). Nada elegido = todos.
 */
export function ExportarExpedientes({ documentos, conteos }: { documentos: readonly DocumentoExportable[]; conteos: readonly { estado: string; etiqueta: string; n: number }[] }) {
  const t = useTranslations("records.exportarEstados");
  const te = useTranslations("export");
  const [abierto, setAbierto] = useState(false);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const todos = elegidos.length === 0;
  const total = conteos.filter((c) => todos || elegidos.includes(c.estado)).reduce((a, c) => a + c.n, 0);
  const params = { estados: elegidos.join(",") };
  const alternar = (e: string) => setElegidos((xs) => (xs.includes(e) ? xs.filter((x) => x !== e) : [...xs, e]));

  return (
    <>
    <MenuExportar documentos={documentos} extra={{ etiqueta: t("boton"), alElegir: () => setAbierto(true) }} />
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("titulo")}</DialogTitle>
        </DialogHeader>

        <fieldset className="space-y-2">
          <legend className="text-label mb-2 text-tinta-2">{t("ayuda")}</legend>
          <label className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3", todos ? "border-marca-500 bg-marca-50" : "border-linea")}>
            <input type="checkbox" checked={todos} onChange={() => setElegidos([])} className="size-4 accent-marca-500" />
            <span className="text-body flex-1 font-medium text-tinta">{t("todos")}</span>
            <span className="text-meta text-tinta-2">{conteos.reduce((a, c) => a + c.n, 0)}</span>
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            {conteos.map((c) => (
              <label key={c.estado} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3", elegidos.includes(c.estado) ? "border-marca-500 bg-marca-50" : "border-linea")}>
                <input type="checkbox" checked={elegidos.includes(c.estado)} onChange={() => alternar(c.estado)} className="size-4 accent-marca-500" />
                <span className="text-body min-w-0 flex-1 text-tinta">{c.etiqueta}</span>
                <span className="text-meta text-tinta-2">{c.n}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <p className="text-label text-tinta-2" aria-live="polite">
          {t("resumen", { n: total })}
        </p>

        <DialogFooter className="flex-wrap gap-2 sm:justify-start">
          <Button asChild variant="outline" size="sm" className="max-sm:min-h-11">
            <a href={enlaceExportar("expedientes", params, "pdf", true)} target="_blank" rel="noopener noreferrer">
              <Printer className="size-4" />
              {te("viewPrint")}
            </a>
          </Button>
          {FORMATOS.map(({ formato, icono: Icono }) => (
            <Button key={formato} asChild variant="outline" size="sm" className="max-sm:min-h-11">
              <a href={enlaceExportar("expedientes", params, formato)}>
                <Icono className="size-4" />
                {formato.toUpperCase()}
              </a>
            </Button>
          ))}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}

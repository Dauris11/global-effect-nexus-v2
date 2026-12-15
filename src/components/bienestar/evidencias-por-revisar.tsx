"use client";

import { useState, useTransition } from "react";
import { Check, FileText, Loader2, X } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { esImagen, type EvidenciaServicio } from "@/lib/servicio-mensual";
import { revisarEvidenciaServicio } from "@/server/bienestar/evidencias-acciones";

import { Paginado } from "@/components/app/paginado";
export type EvidenciaConNombre = EvidenciaServicio & { nombre: string };

/**
 * Evidencias del mes que esperan decisión, encima de la planilla.
 *
 * Cada una se abre en un panel con la vista previa grande (foto o PDF) y ahí se aprueba o se
 * rechaza; rechazar pide el motivo, que es lo que el estudiante verá. Aprobar marca el servicio en
 * la planilla (lo hace el servidor en la misma transacción).
 */
export function EvidenciasPorRevisar({ evidencias }: { evidencias: EvidenciaConNombre[] }) {
  const t = useTranslations("servicioMensual");
  const [abierta, setAbierta] = useState<EvidenciaConNombre | null>(null);
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();

  if (evidencias.length === 0) return null;

  const cerrar = () => {
    setAbierta(null);
    setRechazando(false);
    setMotivo("");
    setAviso(null);
  };

  const decidir = (decision: "aprobada" | "rechazada") => {
    if (!abierta) return;

    empezar(async () => {
      const datos = new FormData();

      datos.set("id", abierta.id);
      datos.set("decision", decision);
      datos.set("motivo", motivo);

      const r = await revisarEvidenciaServicio({ estado: "inicial" }, datos);

      if (r.estado === "ok") cerrar();
      else setAviso(r.estado === "ya_revisada" ? t("admin.yaRevisada") : r.estado === "no_permitido" ? t("admin.sinPermiso") : t("errorGeneral"));
    });
  };

  return (
    <section aria-labelledby="evidencias-titulo" className="space-y-3 print:hidden">
      <h2 id="evidencias-titulo" className="text-section font-semibold">
        {t("admin.porRevisar")} <span className="text-tinta-3">({evidencias.length})</span>
      </h2>

      <ul className="flex gap-3 overflow-x-auto pb-1">
        <Paginado como="item">{evidencias.map((e) => (
          <li key={e.id} className="w-56 shrink-0">
            <button
              type="button"
              onClick={() => setAbierta(e)}
              className="block w-full rounded-card text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Card className="overflow-hidden p-0 transition-shadow hover:shadow-elevada">
                {e.url && esImagen(e.archivo_tipo) ? (
                  // eslint-disable-next-line @next/next/no-img-element -- enlace firmado y con caducidad
                  <img src={e.url} alt="" className="h-32 w-full object-cover" />
                ) : (
                  <span className="flex h-32 items-center justify-center bg-muted text-tinta-2">
                    <FileText aria-hidden className="size-8" />
                  </span>
                )}
                <span className="block space-y-0.5 p-3">
                  <span className="text-label block truncate font-semibold text-tinta">{e.nombre}</span>
                  {e.descripcion && <span className="text-meta block truncate">{e.descripcion}</span>}
                </span>
              </Card>
            </button>
          </li>
        ))}</Paginado>
      </ul>

      <Sheet open={abierta !== null} onOpenChange={(v) => !v && cerrar()}>
        <SheetContent className="flex flex-col">
          {abierta && (
            <>
              <header className="border-b border-linea px-6 pt-6 pr-16 pb-4">
                <SheetTitle className="text-section">{abierta.nombre}</SheetTitle>
                <SheetDescription className="text-meta mt-1">{abierta.descripcion ?? t("admin.vistaPrevia")}</SheetDescription>
              </header>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {abierta.url && esImagen(abierta.archivo_tipo) ? (
                  // eslint-disable-next-line @next/next/no-img-element -- enlace firmado y con caducidad
                  <img src={abierta.url} alt={t("admin.vistaPrevia")} className="w-full rounded-card border border-linea object-contain" />
                ) : abierta.url ? (
                  <iframe src={abierta.url} title={t("admin.vistaPrevia")} className="h-[60vh] w-full rounded-card border border-linea" />
                ) : null}

                {rechazando && (
                  <div className="space-y-1.5">
                    <label htmlFor="motivo-rechazo" className="text-label font-semibold">
                      {t("admin.motivoRechazo")}
                    </label>
                    <Textarea id="motivo-rechazo" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} rows={3} maxLength={500} autoFocus />
                  </div>
                )}

                {aviso && (
                  <p role="alert" className="text-label text-status-danger-fg">
                    {aviso}
                  </p>
                )}
              </div>

              <footer className="flex justify-end gap-2 border-t border-linea px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                {rechazando ? (
                  <Button type="button" variant="secondary" disabled={pendiente || !motivo.trim()} onClick={() => decidir("rechazada")}>
                    {pendiente ? <Loader2 className="animate-spin" /> : <X />}
                    {t("admin.confirmarRechazo")}
                  </Button>
                ) : (
                  <>
                    <Button type="button" variant="ghost" onClick={() => setRechazando(true)}>
                      <X />
                      {t("admin.rechazar")}
                    </Button>
                    <Button type="button" disabled={pendiente} onClick={() => decidir("aprobada")}>
                      {pendiente ? <Loader2 className="animate-spin" /> : <Check />}
                      {t("admin.aprobar")}
                    </Button>
                  </>
                )}
              </footer>
            </>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}

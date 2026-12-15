"use client";

import { CheckCircle2, CircleSlash, Loader2, Pencil, Power, Save } from "lucide-react";
import { useTranslations } from "next-intl";

import { SELECT } from "@/components/contabilidad/comun";
import { AvisoEstado, useAccionConfig } from "@/components/contabilidad/configuracion/aviso-estado";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ReglaRetencion } from "@/lib/contabilidad/retenciones-dgii";
import { INSIGNIA_SEMAFORO, TARJETA } from "@/lib/paleta";
import { guardarRetencionFactura } from "@/server/contabilidad/configuracion/acciones";

import { Paginado } from "@/components/app/paginado";
/** Porcentaje como se escribe (0.054 → «5.4»), sin ceros de más. */
const porcentajeDe = (tasa: number) => String(Number((tasa * 100).toFixed(3)));

/**
 * Parámetros legales › Retenciones de factura: la lista de ISR e ITBIS que se ofrece al registrar
 * una factura de proveedor. Se edita el nombre, el porcentaje, la base legal y a quién aplica; el
 * código interno no cambia (lo guardan las facturas ya registradas). No se borra: se desactiva.
 */
export function ListaRetencionesFactura({
  retenciones,
  puedeEditar,
  alEditar,
  alCambiarEstado,
}: {
  retenciones: readonly ReglaRetencion[];
  puedeEditar: boolean;
  alEditar: (r: ReglaRetencion) => void;
  alCambiarEstado: (r: ReglaRetencion) => void;
}) {
  const t = useTranslations("contab.config.parametros");

  return (
    <div className="space-y-6">
      {(["isr", "itbis"] as const).map((impuesto) => {
        const delImpuesto = retenciones.filter((r) => r.impuesto === impuesto);

        if (delImpuesto.length === 0) return null;

        return (
          <section key={impuesto} className="space-y-2">
            <h3 className="text-label font-semibold text-tinta-2">{t(`retenciones.impuesto.${impuesto}`)}</h3>
            <ul className={`${TARJETA.contenido} divide-y divide-linea`}>
              <Paginado como="item">{delImpuesto.map((r) => (
                <li key={r.codigo} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                  <span className="w-28 shrink-0 font-semibold tabular-nums text-tinta">{r.etiquetaTasa}</span>
                  <span className="min-w-0 flex-1 basis-60">
                    <span className="block text-sm font-medium text-tinta">{r.nombre.es}</span>
                    <span className="texto-meta block">
                      {[r.baseLegal, t(`retenciones.aplica.${r.aplicaA}`)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <Badge className={r.activo ? INSIGNIA_SEMAFORO.dentro : INSIGNIA_SEMAFORO.alerta}>
                    {r.activo ? <CheckCircle2 /> : <CircleSlash />}
                    {r.activo ? t("estado.activo") : t("estado.inactivo")}
                  </Badge>
                  {puedeEditar && (
                    <span className="inline-flex items-center gap-1">
                      <Button type="button" variant="ghost" size="sm" onClick={() => alEditar(r)}>
                        <Pencil className="size-3.5" />
                        {t("editar")}
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => alCambiarEstado(r)}>
                        {r.activo ? <CircleSlash className="size-3.5" /> : <Power className="size-3.5" />}
                        {r.activo ? t("desactivar") : t("activar")}
                      </Button>
                    </span>
                  )}
                </li>
              ))}</Paginado>
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function DialogoRetencionFactura({ retencion, alCerrar }: { retencion: ReglaRetencion | null; alCerrar: () => void }) {
  const t = useTranslations("contab.config.parametros");
  const [estado, enviar, enviando] = useAccionConfig(guardarRetencionFactura, alCerrar);

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{retencion ? t("retenciones.editar") : t("retenciones.nueva")}</DialogTitle>
        </DialogHeader>
        <form action={enviar} className="space-y-4">
          {retencion && <input type="hidden" name="codigo" value={retencion.codigo} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rf-impuesto" className="text-sm font-medium">
                {t("retenciones.campo.impuesto")}
              </Label>
              <select id="rf-impuesto" name="impuesto" className={SELECT} defaultValue={retencion?.impuesto ?? "isr"}>
                <option value="isr">{t("retenciones.impuesto.isr")}</option>
                <option value="itbis">{t("retenciones.impuesto.itbis")}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rf-porcentaje" className="text-sm font-medium">
                {t("retenciones.campo.porcentaje")}
              </Label>
              <Input
                id="rf-porcentaje"
                name="porcentaje"
                inputMode="decimal"
                required
                defaultValue={retencion ? porcentajeDe(retencion.tasa) : ""}
                placeholder="10"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rf-nombre" className="text-sm font-medium">
              {t("retenciones.campo.nombre")}
            </Label>
            <Input id="rf-nombre" name="nombre" required maxLength={200} defaultValue={retencion?.nombre.es ?? ""} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rf-nombre-en" className="text-sm font-medium">
              {t("retenciones.campo.nombreEn")}
            </Label>
            <Input
              id="rf-nombre-en"
              name="nombre_en"
              maxLength={200}
              defaultValue={retencion && retencion.nombre.en !== retencion.nombre.es ? retencion.nombre.en : ""}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rf-etiqueta" className="text-sm font-medium">
                {t("retenciones.campo.etiqueta")}
              </Label>
              <Input
                id="rf-etiqueta"
                name="etiqueta_tasa"
                maxLength={60}
                defaultValue={retencion?.etiquetaTasa ?? ""}
                placeholder={t("retenciones.campo.etiquetaEjemplo")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rf-aplica" className="text-sm font-medium">
                {t("retenciones.campo.aplicaA")}
              </Label>
              <select id="rf-aplica" name="aplica_a" className={SELECT} defaultValue={retencion?.aplicaA ?? "ambos"}>
                {(["fisica", "juridica", "ambos"] as const).map((a) => (
                  <option key={a} value={a}>
                    {t(`retenciones.aplica.${a}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rf-base" className="text-sm font-medium">
              {t("retenciones.campo.baseLegal")}
            </Label>
            <Input id="rf-base" name="base_legal" maxLength={160} defaultValue={retencion?.baseLegal ?? ""} />
          </div>

          <AvisoEstado estado={estado} />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar}>
              {t("cancelar")}
            </Button>
            <Button type="submit" cargando={enviando}>
              {enviando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {t("guardar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

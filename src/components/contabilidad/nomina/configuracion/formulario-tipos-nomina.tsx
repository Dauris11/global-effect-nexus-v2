"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { AvisoError } from "@/components/contabilidad/comun";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Interruptor } from "@/components/ui/interruptor";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import { useRouter } from "@/i18n/navigation";
import { FRECUENCIAS_NOMINA, type FrecuenciaNomina } from "@/lib/contabilidad/nomina-configuracion";
import { guardarTiposNominaAction } from "@/server/contabilidad/nomina/configuracion/acciones";
import type { TipoNomina } from "@/server/contabilidad/nomina/configuracion/consultas";

import { CLASE_INPUT_CIFRA, SeccionConfig } from "./seccion-config";

const MESES = Array.from({ length: 12 }, (_, i) => i + 1);

/**
 * Normal y Pascual: si están activos y sus parámetros básicos. Solo
 * configuración: el cálculo de cada tipo llega en la Etapa #2.
 */
export function FormularioTiposNomina({
  tipos,
  puedeEditar,
}: {
  tipos: readonly TipoNomina[];
  puedeEditar: boolean;
}) {
  const t = useTranslations("contab.nomina.config");
  const tMeses = useTranslations("contab.presupuesto.meses");
  const router = useRouter();
  const avisar = useToast();

  const normal = tipos.find((x) => x.codigo === "normal");
  const pascual = tipos.find((x) => x.codigo === "pascual");

  const [normalActivo, setNormalActivo] = useState(normal?.activo ?? true);
  const [frecuencia, setFrecuencia] = useState<FrecuenciaNomina>(normal?.frecuencia ?? "mensual");
  const [pascualActivo, setPascualActivo] = useState(pascual?.activo ?? true);
  const [mesPago, setMesPago] = useState(String(pascual?.mesPago ?? 12));
  const [diaLimite, setDiaLimite] = useState(String(pascual?.diaLimitePago ?? 20));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Los dos tipos se guardan juntos: basta con el que tenga autor.
  const ultimo = [normal, pascual].find((x): x is TipoNomina => Boolean(x?.actualizadoPor));
  const ayuda = ultimo
    ? [t("tipos.ayuda"), t("tipos.actualizado", { nombre: ultimo.actualizadoPor ?? "", fecha: ultimo.actualizadoEn })]
    : t("tipos.ayuda");

  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      const res = await guardarTiposNominaAction({
        normal: { activo: normalActivo, frecuencia },
        pascual: { activo: pascualActivo, mesPago: Number(mesPago), diaLimitePago: Number(diaLimite) },
      });
      if (!res.ok) {
        setError(t(`errores.${res.error}`));
        return;
      }
      avisar({ titulo: t("guardadoOk") });
      router.refresh();
    } finally {
      setGuardando(false);
    }
  }

  return (
    <SeccionConfig titulo={t("tipos.titulo")} ayuda={ayuda} etiquetaAyuda={t("masInformacion")}>
      <div className="space-y-4">
        <div className="divide-y divide-linea">
          {/* Normal */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-3 first:pt-0">
            <div className="flex items-center gap-3">
              <Interruptor
                activo={normalActivo}
                onCambio={setNormalActivo}
                etiqueta={t("tipos.activar", { tipo: t("tipos.normal") })}
                deshabilitado={!puedeEditar}
              />
              <span className="font-semibold text-tinta">{t("tipos.normal")}</span>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="tipo-frecuencia" className="text-xs font-medium text-tinta-2">
                {t("tipos.frecuencia")}
              </Label>
              <Select
                value={frecuencia}
                onValueChange={(v) => setFrecuencia(v as FrecuenciaNomina)}
                disabled={!puedeEditar}
              >
                <SelectTrigger id="tipo-frecuencia" className="h-9 w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FRECUENCIAS_NOMINA.map((f) => (
                    <SelectItem key={f} value={f}>
                      {t(`tipos.frecuencias.${f}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Pascual */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-3">
            <div className="flex items-center gap-3">
              <Interruptor
                activo={pascualActivo}
                onCambio={setPascualActivo}
                etiqueta={t("tipos.activar", { tipo: t("tipos.pascual") })}
                deshabilitado={!puedeEditar}
              />
              <span className="font-semibold text-tinta">{t("tipos.pascual")}</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <Label htmlFor="tipo-mes-pago" className="text-xs font-medium text-tinta-2">
                  {t("tipos.mesPago")}
                </Label>
                <Select value={mesPago} onValueChange={setMesPago} disabled={!puedeEditar}>
                  <SelectTrigger id="tipo-mes-pago" className="h-9 w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MESES.map((m) => (
                      <SelectItem key={m} value={String(m)}>
                        {tMeses(String(m))}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <Label htmlFor="tipo-dia-limite" className="text-xs font-medium text-tinta-2">
                    {t("tipos.diaLimite")}
                  </Label>
                  <TooltipAyuda texto={t("tipos.diaLimiteAyuda")} etiqueta={t("masInformacion")} />
                </span>
                <Input
                  id="tipo-dia-limite"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  value={diaLimite}
                  disabled={!puedeEditar}
                  onChange={(e) => {
                    setError(null);
                    setDiaLimite(e.target.value);
                  }}
                  className={`${CLASE_INPUT_CIFRA} w-20`}
                />
              </div>
            </div>
          </div>
        </div>

        {error && <AvisoError>{error}</AvisoError>}

        {puedeEditar && (
          <div className="flex justify-end border-t border-linea pt-4">
            <Button type="button" variant="primary" size="md" cargando={guardando} disabled={guardando} onClick={guardar}>
              <Save className="size-4" />
              {t("tipos.guardarTipos")}
            </Button>
          </div>
        )}
      </div>
    </SeccionConfig>
  );
}

"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { AvisoError } from "@/components/contabilidad/comun";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import { useRouter } from "@/i18n/navigation";
import {
  TASA_POR_DEFECTO,
  TASAS_NOMINA,
  type ClaveTasaNomina,
} from "@/lib/contabilidad/nomina-configuracion";
import { guardarTasasNominaAction } from "@/server/contabilidad/nomina/configuracion/acciones";
import type { TasaNomina } from "@/server/contabilidad/nomina/configuracion/consultas";

import { CLASE_INPUT_CIFRA, SeccionConfig } from "./seccion-config";

import { Paginado } from "@/components/app/paginado";
const FILAS = ["afp", "sfs", "riesgo", "infotep"] as const;

/** Porcentaje legible de una fracción, sin ceros de más (0.071 → «7.1»). */
function porcentajeDe(fraccion: number): string {
  return String(Math.round(fraccion * 1_000_000) / 10_000);
}

/**
 * AFP y SFS (empleado y empleador), Riesgo laboral e INFOTEP (empleador). Cada
 * cambio rige desde la fecha elegida: las nóminas ya calculadas no se mueven.
 */
export function FormularioTasasTss({
  tasas,
  hoy,
  puedeEditar,
}: {
  tasas: readonly TasaNomina[];
  hoy: string;
  puedeEditar: boolean;
}) {
  const t = useTranslations("contab.nomina.config");
  const router = useRouter();
  const avisar = useToast();

  const [valores, setValores] = useState<Record<string, string>>(() =>
    Object.fromEntries(tasas.map((tasa) => [tasa.clave, tasa.porcentaje ?? ""])),
  );
  const [vigenteDesde, setVigenteDesde] = useState(hoy);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function celda(grupo: (typeof FILAS)[number], quien: "empleado" | "empleador") {
    const def = TASAS_NOMINA.find((x) => x.grupo === grupo && x.quien === quien);
    if (!def) return <span className="block pr-3 text-right text-tinta-3">{t("tss.noAplica")}</span>;
    const clave: ClaveTasaNomina = def.clave;
    const porDefecto = porcentajeDe(TASA_POR_DEFECTO[clave]);
    return (
      <Input
        inputMode="decimal"
        aria-label={`${t(`tss.${grupo}`)} · ${quien === "empleado" ? t("tss.colEmpleado") : t("tss.colEmpleador")}`}
        // Vacío en la base = el cálculo cobra el defecto: se muestra en gris para que no parezca 0 %.
        placeholder={porDefecto}
        title={valores[clave] ? undefined : t("tss.porDefecto", { valor: porDefecto })}
        value={valores[clave] ?? ""}
        disabled={!puedeEditar}
        onChange={(e) => {
          setError(null);
          setValores((prev) => ({ ...prev, [clave]: e.target.value }));
        }}
        className={`${CLASE_INPUT_CIFRA} ml-auto max-w-36`}
      />
    );
  }

  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      const res = await guardarTasasNominaAction({
        vigenteDesde,
        tasas: TASAS_NOMINA.map(({ clave }) => ({ clave, porcentaje: valores[clave] ?? "" })),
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
    <SeccionConfig titulo={t("tss.titulo")} ayuda={t("tss.ayuda")} etiquetaAyuda={t("masInformacion")}>
      <div className="space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-xs uppercase tracking-wider text-tinta-2">
              <tr className="border-b border-linea">
                <th className="px-2 py-2 text-left font-medium">{t("tss.colConcepto")}</th>
                <th className="w-44 px-2 py-2 text-right font-medium">{t("tss.colEmpleado")}</th>
                <th className="w-44 px-2 py-2 text-right font-medium">{t("tss.colEmpleador")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              <Paginado>{FILAS.map((grupo) => (
                <tr key={grupo}>
                  <td className="px-2 py-2 font-medium text-tinta">{t(`tss.${grupo}`)}</td>
                  <td className="px-2 py-2">{celda(grupo, "empleado")}</td>
                  <td className="px-2 py-2">{celda(grupo, "empleador")}</td>
                </tr>
              ))}</Paginado>
            </tbody>
          </table>
        </div>

        {error && <AvisoError>{error}</AvisoError>}

        {puedeEditar && (
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-linea pt-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1">
                <Label htmlFor="tss-vigente-desde" className="text-xs font-medium text-tinta-2">
                  {t("tss.vigenteDesde")}
                </Label>
                <TooltipAyuda texto={t("tss.vigenteDesdeAyuda")} etiqueta={t("masInformacion")} />
              </span>
              <Input
                id="tss-vigente-desde"
                type="date"
                value={vigenteDesde}
                onChange={(e) => {
                  setError(null);
                  setVigenteDesde(e.target.value);
                }}
                className="w-44 font-mono tabular-nums"
              />
            </div>
            <Button type="button" variant="primary" size="md" cargando={guardando} disabled={guardando} onClick={guardar}>
              <Save className="size-4" />
              {t("tss.guardarTasas")}
            </Button>
          </div>
        )}
      </div>
    </SeccionConfig>
  );
}

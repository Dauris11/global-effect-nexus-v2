"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAXIMO_NOTA_SANCION, MOTIVOS_SANCION, type MotivoSancion } from "@/lib/sanciones";

/** Motivo y nota: los mismos campos en el panel de la ficha, en «En riesgo» y en Estudiantes › Sanciones. */
export function CamposSancion({ motivoInicial, conCuenta }: { motivoInicial?: MotivoSancion; conCuenta: boolean | null }) {
  const t = useTranslations("sanciones");

  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="motivo_sancion">{t("campoMotivo")}</Label>
        <select id="motivo_sancion" name="motivo_sancion" required defaultValue={motivoInicial ?? ""} className="campo w-full">
          <option value="" disabled>
            {t("elegirMotivo")}
          </option>
          {MOTIVOS_SANCION.map((m) => (
            <option key={m} value={m}>
              {t(`motivo.${m}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="nota">{t("campoNota")}</Label>
        <Textarea id="nota" name="nota" required rows={6} maxLength={MAXIMO_NOTA_SANCION} placeholder={t("notaEjemplo")} />
        <p className="text-meta">{t("notaAyuda")}</p>
      </div>
      {conCuenta === false && (
        <p role="note" className="rounded-control bg-marca-50 px-3 py-2 text-sm text-marca-700">
          {t("sinCuentaAviso")}
        </p>
      )}
    </>
  );
}

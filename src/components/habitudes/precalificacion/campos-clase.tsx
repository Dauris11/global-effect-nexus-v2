"use client";

import { useTranslations } from "next-intl";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type VisitaDeOrigen = { id: string; liceo_nombre: string };

/** Dónde dan clase los estudiantes de la tanda. Desde una visita el liceo es el de la visita y no se elige. */
export function CamposClase({ prefijo, liceos, visita }: { prefijo: string; liceos: readonly { id: string; nombre: string }[]; visita: VisitaDeOrigen | null }) {
  const t = useTranslations("precalificacion.clase");

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor={`${prefijo}-liceo`}>{t("liceo")}</Label>
        {visita ? (
          <>
            <Input id={`${prefijo}-liceo`} value={visita.liceo_nombre} readOnly className="bg-muted" />
            <input type="hidden" name="visita_id" value={visita.id} />
          </>
        ) : (
          <select id={`${prefijo}-liceo`} name="liceo_id" required className="campo w-full" defaultValue={liceos.length === 1 ? liceos[0].id : ""}>
            <option value="" disabled>{t("elige")}</option>
            {liceos.map((l) => (
              <option key={l.id} value={l.id}>{l.nombre}</option>
            ))}
          </select>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefijo}-grado`}>{t("grado")}</Label>
        <Input id={`${prefijo}-grado`} name="grado" maxLength={40} defaultValue="5to Secundaria" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefijo}-seccion`}>{t("seccion")}</Label>
        <Input id={`${prefijo}-seccion`} name="seccion" maxLength={20} />
      </div>
    </div>
  );
}

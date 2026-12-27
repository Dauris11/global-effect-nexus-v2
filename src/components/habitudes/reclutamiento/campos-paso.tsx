"use client";

import { AlertCircle } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { CLASE_SELECT } from "@/components/universidades/formularios";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BANO, CASA_PROPIA, FAMILIA_FIJA, GENEROS } from "@/lib/expedientes";
import { claveDia } from "@/lib/fechas";
import { MUNICIPIOS_LA_VEGA } from "@/lib/la-vega-geografia";
import { ETIQUETA_CAMPO, INGRESOS_PADRES, LARGO_CAMPO, PASOS_RECLUTAMIENTO, TIPO_CAMPO, type FichaReclutado } from "@/lib/reclutamiento";
import { cn } from "@/lib/utils";
import type { LiceoParaReclutar } from "@/server/habitudes/reclutamiento";

const CLASE_CONTROL = "h-11 text-base sm:text-sm";

/** Los campos de UN paso del formulario guiado. Todo controlado: el padre guarda la ficha y el borrador. */
export function CamposPaso({
  paso,
  ficha,
  cambiar,
  errores,
  obligatorios,
  liceos,
  liceoFijo,
}: {
  paso: number;
  ficha: FichaReclutado;
  cambiar: (campo: string, valor: string) => void;
  errores: readonly string[];
  obligatorios: readonly string[];
  liceos: readonly LiceoParaReclutar[];
  /** Nombre del liceo cuando viene de la precalificación: ahí se reclutó y no se cambia. */
  liceoFijo: string | null;
}) {
  const t = useTranslations("habitudes.recruitment");
  const tr = useTranslations("records");
  const definicion = PASOS_RECLUTAMIENTO[paso];
  const simples = definicion.campos.filter((c) => ETIQUETA_CAMPO[c]);

  const opciones = (campo: string): { value: string; label: string }[] => {
    if (campo === "liceo_id") {
      return liceos.map((l) => ({ value: l.id, label: l.asignadoAMi ? `${l.nombre} ${t("fields.schoolAssigned")}` : l.nombre }));
    }
    if (campo === "genero") return GENEROS.map((g) => ({ value: g, label: tr(`gender.${g}`) }));
    if (campo === "casa_propia") return CASA_PROPIA.map((v) => ({ value: v, label: tr(`house.${v}`) }));
    if (campo === "ingreso_padres") return INGRESOS_PADRES.map((v) => ({ value: v, label: t(`ingresos.${v}`) }));
    if (campo === "bano_dentro") return BANO.map((v) => ({ value: v, label: tr(`bathroom.${v}`) }));

    return MUNICIPIOS_LA_VEGA.map((m) => ({ value: m.nombre, label: m.nombre }));
  };

  const control = (campo: string) => {
    const id = `rec-${campo}`;
    const invalido = errores.includes(campo);
    const comun = {
      id,
      name: campo,
      value: ficha[campo] ?? "",
      "aria-invalid": invalido || undefined,
      "aria-required": obligatorios.includes(campo) || undefined,
      "aria-describedby": invalido ? `${id}-error` : undefined,
    };
    const tipo = TIPO_CAMPO[campo] ?? "texto";

    if (campo === "liceo_id" && liceoFijo) {
      return <Input {...comun} value={liceoFijo} readOnly className={cn(CLASE_CONTROL, "bg-muted")} />;
    }
    if (tipo === "opciones") {
      return (
        <select {...comun} onChange={(e) => cambiar(campo, e.target.value)} className={cn(CLASE_SELECT, "aria-invalid:border-status-danger")}>
          {(campo !== "liceo_id" || !ficha.liceo_id) && <option value="">—</option>}
          {opciones(campo).map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      );
    }
    if (tipo === "area") {
      return (
        <Textarea
          {...comun}
          rows={4}
          maxLength={LARGO_CAMPO[campo]}
          onChange={(e) => cambiar(campo, e.target.value)}
          className="text-base sm:text-sm"
        />
      );
    }

    return (
      <Input
        {...comun}
        type={tipo === "fecha" ? "date" : tipo === "numero" ? "number" : tipo === "tel" ? "tel" : tipo === "email" ? "email" : "text"}
        inputMode={tipo === "numero" ? "numeric" : tipo === "tel" ? "tel" : undefined}
        min={tipo === "numero" ? 0 : undefined}
        max={tipo === "numero" ? 30 : campo === "fecha_nacimiento" ? claveDia() : undefined}
        maxLength={LARGO_CAMPO[campo]}
        onChange={(e) => cambiar(campo, e.target.value)}
        className={CLASE_CONTROL}
      />
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {simples.map((campo) => {
          const ancho = TIPO_CAMPO[campo] === "area" || ["nombre", "liceo_id", "direccion", "programa"].includes(campo);

          return (
            <div key={campo} className={cn("space-y-1.5", ancho && "sm:col-span-2")}>
              <Label htmlFor={`rec-${campo}`} className="flex flex-wrap items-center gap-2">
                {t(`fields.${ETIQUETA_CAMPO[campo]}`)}
                {obligatorios.includes(campo) && <span className="text-meta font-normal text-tinta-3">{t("required")}</span>}
              </Label>
              {control(campo)}
              {errores.includes(campo) && (
                <p id={`rec-${campo}-error`} className="text-meta flex items-center gap-1 text-status-danger">
                  <AlertCircle aria-hidden className="size-4" />
                  {t("fieldRequired")}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {definicion.clave === "family" && (
        <div className="space-y-3">
          <p className="text-label font-semibold">{t("familyMembers")}</p>
          <p className="text-meta text-tinta-2">{t("familyHint")}</p>
          {FAMILIA_FIJA.map((p) => (
            <fieldset key={p} className="grid gap-3 rounded-card border border-linea p-3 sm:grid-cols-2">
              <legend className="text-label px-1 font-semibold">{tr(`relation.${p}`)}</legend>
              {(["nombre", "edad", "telefono", "profesion"] as const).map((parte) => {
                const campo = `${p}_${parte}`;

                return (
                  <div key={campo} className="space-y-1.5">
                    <Label htmlFor={`rec-${campo}`}>{tr(`family.${parte === "nombre" ? "name" : parte === "edad" ? "age" : parte === "telefono" ? "phone" : "occupation"}`)}</Label>
                    <Input
                      id={`rec-${campo}`}
                      value={ficha[campo] ?? ""}
                      onChange={(e) => cambiar(campo, e.target.value)}
                      type={parte === "edad" ? "number" : parte === "telefono" ? "tel" : "text"}
                      inputMode={parte === "edad" ? "numeric" : parte === "telefono" ? "tel" : undefined}
                      min={parte === "edad" ? 0 : undefined}
                      max={parte === "edad" ? 120 : undefined}
                      maxLength={parte === "nombre" ? 160 : parte === "telefono" ? 40 : 120}
                      className={CLASE_CONTROL}
                    />
                  </div>
                );
              })}
            </fieldset>
          ))}
        </div>
      )}
    </div>
  );
}

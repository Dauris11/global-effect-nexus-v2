"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { AlertTriangle } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TransporteHorario, TransporteParada, TransporteViaje } from "@/lib/transporte";

/** Lo que el chofer casi nunca toca: otro viaje, la parada a mano, el odómetro y la avería. */
export function OpcionesChofer({
  viajeActivo,
  horarioId,
  horariosDisponibles,
  paradas,
  cargando,
  alCambiarHorario,
  alCambiarParadaManual,
  odometro,
  alCambiarOdometro,
  alAbrirIncidencia,
}: {
  viajeActivo: TransporteViaje | null;
  horarioId: string;
  horariosDisponibles: TransporteHorario[];
  paradas: TransporteParada[];
  cargando: boolean;
  alCambiarHorario: (id: string) => void;
  alCambiarParadaManual: (paradaId: string) => void;
  odometro: string;
  alCambiarOdometro: (valor: string) => void;
  alAbrirIncidencia: () => void;
}) {
  const t = useTranslations("transport");

  return (
    <div className="space-y-4">
      {!viajeActivo ? (
        <div className="space-y-2">
          <Label htmlFor="chofer-viaje">{t("selectTrip")}</Label>
          <Select value={horarioId} onValueChange={alCambiarHorario} disabled={cargando}>
            <SelectTrigger id="chofer-viaje" className="w-full">
              <SelectValue placeholder={t("chooseTripPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              {horariosDisponibles.map((h) => (
                <SelectItem key={h.id} value={h.id}>
                  {h.nombre} ({h.hora_salida})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <>
          <Button type="button" size="lg" variant="outline" onClick={alAbrirIncidencia} disabled={cargando} className="w-full">
            <AlertTriangle className="size-4" />
            {t("reportBreakdownButton")}
          </Button>
          {paradas.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="chofer-parada">{t("manualStopSelectorLabel")}</Label>
              <Select value={viajeActivo.parada_actual_id ?? undefined} onValueChange={alCambiarParadaManual} disabled={cargando}>
                <SelectTrigger id="chofer-parada" className="w-full">
                  <SelectValue placeholder={t("selectStopPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {paradas.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.orden}. {p.nombre} {p.referencia ? `(${p.referencia})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </>
      )}

      <div className="space-y-2">
        <Label htmlFor="chofer-odometro">{t(viajeActivo ? "combustible.odometroLlegada" : "combustible.odometroSalida")}</Label>
        <Input
          id="chofer-odometro"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={odometro}
          onChange={(e) => alCambiarOdometro(e.target.value)}
          className="font-mono tabular-nums"
        />
      </div>
    </div>
  );
}

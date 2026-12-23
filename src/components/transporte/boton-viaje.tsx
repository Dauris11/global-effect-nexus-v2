"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Clock, Moon, Play, Square } from "@/components/ui/icon";
import type { TransporteHorario, TransporteViaje } from "@/lib/transporte";

/** Nombres que se leen de un vistazo; el resto está en «Más opciones». */
const MAX_NOMBRES = 4;

/**
 * El único botón que el chofer necesita. Cuando no se puede tocar dice por qué, y terminar pide confirmar: en el
 * tablero de la guagua se toca sin querer.
 */
export function BotonViaje({
  viaje,
  horario,
  faltan,
  activaA,
  cargando,
  alIniciar,
  alTerminar,
}: {
  viaje: TransporteViaje | null;
  /** Nulo: hoy no quedan viajes. */
  horario: TransporteHorario | null;
  /** Quienes aún no marcan «Terminé» en el viaje de la noche. */
  faltan: string[];
  /** Hora desde la que se puede iniciar; nulo si ya se puede. */
  activaA: string | null;
  cargando: boolean;
  alIniciar: () => void;
  alTerminar: () => void;
}) {
  const t = useTranslations("transport");
  const [confirmando, setConfirmando] = useState(false);

  if (!viaje && !horario) {
    return (
      <Card className="items-center gap-3 p-8 text-center">
        <Moon aria-hidden className="size-6 text-marca-500" />
        <h2 className="text-page font-bold text-tinta">{t("noMoreTrips")}</h2>
      </Card>
    );
  }

  const espera = !viaje && faltan.length > 0;
  const temprano = !viaje && !espera && activaA !== null;

  return (
    <Card className="gap-5 p-5 text-center sm:p-8">
      <div className="space-y-2">
        {viaje && (
          <div className="flex justify-center">
            <StatusBadge status={viaje.estado} label={t(`driverStatus.${viaje.estado}` as never)} />
          </div>
        )}
        <h2 className="text-page font-bold text-tinta">{viaje?.horario_nombre ?? horario?.nombre}</h2>
        <p className="flex items-center justify-center gap-2 text-section text-tinta-2">
          <Clock aria-hidden className="size-5" />
          {viaje?.hora_salida ?? horario?.hora_salida}
        </p>
      </div>

      <Button
        type="button"
        variant={viaje ? "destructive" : "default"}
        disabled={espera || temprano}
        cargando={cargando}
        onClick={viaje ? () => setConfirmando(true) : alIniciar}
        className="h-40 w-full flex-col gap-3 rounded-hoja text-2xl font-bold"
      >
        {viaje ? <Square aria-hidden className="size-12! fill-current" /> : <Play aria-hidden className="size-12! fill-current" />}
        {t(viaje ? "finishTrip" : "startTrip")}
      </Button>

      <p aria-live="polite" className="text-section text-tinta-2 empty:hidden">
        {espera
          ? t("waitingFor", {
              n: faltan.length,
              nombres: faltan.slice(0, MAX_NOMBRES).join(", ") + (faltan.length > MAX_NOMBRES ? "…" : ""),
            })
          : temprano
            ? t("activatesAt", { hora: activaA ?? "" })
            : null}
      </p>

      <DialogoConfirmacion
        abierto={confirmando}
        alCambiar={setConfirmando}
        titulo={t("finishTripConfirm")}
        etiquetaConfirmar={t("finishTripYes")}
        etiquetaCancelar={t("finishTripNo")}
        destructivo
        cargando={cargando}
        alConfirmar={() => {
          setConfirmando(false);
          alTerminar();
        }}
      />
    </Card>
  );
}

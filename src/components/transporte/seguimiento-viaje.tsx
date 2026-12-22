"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle, Bus, CheckCircle2, Clock, Flag, MapPin } from "@/components/ui/icon";
import type { TransporteParada, TransporteViaje } from "@/lib/transporte";
import type { EstadoEspera } from "@/lib/transporte-espera";
import { cn } from "@/lib/utils";
import { MapaRutaInteractivo } from "./mapa-ruta-interactivo";
import { TarjetaEspera } from "./tarjeta-espera";

/**
 * El transporte visto como el seguimiento de un pedido: arriba en qué va el viaje (esperando, en camino,
 * llegó) con la próxima parada, debajo el mapa propio con la guagua avanzando y, de noche, la espera a que
 * todos estén listos. La posición se relee cada 4 s de la misma API pública que usa la puerta `/transporte`.
 */

type Viaje = TransporteViaje & { paradas?: TransporteParada[] };

export function SeguimientoViaje({
  viajeInicial,
  paradas,
  vivienda,
  miParada,
  esperas,
}: {
  viajeInicial: Viaje | null;
  paradas: TransporteParada[];
  vivienda: { lat: number; lng: number; direccion: string | null } | null;
  miParada: string | null;
  esperas: EstadoEspera[];
}) {
  const t = useTranslations("transport.seguimiento");
  const [viaje, setViaje] = useState(viajeInicial);
  const vivo = viaje?.estado === "en_curso" || viaje?.estado === "averiado";

  useEffect(() => {
    if (!viaje?.id || !vivo) return;
    const id = setInterval(async () => {
      try {
        const r = await fetch(`/api/transporte/posicion?viajeId=${viaje.id}`);
        if (r.ok) {
          const datos = await r.json();
          if (datos?.id) setViaje((previo) => (previo ? { ...previo, ...datos } : datos));
        }
      } catch {
        // Un corte de red momentáneo: la guagua se queda donde iba hasta la próxima lectura.
      }
    }, 4000);
    return () => clearInterval(id);
  }, [viaje?.id, vivo]);

  const paso = !viaje || viaje.estado === "programado" || viaje.estado === "cancelado" ? 0 : viaje.estado === "completado" ? 2 : 1;
  const actual = paradas.findIndex((p) => p.id === viaje?.parada_actual_id);
  const proxima = vivo ? (paradas[actual + 1] ?? null) : null;
  const minutos = proxima && actual >= 0 ? Math.max(1, proxima.minutos_estimados - paradas[actual].minutos_estimados) : null;
  const guagua = vivo && viaje?.lat_actual != null && viaje?.lng_actual != null ? { lat: viaje.lat_actual, lng: viaje.lng_actual } : null;

  const titulo =
    viaje?.estado === "averiado" ? t("averiado") : paso === 1 ? t("enCamino") : paso === 2 ? t("llego") : t("aunNoSale");
  const pasos = [
    { icono: Clock, texto: t("pasoEsperando") },
    { icono: Bus, texto: t("pasoEnCamino") },
    { icono: Flag, texto: t("pasoLlego") },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-marca-500 text-white">
              {viaje?.estado === "averiado" ? <AlertCircle className="size-5" aria-hidden /> : <Bus className="size-5" aria-hidden />}
            </span>
            <div className="min-w-0 flex-1" aria-live="polite">
              <h2 className="text-section font-semibold text-tinta">{titulo}</h2>
              {viaje && <p className="text-meta">{t("viaje", { viaje: viaje.horario_nombre, hora: viaje.hora_salida.slice(0, 5) })}</p>}
            </div>
          </div>

          <ol className="grid grid-cols-3 gap-2" aria-label={t("pasosAria")}>
            {pasos.map(({ icono: Icono, texto }, i) => (
              <li key={texto} className="space-y-1.5" aria-current={i === paso ? "step" : undefined}>
                <span className={cn("block h-1.5 rounded-full", i <= paso ? "bg-marca-500" : "bg-linea")} />
                <span className={cn("flex items-center gap-1.5 text-label", i === paso ? "font-semibold text-tinta" : "text-tinta-2")}>
                  {i < paso ? <CheckCircle2 className="size-4 text-marca-600" aria-hidden /> : <Icono className="size-4" aria-hidden />}
                  {texto}
                </span>
              </li>
            ))}
          </ol>

          {proxima && (
            <p className="flex items-center gap-2 rounded-control bg-marca-50 p-3 text-sm text-marca-700">
              <MapPin className="size-4 shrink-0" aria-hidden />
              {minutos ? t("proximaMin", { parada: proxima.nombre, min: minutos }) : t("proxima", { parada: proxima.nombre })}
            </p>
          )}
        </CardContent>
      </Card>

      {esperas.map((e) => (
        <TarjetaEspera key={e.horarioId} inicial={e} />
      ))}

      <MapaRutaInteractivo paradas={paradas} guagua={guagua} enCamino={vivo} paradaDestacada={miParada} vivienda={vivienda} />
      {vivo && !guagua && <p className="text-meta">{t("sinGps")}</p>}
    </div>
  );
}

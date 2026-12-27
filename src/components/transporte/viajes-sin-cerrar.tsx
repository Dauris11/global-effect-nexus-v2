"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Bus, Check } from "@/components/ui/icon";
import { fechaCorta } from "@/lib/fechas";
import { cerrarViajeSinCerrar, leerViajesSinCerrar } from "@/server/transporte/acciones";
import type { ViajeSinCerrar } from "@/server/transporte/viaje";

/**
 * Viajes de días pasados que nadie terminó. Se cierran aparte del viaje del día: abrirlos en el botón grande volvería a
 * encender el GPS. Sin ninguno no ocupa sitio.
 */
export function ViajesSinCerrar({ conChofer = false }: { conChofer?: boolean }) {
  const t = useTranslations("transport");
  const idioma = useLocale() === "en" ? "en" : "es";
  const [viajes, setViajes] = useState<ViajeSinCerrar[]>([]);
  const [cerrando, setCerrando] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vigente = true;

    void leerViajesSinCerrar()
      .then((lista) => vigente && setViajes(lista))
      .catch(() => null);

    return () => {
      vigente = false;
    };
  }, []);

  const cerrar = async (id: string) => {
    setFallo(false);
    setCerrando(id);
    const r = await cerrarViajeSinCerrar(id).catch(() => ({ ok: false }));

    setCerrando(null);
    if (r.ok) setViajes((lista) => lista.filter((v) => v.id !== id));
    else setFallo(true);
  };

  if (viajes.length === 0) return null;

  return (
    <Card className="gap-3 p-4 sm:p-5">
      <h2 className="text-section font-semibold">{t("unclosed.title")}</h2>
      {fallo && (
        <p role="alert" className="rounded-control bg-tinta px-3 py-2 text-sm text-background">
          {t("actionError")}
        </p>
      )}
      <ul className="divide-y divide-linea">
        {viajes.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Bus aria-hidden className="size-5 shrink-0 text-tinta-3" />
              <div className="min-w-0">
                <p className="font-semibold">{v.viaje}</p>
                <p className="text-meta">
                  {fechaCorta(v.fecha, idioma)}
                  {conChofer && ` · ${v.chofer}`}
                </p>
              </div>
            </div>
            <Button type="button" variant="outline" cargando={cerrando === v.id} disabled={cerrando !== null} onClick={() => cerrar(v.id)}>
              <Check aria-hidden />
              {t("unclosed.close")}
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

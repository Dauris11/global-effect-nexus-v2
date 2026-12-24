"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Check, Pause, Volume2 } from "@/components/ui/icon";
import { VOCES_CLOUDFLARE, type EleccionVoz, type ProveedorVoz } from "@/lib/voz";
import { elegirVozDeElly } from "@/server/ia/acciones-voz";

/**
 * Oír y elegir la voz de Elly en los dos idiomas, sea cual sea el del portal: quien elige decide también por quien lo usa en el otro.
 * Se oyen muestras guardadas (`scripts/generar-muestras-voz.ts`), que no gastan y suenan aunque este servidor no tenga las claves.
 */
export function ElegirVoz({ eleccion, suena, listos }: { eleccion: EleccionVoz; suena: ProveedorVoz | null; listos: ProveedorVoz[] }) {
  const t = useTranslations("servicios.voces");
  const avisar = useToast();
  const [sonando, setSonando] = useState<string | null>(null);
  const [guardando, guardar] = useTransition();
  const audio = useRef<HTMLAudioElement | null>(null);
  // Sin nada elegido se marca la que suena hoy.
  const proveedor = eleccion.proveedor ?? suena;

  useEffect(() => () => audio.current?.pause(), []);

  async function oir(muestra: string) {
    const sonido = (audio.current ??= new Audio());

    sonido.pause();
    if (sonando === muestra) return setSonando(null);
    sonido.onended = () => setSonando(null);
    sonido.src = `/voces/${muestra}.mp3`;
    setSonando(muestra);
    try {
      await sonido.play();
    } catch (error) {
      // Tocar otra voz antes de que cargue esta la interrumpe: no es un fallo.
      if (error instanceof DOMException && error.name === "AbortError") return;
      setSonando(null);
      avisar({ titulo: t("error") });
    }
  }

  const usar = (idioma: "es" | "en", voz: string, nombre: string) =>
    guardar(async () => {
      const r = await elegirVozDeElly(idioma, voz);

      avisar({ titulo: r === "ok" ? t("guardada", { voz: nombre }) : t(r) });
    });

  return (
    <section aria-labelledby="voz-elly" className="space-y-4 rounded-card border border-linea bg-card p-5 shadow-card">
      <div className="space-y-1">
        <h2 id="voz-elly" className="text-section">
          {t("titulo")}
        </h2>
        <p className="text-sm text-tinta-2">{t("ayuda")}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {(["es", "en"] as const).map((idioma) => (
          <div key={idioma}>
            <h3 className="text-label font-semibold">{t(`idioma.${idioma}`)}</h3>
            <ul className="divide-y divide-linea">
              {[
                ...VOCES_CLOUDFLARE[idioma].map((v) => ({ id: v.id, nombre: v.nombre, detalle: `${t(`genero.${v.genero}`)} · ${t(`acento.${v.acento}`)}` })),
                { id: "elevenlabs", nombre: "ElevenLabs", detalle: t("actual") },
              ].map((v) => {
                const muestra = `${idioma}-${v.id}`;
                const elegida = v.id === "elevenlabs" ? proveedor === "elevenlabs" : proveedor === "cloudflare" && eleccion[idioma] === v.id;

                return (
                  <li key={v.id} className="flex items-center gap-3 py-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={t(sonando === muestra ? "parar" : "oir", { voz: v.nombre })}
                      onClick={() => void oir(muestra)}
                    >
                      {sonando === muestra ? <Pause aria-hidden className="size-4" /> : <Volume2 aria-hidden className="size-4" />}
                    </Button>
                    <div className="min-w-0 flex-1">
                      <p className="text-body font-medium">{v.nombre}</p>
                      <p className="text-meta text-tinta-2">{v.detalle}</p>
                    </div>
                    {elegida ? (
                      <span className="inline-flex items-center gap-1.5 px-3 text-label font-semibold text-marca-700">
                        <Check aria-hidden className="size-4" />
                        {t("elegida")}
                      </span>
                    ) : (
                      <Button type="button" variant="ghost" size="sm" disabled={guardando} aria-label={t("usar", { voz: v.nombre })} onClick={() => usar(idioma, v.id, v.nombre)}>
                        {t("usarCorto")}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {eleccion.proveedor && !listos.includes(eleccion.proveedor) && <p className="text-sm text-tinta-2">{t("espera")}</p>}
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Volume2 } from "@/components/ui/icon";
import { VOCES_CLOUDFLARE } from "@/lib/voz";
import type { ProveedorVoz } from "@/server/ia/voz";

/** La misma frase con cada voz disponible, para elegir oyendo y no por el nombre. */
export function CompararVoces({ idioma, actual, listos }: { idioma: "es" | "en"; actual: ProveedorVoz | null; listos: ProveedorVoz[] }) {
  const t = useTranslations("servicios.voces");
  const avisar = useToast();
  const [cargando, setCargando] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  // Lo ya oído se guarda: repetir una voz para compararla no vuelve a gastar, y en Safari el segundo toque suena seguro.
  const oidas = useRef(new Map<string, string>());

  useEffect(() => {
    const guardadas = oidas.current;

    return () => {
      audio.current?.pause();
      guardadas.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const voces = [
    ...(listos.includes("elevenlabs") ? [{ id: "elevenlabs", proveedor: "elevenlabs", voz: undefined, nombre: "ElevenLabs" }] : []),
    ...(listos.includes("cloudflare")
      ? VOCES_CLOUDFLARE[idioma].map((v) => ({ id: v, proveedor: "cloudflare", voz: v, nombre: v[0].toUpperCase() + v.slice(1) }))
      : []),
  ];

  async function oir({ id, proveedor, voz }: (typeof voces)[number]) {
    const sonido = (audio.current ??= new Audio());

    sonido.pause();
    setCargando(id);
    try {
      if (!oidas.current.has(id)) {
        const r = await fetch("/api/ia/voz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ texto: t("frase"), proveedor, voz }),
        });

        if (!r.ok) throw new Error(String(r.status));
        oidas.current.set(id, URL.createObjectURL(await r.blob()));
      }
      sonido.src = oidas.current.get(id)!;
      await sonido.play();
    } catch {
      avisar({ titulo: t("error") });
    } finally {
      setCargando(null);
    }
  }

  return (
    <section aria-labelledby="comparar-voces" className="space-y-3 rounded-card border border-linea bg-card p-5 shadow-card">
      <h2 id="comparar-voces" className="text-section">
        {t("titulo")}
      </h2>
      {voces.length > 0 && (
        <>
          <p className="text-sm text-tinta-2">{t("ayuda")}</p>
          <div className="flex flex-wrap gap-2">
            {voces.map((v) => (
              <Button key={v.id} type="button" variant="outline" disabled={cargando !== null} aria-busy={cargando === v.id} onClick={() => void oir(v)}>
                <Volume2 aria-hidden className="size-4" />
                {v.id === "elevenlabs" && actual === "elevenlabs" ? `${v.nombre} (${t("enUso")})` : v.nombre}
              </Button>
            ))}
          </div>
        </>
      )}
      {!listos.includes("cloudflare") && <p className="text-sm text-tinta-2">{t("falta")}</p>}
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { AlertCircle, Camera, CheckCircle2, Info, Loader2, X } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { escanearPase } from "@/server/bienestar/reunion-mensual-acciones";

type Lectura = Awaited<ReturnType<typeof escanearPase>>;

/** La cámara lee el mismo código muchas veces por segundo mientras está delante. */
const REPETIDO_MS = 5_000;

/** Escáner continuo: se queda abierto y lee un pase tras otro, que es como se recibe a la gente en la puerta. */
export function EscanerPases({ onPresente }: { onPresente: (estudianteId: string, hora: string) => void }) {
  const t = useTranslations("servicioMensual.lista");
  const [camara, setCamara] = useState<"cerrada" | "abriendo" | "abierta" | "fallo">("cerrada");
  const [lectura, setLectura] = useState<Lectura | null>(null);
  const lector = useRef<Html5Qrcode | null>(null);
  const ocupado = useRef(false);
  const ultimo = useRef({ texto: "", en: 0 });
  const vivo = useRef(true);

  const cerrar = async () => {
    const l = lector.current;

    lector.current = null;
    if (l?.isScanning) await l.stop().catch(() => {});
    if (vivo.current) setCamara("cerrada");
  };

  useEffect(() => {
    vivo.current = true;

    return () => {
      vivo.current = false;
      const l = lector.current;

      lector.current = null;
      if (l?.isScanning) l.stop().catch(() => {});
    };
  }, []);

  const leer = async (texto: string) => {
    if (ocupado.current || (texto === ultimo.current.texto && Date.now() - ultimo.current.en < REPETIDO_MS)) return;
    ocupado.current = true;
    const r = await escanearPase(texto).catch((): Lectura => ({ estado: "error" }));

    // Un fallo de conexión no cuenta como leído: si el pase sigue delante, se intenta otra vez.
    ultimo.current = { texto: r.estado === "error" ? "" : texto, en: Date.now() };
    ocupado.current = false;
    if (!vivo.current) return;
    setLectura(r);
    navigator.vibrate?.(r.estado === "ok" ? 120 : [80, 60, 80]);
    if (r.estado === "ok" || r.estado === "ya") onPresente(r.estudianteId, r.hora);
  };

  const abrir = async () => {
    setCamara("abriendo");
    setLectura(null);

    try {
      const { Html5Qrcode } = await import("html5-qrcode");

      if (!vivo.current) return;
      const l = new Html5Qrcode("lector-pases");

      lector.current = l;
      await l.start({ facingMode: "environment" }, { fps: 10, qrbox: (w, h) => ({ width: Math.min(w, h) * 0.75, height: Math.min(w, h) * 0.75 }) }, (texto) => void leer(texto), () => {});
      if (!vivo.current) await l.stop().catch(() => {});
      else setCamara("abierta");
    } catch (error) {
      console.error("[escáner] no se pudo abrir la cámara", error);
      lector.current = null;
      if (vivo.current) setCamara("fallo");
    }
  };

  const bien = lectura?.estado === "ok";
  const ya = lectura?.estado === "ya";

  return (
    <div className="space-y-4">
      <div id="lector-pases" className={cn("overflow-hidden rounded-card bg-muted", camara !== "abierta" && camara !== "abriendo" && "hidden")} />

      <div aria-live="assertive" role="status">
        {lectura && (
          <div className={cn("flex items-start gap-3 rounded-control p-4 text-left", bien ? "bg-status-success-bg text-status-success-fg" : ya ? "bg-marca-50 text-marca-700" : "bg-tinta text-background")}>
            {bien ? <CheckCircle2 aria-hidden className="size-6 shrink-0" /> : ya ? <Info aria-hidden className="size-6 shrink-0" /> : <AlertCircle aria-hidden className="size-6 shrink-0" />}
            <div className="min-w-0">
              {"nombre" in lectura ? (
                <>
                  <p className="text-section font-semibold break-words">{lectura.nombre}</p>
                  <p className="text-label">
                    {[lectura.grupo && t("grupo", { n: lectura.grupo }), t(bien ? "llego" : "yaEstaba", { hora: lectura.hora || "—" })].filter(Boolean).join(" · ")}
                  </p>
                </>
              ) : (
                <p className="text-label">{t(`fallo.${lectura.estado as "desconocido"}`)}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {camara === "fallo" && (
        <p role="alert" className="text-label text-tinta-2">
          {t("sinCamara")}
        </p>
      )}
      {camara === "abierta" ? (
        <Button type="button" variant="outline" className="w-full" onClick={() => void cerrar()}>
          <X aria-hidden />
          {t("cerrarCamara")}
        </Button>
      ) : (
        <Button type="button" size="lg" className="w-full" disabled={camara === "abriendo"} onClick={() => void abrir()}>
          {camara === "abriendo" ? <Loader2 aria-hidden className="animate-spin" /> : <Camera aria-hidden />}
          {t("escanear")}
        </Button>
      )}
    </div>
  );
}

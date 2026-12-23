"use client";

import { useEffect, useState, useTransition } from "react";
import QRCode from "qrcode";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Check, QrCode, Search, X } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { BLANCO, TINTA } from "@/lib/paleta";
import { cn } from "@/lib/utils";
import { marcarServicio } from "@/server/bienestar/acciones";
import { alternarLista, estadoDeLista, type EstadoLista } from "@/server/bienestar/asistencia-acciones";

type Convocado = { id: string; nombre: string; grupo: number | null; excusado: boolean };

const CADA_MS = 5_000;

/**
 * Pasar lista en la reunión mensual. A la izquierda, el QR que el estudiante abre con su teléfono (cambia solo); a la
 * derecha, la lista por grupo para marcar con el dedo desde la tableta a quien no trae teléfono. Las dos vías escriben
 * la misma marca y la lista se refresca mientras van llegando.
 */
export function ListaReunion({ mes, convocados, inicial }: { mes: string; convocados: readonly Convocado[]; inicial: EstadoLista }) {
  const t = useTranslations("servicioMensual.lista");
  const avisar = useToast();
  const [estado, setEstado] = useState(inicial);
  const [imagen, setImagen] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [guardando, setGuardando] = useState<ReadonlySet<string>>(new Set());
  const [ocupado, empezar] = useTransition();
  const presentes = new Set(estado.presentes);

  useEffect(() => {
    let vivo = true;
    const cada = setInterval(async () => {
      if (document.hidden) return;
      const nuevo = await estadoDeLista(mes).catch(() => null);

      if (vivo && nuevo) setEstado(nuevo);
    }, CADA_MS);

    return () => {
      vivo = false;
      clearInterval(cada);
    };
  }, [mes]);

  useEffect(() => {
    let vivo = true;

    if (!estado.codigo) return;
    QRCode.toDataURL(`${window.location.origin}/asistencia/${mes}/${estado.codigo}`, { width: 640, margin: 2, color: { dark: TINTA, light: BLANCO }, errorCorrectionLevel: "M" })
      .then((url) => vivo && setImagen(url))
      .catch((error) => console.error("[lista] no se pudo dibujar el QR", error));

    return () => {
      vivo = false;
    };
  }, [estado.codigo, mes]);

  const alternar = (abrir: boolean) =>
    empezar(async () => {
      const nuevo = await alternarLista(mes, abrir).catch(() => null);

      if (nuevo) setEstado(nuevo);
      else avisar({ titulo: t("error") });
    });

  const marcar = async (id: string) => {
    const asiste = !presentes.has(id);
    const poner = (dentro: boolean) => setEstado((e) => ({ ...e, presentes: dentro ? [...new Set([...e.presentes, id])] : e.presentes.filter((x) => x !== id) }));
    const datos = new FormData();

    datos.set("estudiante", id);
    datos.set("mes", mes);
    datos.set("reunion", asiste ? "1" : "0");
    poner(asiste);
    setGuardando((g) => new Set(g).add(id));
    const r = await marcarServicio({ estado: "inicial" }, datos).catch(() => ({ estado: "error" as const }));

    setGuardando((g) => new Set([...g].filter((x) => x !== id)));
    if (r.estado !== "ok") {
      // Una marca que no se guardó no puede quedarse puesta.
      poner(!asiste);
      avisar({ titulo: t("error") });
    }
  };

  const buscado = texto.trim().toLowerCase();
  const visibles = convocados.filter((c) => !buscado || c.nombre.toLowerCase().includes(buscado));
  const grupos = [...new Set(visibles.map((c) => c.grupo))];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <Card className="space-y-4 p-5 text-center">
        <p aria-live="polite" className="text-kpi">
          {t("cuantos", { n: convocados.filter((c) => presentes.has(c.id)).length, total: convocados.length })}
        </p>
        {estado.codigo ? (
          <>
            {imagen && (
              // eslint-disable-next-line @next/next/no-img-element -- imagen generada en el navegador
              <img src={imagen} alt={t("qrAlt")} className="mx-auto w-full max-w-96 rounded-control" />
            )}
            <p className="text-body text-tinta-2">{t("instruccion")}</p>
            <Button type="button" variant="outline" disabled={ocupado} onClick={() => alternar(false)}>
              <X aria-hidden />
              {t("cerrar")}
            </Button>
          </>
        ) : (
          <>
            <p className="text-body text-tinta-2">{t("ayuda")}</p>
            <Button type="button" size="lg" disabled={ocupado} onClick={() => alternar(true)}>
              <QrCode aria-hidden />
              {t("abrir")}
            </Button>
          </>
        )}
      </Card>

      <div className="space-y-5">
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-tinta-3" />
          <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={t("buscar")} aria-label={t("buscar")} className="pl-10" />
        </div>
        {grupos.map((grupo) => (
          <section key={grupo ?? "sin"} className="space-y-2">
            <h2 className="text-section font-semibold">{grupo === null ? t("sinGrupo") : t("grupo", { n: grupo })}</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {visibles
                .filter((c) => c.grupo === grupo)
                .map((c) => {
                  const esta = presentes.has(c.id);

                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        aria-pressed={esta}
                        disabled={guardando.has(c.id)}
                        onClick={() => marcar(c.id)}
                        className={cn(
                          "flex min-h-14 w-full items-center gap-3 rounded-control border px-4 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                          esta ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea bg-card text-tinta",
                        )}
                      >
                        <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border", esta ? "border-marca-500 bg-marca-500 text-white" : "border-linea-fuerte")}>
                          {esta && <Check aria-hidden className="size-4" />}
                        </span>
                        <span className="min-w-0 flex-1 font-medium">{c.nombre}</span>
                        {c.excusado && !esta && <span className="text-meta">{t("excusado")}</span>}
                      </button>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { EscanerPases } from "@/components/bienestar/escaner-pases";
import { Card } from "@/components/ui/card";
import { Check, Search } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Convocado } from "@/server/bienestar/reunion-mensual";
import { asistenciaAlMomento, marcarAsistencia } from "@/server/bienestar/reunion-mensual-acciones";

const CADA_MS = 8_000;

/**
 * La lista de la reunión: el escáner (solo ese día) y los convocados por grupo, para marcar a mano a quien no trae su
 * pase. Se refresca sola porque puede haber varias personas del equipo recibiendo a la vez.
 */
export function ListaReunion({ mes, inicial, modo }: { mes: string; inicial: readonly Convocado[]; modo: "hoy" | "pasada" | "futura" }) {
  const t = useTranslations("servicioMensual.lista");
  const avisar = useToast();
  const [lista, setLista] = useState(inicial);
  const [texto, setTexto] = useState("");
  const [guardando, setGuardando] = useState<ReadonlySet<string>>(new Set());
  /** Cuenta los cambios de aquí: una respuesta pedida antes de marcar no puede borrar la marca. */
  const cambios = useRef(0);
  const editable = modo !== "futura";

  useEffect(() => {
    if (modo !== "hoy") return;
    let vivo = true;
    const cada = setInterval(async () => {
      if (document.hidden) return;
      const antes = cambios.current;
      const nueva = await asistenciaAlMomento(mes).catch(() => null);

      if (vivo && nueva && antes === cambios.current) setLista(nueva);
    }, CADA_MS);

    return () => {
      vivo = false;
      clearInterval(cada);
    };
  }, [mes, modo]);

  const poner = (id: string, cambio: Partial<Convocado>) => {
    cambios.current++;
    setLista((l) => l.map((c) => (c.id === id ? { ...c, ...cambio } : c)));
  };

  const marcar = async (c: Convocado) => {
    poner(c.id, { asistio: !c.asistio, hora: null, por: null });
    setGuardando((g) => new Set(g).add(c.id));
    const r = await marcarAsistencia(c.id, mes, !c.asistio).catch(() => "error" as const);

    setGuardando((g) => new Set([...g].filter((x) => x !== c.id)));
    // Una marca que no se guardó no puede quedarse puesta.
    if (r === "ok") cambios.current++;
    else {
      poner(c.id, c);
      avisar({ titulo: t(r === "aun_no" ? "fallo.aun_no" : "error") });
    }
  };

  const buscado = texto.trim().toLowerCase();
  const visibles = lista.filter((c) => !buscado || c.nombre.toLowerCase().includes(buscado));
  const grupos = [...new Set(visibles.map((c) => c.grupo))];
  const excusados = lista.filter((c) => c.excusado && !c.asistio).length;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <Card className="space-y-4 p-5 text-center lg:sticky lg:top-20">
        <div aria-live="polite">
          <p className="text-kpi">{t("cuantos", { n: lista.filter((c) => c.asistio).length, total: lista.length })}</p>
          {excusados > 0 && <p className="text-meta">{t("excusados", { n: excusados })}</p>}
        </div>
        {modo === "hoy" ? <EscanerPases onPresente={(id, hora) => poner(id, { asistio: true, hora })} /> : <p className="text-body text-tinta-2">{t(modo === "futura" ? "antes" : "despues")}</p>}
      </Card>

      <div className="space-y-5">
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-tinta-3" />
          <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={t("buscar")} aria-label={t("buscar")} className="pl-10" />
        </div>
        {visibles.length === 0 && <p className="text-meta">{t("nadie")}</p>}
        {grupos.map((grupo) => (
          <section key={grupo ?? "sin"} className="space-y-2">
            <h2 className="text-section font-semibold">{grupo === null ? t("sinGrupo") : t("grupo", { n: grupo })}</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {visibles
                .filter((c) => c.grupo === grupo)
                .map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-pressed={c.asistio}
                      disabled={!editable || guardando.has(c.id)}
                      onClick={() => marcar(c)}
                      className={cn(
                        "flex min-h-14 w-full items-center gap-3 rounded-control border px-4 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        c.asistio ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea bg-card text-tinta",
                      )}
                    >
                      <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border", c.asistio ? "border-marca-500 bg-marca-500 text-white" : "border-linea-fuerte")}>
                        {c.asistio && <Check aria-hidden className="size-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{c.nombre}</span>
                        {c.asistio && c.hora && <span className="text-meta block">{[c.hora, c.por].filter(Boolean).join(" · ")}</span>}
                      </span>
                      {c.excusado && !c.asistio && <span className="text-meta">{t("excusado")}</span>}
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

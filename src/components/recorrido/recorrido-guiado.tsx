"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useTranslations } from "next-intl";
import { useEffect, useState, type CSSProperties } from "react";

import { Button } from "@/components/ui/button";
import { ArrowUpRight, X } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { aplazarRecorrido, guardarAvanceRecorrido } from "@/server/recorrido/acciones";
import type { PasoListo } from "@/server/recorrido/consultas";

type Marco = { top: number; left: number; width: number; height: number };

/** Lo que tarda la hoja del menú en subir en el teléfono (260 ms), con margen: mientras, el marco la sigue. */
const SEGUIMIENTO_MS = 500;
const AIRE = 5;
const esMovil = () => window.matchMedia("(max-width: 767px)").matches;

/** El elemento de ese paso que de verdad se ve: Elly tiene un botón de escritorio (que a ratos se aparta) y otro en la barra del teléfono. */
function buscar(objetivo: string): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>("[data-recorrido]")].find((e) => {
      const r = e.getBoundingClientRect();
      const estilo = getComputedStyle(e);

      return e.dataset.recorrido === objetivo && r.width > 0 && r.height > 0 && estilo.visibility !== "hidden" && Number(estilo.opacity) > 0.5;
    }) ?? null
  );
}

/** La tarjeta va donde hay más sitio y nunca encima de lo enmarcado. Sin marco, al centro. */
function sitioDe(m: Marco | null): CSSProperties {
  const ancho = window.innerWidth;
  const alto = window.innerHeight;

  if (!m) return { top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: Math.min(400, ancho - 24), maxHeight: alto - 32 };

  if (esMovil()) {
    const abajo = alto - m.top - m.height;

    return abajo >= m.top
      ? { left: 12, right: 12, top: m.top + m.height + 14, maxHeight: abajo - 28 }
      : { left: 12, right: 12, bottom: alto - m.top + 14, maxHeight: m.top - 28 };
  }

  const lado: CSSProperties = m.left < ancho / 2 ? { left: m.left + m.width + 18 } : { right: ancho - m.left + 18 };
  const arriba = Math.max(16, m.top - AIRE);
  const abajo = Math.max(16, alto - m.top - m.height - AIRE);

  return m.top < alto / 2 ? { ...lado, width: 380, top: arriba, maxHeight: alto - arriba - 16 } : { ...lado, width: 380, bottom: abajo, maxHeight: alto - abajo - 16 };
}

/**
 * El recorrido: enmarca en amarillo cada módulo del menú y dice qué puede hacer ahí esta persona. Solo explica: la capa
 * tapa la pantalla, así que un clic no abre ni ejecuta nada. Lo visto se guarda en cada paso, y dejarlo a medias lo
 * retoma en el siguiente. Flechas para moverse y Escape para salir.
 */
export function RecorridoGuiado({ pasos, onMenu, onCerrar }: { pasos: PasoListo[]; onMenu: (abierto: boolean) => void; onCerrar: () => void }) {
  const t = useTranslations("recorridoUi");
  const [n, setN] = useState(0);
  const [marco, setMarco] = useState<Marco | null>(null);
  const paso = pasos[n];
  const ultimo = n === pasos.length - 1;
  const enMenu = Boolean(paso.objetivo?.startsWith("/"));
  const { objetivo } = paso;

  useEffect(() => {
    // En el teléfono el menú es la hoja de «Más»: se abre para los módulos y se baja para Elly y la cuenta.
    if (esMovil()) onMenu(enMenu);
    // El botón de Elly se aparta al bajar por la página y vuelve al subir un poco: sin esto no habría qué enmarcar.
    if (objetivo === "elly") window.scrollBy({ top: -8, behavior: "instant" });

    let vivo = true;
    let centrado = false;
    const inicio = performance.now();
    const medir = () => {
      const e = objetivo ? buscar(objetivo) : null;

      if (e && enMenu && !centrado) {
        e.scrollIntoView({ block: "center" });
        centrado = true;
      }
      const r = e?.getBoundingClientRect();

      setMarco((antes) => {
        if (!r) return null;
        const ahora = { top: r.top, left: r.left, width: r.width, height: r.height };

        return antes && (Object.keys(ahora) as (keyof Marco)[]).every((k) => Math.abs(antes[k] - ahora[k]) < 0.5) ? antes : ahora;
      });
    };
    const seguir = () => {
      if (!vivo) return;
      medir();
      if (performance.now() - inicio < SEGUIMIENTO_MS) requestAnimationFrame(seguir);
    };

    requestAnimationFrame(seguir);
    window.addEventListener("resize", medir);

    return () => {
      vivo = false;
      window.removeEventListener("resize", medir);
    };
  }, [objetivo, enMenu, onMenu]);

  const guardar = () => void guardarAvanceRecorrido(paso.claves).catch(() => {});
  const salir = (terminado: boolean) => {
    if (esMovil()) onMenu(false);
    if (!terminado) void aplazarRecorrido(false).catch(() => {});
    onCerrar();
  };
  const siguiente = () => {
    guardar();
    if (ultimo) salir(true);
    else setN(n + 1);
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(abierto) => !abierto && salir(false)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn("fixed inset-0 z-[90]", !marco && "bg-black/60")}>
          {marco && (
            <div
              aria-hidden
              data-marco-recorrido
              // El velo es la sombra del propio marco: así el hueco queda limpio y el amarillo cae sobre oscuro.
              className="absolute rounded-control border-[3px] border-resalte shadow-[0_0_0_9999px_rgb(0_0_0/0.6)]"
              style={{ top: marco.top - AIRE, left: marco.left - AIRE, width: marco.width + AIRE * 2, height: marco.height + AIRE * 2 }}
            />
          )}
        </DialogPrimitive.Overlay>

        <DialogPrimitive.Content
          aria-describedby={undefined}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") siguiente();
            else if (e.key === "ArrowLeft" && n > 0) setN(n - 1);
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            buscar("cuenta")?.focus();
          }}
          className="fixed z-[91] flex flex-col overflow-hidden rounded-card border border-linea bg-card shadow-elevada outline-none"
          style={sitioDe(marco)}
        >
          <div className="flex items-start gap-3 px-5 pt-4">
            <div className="min-w-0 flex-1" aria-live="polite">
              <p className="text-meta tabular-nums">{t("paso", { n: n + 1, total: pasos.length })}</p>
              <DialogPrimitive.Title className="text-section text-tinta">{paso.titulo}</DialogPrimitive.Title>
            </div>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label={t("dejar")} title={t("dejar")} className="-mt-1 -mr-2">
                <X className="size-4" />
              </Button>
            </DialogPrimitive.Close>
          </div>

          <div key={paso.id} tabIndex={0} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
            {paso.pantallas.map((p, i) => (
              <div key={i}>
                {p.nombre && <h3 className="text-label font-semibold text-tinta">{p.nombre}</h3>}
                <ul className="text-body space-y-1 text-tinta-2">
                  {p.acciones.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            ))}
            {paso.enlace && (
              <Button asChild variant="outline" size="sm">
                <Link
                  href={paso.enlace}
                  onClick={() => {
                    guardar();
                    salir(ultimo);
                  }}
                >
                  {t("abrir")}
                  <ArrowUpRight className="size-4" />
                </Link>
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-linea px-5 py-3">
            <Button variant="ghost" disabled={n === 0} onClick={() => setN(n - 1)}>
              {t("anterior")}
            </Button>
            <Button autoFocus onClick={siguiente}>
              {t(ultimo ? "terminar" : "siguiente")}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

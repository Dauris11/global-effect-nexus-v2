"use client";

import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { Diferido } from "@/components/layout/diferido";
import { useLlamada } from "@/components/reuniones/llamada/proveedor";
import { Button } from "@/components/ui/button";
import { Map } from "@/components/ui/icon";
import { usePathname } from "@/i18n/navigation";
import { EVENTO_RECORRIDO } from "@/lib/recorrido-evento";
import { aplazarRecorrido, cargarRecorrido } from "@/server/recorrido/acciones";
import type { AvisoRecorrido as Datos, PasoListo } from "@/server/recorrido/consultas";

/** Solo se descarga al empezarlo: la mayoría de las visitas no lo abre. */
const RecorridoGuiado = dynamic(() => import("./recorrido-guiado").then((m) => m.RecorridoGuiado), { ssr: false });

/**
 * El aviso de la esquina («Te enseñamos el portal», «Tienes algo nuevo») y el recorrido que abre. No es un diálogo: no
 * roba el foco ni tapa la pantalla, y con «Ahora no» espera a mañana. También escucha el botón de Ayuda, que repite el
 * recorrido entero.
 */
export function AvisoRecorrido({ datos, onMenu }: { datos?: Promise<Datos | null>; onMenu: (abierto: boolean) => void }) {
  const t = useTranslations("recorridoUi");
  const idioma = useLocale();
  const { llamada } = useLlamada();
  const ruta = usePathname();
  const [pasos, setPasos] = useState<PasoListo[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [fallo, setFallo] = useState(false);
  // Se recuerda CUÁL aviso se cerró: si el armazón trae otro después (un permiso nuevo), ese sí sale.
  const [cerrado, setCerrado] = useState<Promise<Datos | null> | null>(null);

  const abrir = useCallback(
    async (modo: "pendiente" | "completo") => {
      setCargando(true);
      setFallo(false);
      try {
        const lista = await cargarRecorrido(modo, idioma);

        if (lista.length > 0) setPasos(lista);
      } catch {
        setFallo(true);
      } finally {
        setCargando(false);
      }
    },
    [idioma],
  );

  useEffect(() => {
    const repetir = () => void abrir("completo");

    window.addEventListener(EVENTO_RECORRIDO, repetir);

    return () => window.removeEventListener(EVENTO_RECORRIDO, repetir);
  }, [abrir]);

  // En un examen o en una reunión, un aviso encima estorba justo cuando no se puede atender.
  const ocupado = Boolean(llamada) || ruta.startsWith("/portal/estudiante/examenes/intento/");

  const esquina = "animate-entrada fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 rounded-card border border-linea bg-card p-4 shadow-elevada md:inset-x-auto md:right-24 md:bottom-6 md:w-80 print:hidden";

  return (
    <>
      {fallo && !pasos && (
        <div role="alert" className={esquina}>
          <p className="text-body text-tinta">{t("error")}</p>
          <div className="mt-3 flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => setFallo(false)}>
              {t("ahoraNo")}
            </Button>
          </div>
        </div>
      )}

      {datos && !pasos && !fallo && !ocupado && cerrado !== datos && (
        <Diferido promesa={datos}>
          {(aviso) =>
            aviso && (
              <aside
                aria-label={t(`${aviso.tipo}Titulo`)}
                className={esquina}
              >
                <div className="flex gap-3">
                  <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-control bg-resalte text-black">
                    <Map className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-tinta">{t(`${aviso.tipo}Titulo`)}</p>
                    <p className="text-body mt-0.5 text-tinta-2">{t(`${aviso.tipo}Texto`, { n: aviso.cuantas })}</p>
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCerrado(datos);
                      void aplazarRecorrido(true).catch(() => {});
                    }}
                  >
                    {t("ahoraNo")}
                  </Button>
                  <Button size="sm" disabled={cargando} onClick={() => void abrir("pendiente")}>
                    {t(aviso.tipo === "seguir" ? "seguir" : "empezar")}
                  </Button>
                </div>
              </aside>
            )
          }
        </Diferido>
      )}

      {pasos && (
        <RecorridoGuiado
          pasos={pasos}
          onMenu={onMenu}
          onCerrar={() => {
            setPasos(null);
            setCerrado(datos ?? null);
          }}
        />
      )}
    </>
  );
}

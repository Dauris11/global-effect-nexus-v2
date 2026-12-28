"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { KanbanBase } from "@/components/operaciones/kanban-base";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ArrowRight, CalendarDays, Info, School, UserRound } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import { esVolverAtras, pideMotivo } from "@/lib/expedientes";
import { moverEnEmbudoAction } from "@/server/expedientes/acciones-embudo";
import type { TarjetaEmbudo } from "@/server/expedientes/embudo";

const COLUMNAS = ["reclutado", "postulado", "academia_liderazgo", "activo", "retirado"] as const;
// El botón «pasar a…» solo avanza en el camino; salir del proceso o volver atrás se hace arrastrando, con motivo.
const AVANZA = new Set(["postulado", "academia_liderazgo", "activo"]);

/**
 * Tablero del reclutamiento (dic 2026): la Fundación evalúa en persona y aquí solo se registra el resultado,
 * arrastrando a la persona a su nueva columna (o con «Pasar a…», para teclado y celular). Dos casos piden algo
 * más: «Retirado» y volver a una etapa anterior piden el motivo, y «Becado activo» exige que el expediente ya tenga universidad, carrera, plan y
 * matrícula (si falta, se dice y se enlaza el expediente).
 */
export function TableroReclutamiento({ tarjetas, puedeMover }: { tarjetas: readonly TarjetaEmbudo[]; puedeMover: boolean }) {
  const t = useTranslations("records.embudo");
  const router = useRouter();
  const idioma = useLocale() === "en" ? "en" : "es-DO";
  const [retiro, setRetiro] = useState<{ id: string; nombre: string; destino: string; atras: boolean } | null>(null);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [faltaUniversidad, setFaltaUniversidad] = useState<{ id: string; nombre: string } | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const fecha = (f: string) => new Intl.DateTimeFormat(idioma, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${f}T00:00:00Z`));

  const alMover = async (id: string, destino: string): Promise<boolean> => {
    const tarjeta = tarjetas.find((x) => x.id === id);

    setFaltaUniversidad(null);
    if (pideMotivo(tarjeta?.estado ?? "", destino)) {
      setMotivo("");
      setRetiro({ id, nombre: tarjeta?.nombre ?? "", destino, atras: esVolverAtras(tarjeta?.estado ?? "", destino) });

      return new Promise<boolean>((r) => (resolver.current = r));
    }

    const r = await moverEnEmbudoAction(id, destino).catch(() => ({ estado: "error" as const }));

    if (r.estado === "faltan_datos_universidad") setFaltaUniversidad({ id, nombre: tarjeta?.nombre ?? "" });
    if (r.estado === "ok") router.refresh();

    return r.estado === "ok";
  };

  const cerrarRetiro = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setRetiro(null);
  };

  const confirmarRetiro = async () => {
    if (!retiro || !motivo.trim()) return;
    setEnviando(true);
    const r = await moverEnEmbudoAction(retiro.id, retiro.destino, motivo).catch(() => ({ estado: "error" as const }));

    setEnviando(false);
    if (r.estado === "ok") router.refresh();
    cerrarRetiro(r.estado === "ok");
  };

  return (
    <div className="space-y-3">
      {faltaUniversidad && (
        <p role="alert" className="text-body flex flex-wrap items-center gap-2 rounded-control bg-marca-50 px-3 py-2 text-marca-700">
          <Info className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{t("faltaUniversidad", { nombre: faltaUniversidad.nombre })}</span>
          <Link href={`/estudiantes/expedientes/${faltaUniversidad.id}`} className="font-semibold underline">
            {t("abrirExpediente")}
          </Link>
        </p>
      )}

      <KanbanBase
        columnas={COLUMNAS}
        etiquetaColumna={(c) => t(`columnas.${c}`)}
        items={tarjetas}
        idDe={(x) => x.id}
        estadoDe={(x) => x.estado}
        puedeMover={() => puedeMover}
        alMover={alMover}
        vacio={t("vacio")}
        errorMover={t("errorMover")}
        tarjeta={(x, { siguiente, empujar, puedeMover: movible }) => (
          <article className="space-y-1.5 rounded-control border border-linea bg-card p-3 shadow-card">
            <Link href={`/estudiantes/expedientes/${x.id}`} className="text-body block font-semibold text-tinta hover:text-marca-700 hover:underline">
              {x.nombre}
            </Link>
            {x.liceo && (
              <p className="text-meta flex items-center gap-1.5 text-tinta-2">
                <School className="size-4 shrink-0" />
                <span className="truncate">{x.liceo}</span>
              </p>
            )}
            {x.reclutador && (
              <p className="text-meta flex items-center gap-1.5 text-tinta-2">
                <UserRound className="size-4 shrink-0" />
                <span className="truncate">{x.reclutador}</span>
              </p>
            )}
            <p className="text-meta flex items-center gap-1.5 text-tinta-2">
              <CalendarDays className="size-4 shrink-0" />
              {t("desde", { fecha: fecha(x.desde) })}
            </p>
            {movible && siguiente && AVANZA.has(siguiente) && (
              <Button type="button" variant="ghost" size="sm" onClick={empujar} className="-ml-2 h-auto min-h-8 max-w-full whitespace-normal text-left text-marca-700">
                {t("pasarA", { columna: t(`columnas.${siguiente}`) })}
                <ArrowRight className="size-4" />
              </Button>
            )}
          </article>
        )}
      />

      <Dialog open={retiro !== null} onOpenChange={(v) => !v && cerrarRetiro(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{retiro?.atras ? t("volverTitulo", { nombre: retiro.nombre, columna: t(`columnas.${retiro.destino as (typeof COLUMNAS)[number]}`) }) : t("retiroTitulo", { nombre: retiro?.nombre ?? "" })}</DialogTitle>
            <DialogDescription>{t("retiroAyuda")}</DialogDescription>
          </DialogHeader>
          <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} rows={4} aria-label={t("motivo")} placeholder={t("motivo")} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => cerrarRetiro(false)}>
              {t("cancelar")}
            </Button>
            <Button type="button" onClick={() => void confirmarRetiro()} disabled={!motivo.trim()} cargando={enviando}>
              {t(retiro?.atras ? "volver" : "retirar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

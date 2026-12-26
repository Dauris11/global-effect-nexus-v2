"use client";

import { Check, Loader2, UserMinus, X } from "@/components/ui/icon";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import type { FaseComedor } from "@/lib/comedor";
import { cn } from "@/lib/utils";
import { quitarDeLaLista, revisarEspera } from "@/server/comida/acciones";
import { marcarServido } from "@/server/comida/acciones-lista";
import type { ComensalDelDia } from "@/server/comida/consultas";

/**
 * La lista del comedor en dos partes, en pantalla y en la hoja impresa:
 *
 *  1. Lista del cierre: quienes se apuntaron antes de la hora de cierre (es la cifra que se mandó a
 *     cocina) más los aprobados desde la espera. Quien se quitó sale TACHADO, no desaparece.
 *  2. Lista de espera: quienes se apuntaron después del cierre, en orden de llegada, con Aprobar o
 *     Rechazar. Aprobar solo funciona si hay cupo (lo decide el servidor).
 *
 * El check de «servido» es solo para quien come; cambia en pantalla antes de la respuesta y vuelve
 * atrás si el servidor la rechaza.
 */
export function ListaComedor({
  comensales,
  puedeMarcar,
  esHoy,
  cupos,
  fase,
}: {
  comensales: readonly ComensalDelDia[];
  puedeMarcar: boolean;
  esHoy: boolean;
  cupos: number;
  /** Fase de hoy: solo se puede quitar a alguien mientras la lista se mueve. */
  fase: FaseComedor;
}) {
  const t = useTranslations("comida");
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const [revisando, setRevisando] = useState<string | null>(null);
  const [porQuitar, setPorQuitar] = useState<ComensalDelDia | null>(null);
  const [quitando, iniciarBaja] = useTransition();
  const avisar = useToast();
  const [, iniciar] = useTransition();
  const puedeQuitar = puedeMarcar && esHoy && (fase === "abierto" || fase === "espera");

  const servido = (c: ComensalDelDia) => local[c.id] ?? c.servido;
  const alternar = (c: ComensalDelDia) => {
    const nuevo = !servido(c);

    setLocal((l) => ({ ...l, [c.id]: nuevo }));
    iniciar(async () => {
      const r = await marcarServido(c.id, nuevo);

      if (!r.ok) setLocal((l) => ({ ...l, [c.id]: !nuevo }));
    });
  };
  const revisar = (c: ComensalDelDia, decision: "inscrito" | "rechazado") => {
    setAviso(null);
    setRevisando(c.id);
    iniciar(async () => {
      const r = await revisarEspera(c.id, decision);

      setRevisando(null);
      if (!r.ok) setAviso(r.motivo === "sin_cupo" ? t("noSlot") : r.motivo === "ya_revisada" ? t("alreadyReviewed") : t("reviewError"));
    });
  };

  const quitar = (c: ComensalDelDia) =>
    iniciarBaja(async () => {
      const { estado } = await quitarDeLaLista(c.id).catch(() => ({ estado: "error" as const }));

      setPorQuitar(null);
      if (estado === "retirado") {
        setAviso(null);
        avisar({ titulo: t("removed", { nombre: c.nombre }) });
      } else setAviso(t(estado === "no_inscrito" ? "cannotRemove" : estado === "fuera_de_hora" ? "listLocked" : "reviewError"));
    });

  // De la espera aprobada pasa a la lista. Quien se quitó y volvió a pedir plato está en la espera, aunque
  // conserve su hora de antes del cierre.
  const enLista = (c: ComensalDelDia) => c.estado === "inscrito" || (c.a_tiempo && c.estado === "retirado");
  const lista = comensales.filter(enLista);
  const espera = comensales.filter((c) => !enLista(c));

  const etiqueta = (c: ComensalDelDia) =>
    c.estado === "retirado"
      ? t("leftTag")
      : c.estado === "rechazado"
        ? t("rejectedTag")
        : !c.a_tiempo && c.estado === "inscrito"
          ? t("fromWaitlistTag")
          : null;

  const fila = (c: ComensalDelDia, i: number) => {
    const fuera = c.estado === "retirado" || c.estado === "rechazado";

    return (
      <li key={c.id} className="flex min-h-12 items-center gap-3 px-3.5 py-2 text-sm">
        <span className="text-meta w-7 shrink-0 tabular-nums">{i + 1}</span>
        <span
          className={cn(
            "min-w-0 flex-1 truncate font-medium",
            fuera && "text-tinta-3 line-through decoration-2",
            !fuera && servido(c) && "text-tinta-3",
          )}
        >
          {c.nombre}
        </span>
        {etiqueta(c) && <span className="text-meta shrink-0 rounded-full border border-linea px-2 py-0.5">{etiqueta(c)}</span>}
        <span className={cn("shrink-0 font-mono text-xs", c.a_tiempo ? "text-tinta-3" : "font-semibold text-tinta")}>
          {c.hora_inscripcion.slice(0, 5)}
        </span>

        {c.estado === "inscrito" && (
          <button
            type="button"
            onClick={() => alternar(c)}
            disabled={!puedeMarcar}
            aria-pressed={servido(c)}
            aria-label={`${t("served")} · ${c.nombre}`}
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full border outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden",
              servido(c) ? "border-primary bg-primary text-primary-foreground" : "border-linea-fuerte bg-background text-transparent hover:text-tinta-3",
            )}
          >
            <Check aria-hidden className="size-4" />
          </button>
        )}

        {c.estado === "espera" && puedeMarcar && esHoy && (
          <span className="flex shrink-0 gap-1.5 print:hidden">
            <Button type="button" size="sm" variant="ghost" disabled={revisando === c.id} onClick={() => revisar(c, "rechazado")}>
              <X aria-hidden />
              <span className="sr-only sm:not-sr-only">{t("reject")}</span>
            </Button>
            <Button type="button" size="sm" disabled={revisando === c.id || cupos <= 0} onClick={() => revisar(c, "inscrito")}>
              {revisando === c.id ? <Loader2 className="animate-spin" /> : <Check aria-hidden />}
              <span className="sr-only sm:not-sr-only">{t("approve")}</span>
            </Button>
          </span>
        )}

        {puedeQuitar && (c.estado === "inscrito" || c.estado === "espera") && !servido(c) && (
          <span className="shrink-0 print:hidden">
            <MenuMasAcciones compacto acciones={[{ etiqueta: t("removeFromList"), icono: <UserMinus aria-hidden />, peligro: true, onClick: () => setPorQuitar(c) }]} />
          </span>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      {aviso && (
        <p role="alert" className="text-label rounded-control border border-linea bg-muted px-3 py-2 text-tinta print:hidden">
          {aviso}
        </p>
      )}

      <section className="space-y-2">
        <h2 className="text-section font-semibold">{t("listTitle")}</h2>
        <ol data-list className="divide-y divide-linea rounded-card border border-linea bg-card print:border-0">
          {lista.map(fila)}
        </ol>
      </section>

      {espera.length > 0 && (
        <section className="space-y-2 print:break-inside-avoid">
          <h2 className="text-section font-semibold">
            {t("waitlistTitle")} <span className="text-tinta-3">({espera.filter((c) => c.estado === "espera").length})</span>
          </h2>
          <ol className="divide-y divide-linea rounded-card border border-linea bg-card print:border-0">{espera.map(fila)}</ol>
        </section>
      )}

      <DialogoConfirmacion
        abierto={porQuitar !== null}
        alCambiar={(abierto) => !abierto && setPorQuitar(null)}
        titulo={t("removeTitle", { nombre: porQuitar?.nombre ?? "" })}
        mensaje={t(fase === "espera" ? "removeAfterClose" : "removeBeforeClose")}
        etiquetaConfirmar={t("removeFromList")}
        destructivo
        cargando={quitando}
        alConfirmar={() => {
          if (porQuitar) quitar(porQuitar);
        }}
      />
    </div>
  );
}

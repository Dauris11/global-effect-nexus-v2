"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { Paginado } from "@/components/app/paginado";
import { useToast } from "@/components/app/toaster";
import { AiOrb } from "@/components/ui/ai-orb";
import { Button } from "@/components/ui/button";
import { Bus, CalendarDays, Check, FileText, GraduationCap, Inbox, Mail, MessageSquare, Rocket, Utensils, X } from "@/components/ui/icon";
import { useRouter } from "@/i18n/navigation";
import { deshacerPropuestasIA, resolverPropuestasIA } from "@/server/ia/aprobaciones";
import type { PropuestaElly } from "@/server/ia/propuestas";

const ICONO = { tarea: CalendarDays, mensaje: MessageSquare, solicitud: Inbox, expediente: FileText, nota: GraduationCap, proyecto: Rocket, carta: Mail, comida: Utensils, transporte: Bus } as const;

export function ListaPropuestas({ propuestas }: { propuestas: PropuestaElly[] }) {
  const t = useTranslations("priorities.elly");
  const avisar = useToast();
  const router = useRouter();
  const [ocupado, empezar] = useTransition();
  // Se quitan al resolverse, sin esperar a que el servidor vuelva a pintar la lista.
  const [resueltas, setResueltas] = useState<ReadonlySet<string>>(new Set());
  const visibles = propuestas.filter((p) => !resueltas.has(p.id));

  // Una nota, una aprobación o una invitación por correo se miran una por una.
  const juntas = visibles.filter((p) => !p.aparte);

  if (visibles.length === 0) return null;

  const deshacer = (ids: string[]) =>
    void deshacerPropuestasIA(ids)
      .catch(() => 0)
      .then((n) => {
        avisar({ titulo: n === ids.length ? t("undone") : t("undoFailed") });
        router.refresh();
      });

  const resolver = (ids: string[], decision: "aprobar" | "descartar") =>
    empezar(async () => {
      const r = await resolverPropuestasIA(ids, decision).catch(() => null);
      if (!r) return avisar({ titulo: t("failed", { n: ids.length }) });

      const fallidas = r.filter((x) => !x.ok).length;
      const reversibles = r.filter((x) => x.reversible).map((x) => x.id);
      setResueltas((previas) => new Set([...previas, ...r.map((x) => x.id)]));
      avisar({
        titulo: fallidas > 0 ? t("failed", { n: fallidas }) : t(decision === "aprobar" ? "done" : "discarded", { n: r.length }),
        accion: reversibles.length > 0 ? { etiqueta: t("undo"), alPulsar: () => deshacer(reversibles) } : undefined,
      });
      router.refresh();
    });

  return (
    <section aria-labelledby="elly-listo" aria-busy={ocupado} className="space-y-3 rounded-card border border-linea bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <AiOrb estado={ocupado ? "tool-call" : "waiting-approval"} tamano="sm" />
        <h2 id="elly-listo" className="text-section min-w-0 flex-1">{t("title")}</h2>
        {juntas.length > 1 && (
          <Button type="button" disabled={ocupado} onClick={() => resolver(juntas.map((p) => p.id), "aprobar")}>
            <Check aria-hidden />
            {t(juntas.length === visibles.length ? "approveAll" : "approveSimple", { n: juntas.length })}
          </Button>
        )}
      </div>
      <ul data-list className="divide-y divide-linea">
        <Paginado como="item">
          {visibles.map((p) => {
            const Icono = ICONO[p.tipo];

            return (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3 last:pb-0">
                <Icono aria-hidden className="size-5 shrink-0 text-tinta-3" />
                <div className="min-w-48 flex-1">
                  <p className="text-body font-semibold">{p.titulo}</p>
                  <p className="text-meta whitespace-pre-line">{p.detalle}</p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="secondary" disabled={ocupado} aria-label={t("approveOne", { que: p.titulo })} onClick={() => resolver([p.id], "aprobar")}>
                    <Check aria-hidden />
                    {t("approve")}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" disabled={ocupado} aria-label={t("discardOne", { que: p.titulo })} onClick={() => resolver([p.id], "descartar")}>
                    <X aria-hidden />
                    {t("discard")}
                  </Button>
                </div>
              </li>
            );
          })}
        </Paginado>
      </ul>
    </section>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CheckCircle2, CircleAlert, CircleX, Radio } from "@/components/ui/icon";
import { ASISTENCIAS_LISTA, type AsistenciaLista } from "@/lib/reuniones";
import { cn } from "@/lib/utils";
import type { FilaAsistencia } from "@/server/reuniones/sala";
import { marcarAsistenciaAction } from "@/server/reuniones/sala-acciones";

const ICONO = { asistio: CheckCircle2, ausente: CircleX, justificada: CircleAlert } as const;

/**
 * Pasar lista: la sala marca sola a quien estuvo, y aquí se corrige. Lo que se toca a mano ya no lo cambia el sistema.
 * La usan el panel de la llamada (`compacta`) y el acta.
 */
export function PasarLista({ reunionId, filas, alCambiar, compacta = false }: { reunionId: string; filas: FilaAsistencia[]; alCambiar: () => void; compacta?: boolean }) {
  const t = useTranslations("salaNativa.lista");
  const [enCurso, empezar] = useTransition();
  const [error, setError] = useState(false);

  const marcar = (id: string, asistencia: AsistenciaLista) =>
    empezar(async () => {
      const r = await marcarAsistenciaAction(reunionId, id, asistencia).catch(() => ({ error: "error" as const }));

      setError(Boolean(r.error));
      alCambiar();
    });

  return (
    <div className="space-y-2">
      {error && <p role="alert" className="text-label rounded-control bg-tinta px-3 py-2 text-background">{t("error")}</p>}
      <ul className={cn("divide-y divide-linea", enCurso && "opacity-70")}>
        {filas.map((f) => (
          <li key={f.id} className={cn("gap-2 py-2.5", compacta ? "space-y-2" : "flex flex-wrap items-center justify-between")}>
            <div className="min-w-0">
              <p className="text-body truncate font-medium text-tinta">{f.nombre}</p>
              <p className="text-meta flex items-center gap-1 text-tinta-2">
                {f.dentro && <Radio className="size-4 text-marca-600" aria-hidden />}
                {f.dentro ? t("dentro", { entro: f.entro ?? "", minutos: f.minutos }) : f.entro ? t("estuvo", { entro: f.entro, salio: f.salio ?? "", minutos: f.minutos }) : t("noEntro")}
              </p>
            </div>
            <div role="group" aria-label={t("de", { nombre: f.nombre })} className="flex flex-wrap gap-1">
              {ASISTENCIAS_LISTA.map((a) => {
                const Icono = ICONO[a];
                const puesta = f.asistencia === a;

                return (
                  <button
                    key={a}
                    type="button"
                    disabled={enCurso}
                    aria-pressed={puesta}
                    onClick={() => marcar(f.id, a)}
                    className={cn(
                      "text-meta flex min-h-11 items-center gap-1 rounded-full border px-2.5 font-medium transition-colors md:min-h-[30px]",
                      puesta ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea text-tinta-2 hover:bg-muted",
                    )}
                  >
                    <Icono className="size-4" />
                    {t(a)}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

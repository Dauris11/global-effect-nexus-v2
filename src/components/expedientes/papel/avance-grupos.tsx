"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useRouter } from "@/i18n/navigation";
import type { AvanceGrupo } from "@/server/expedientes/borradores";
import { guardarTotalDeGrupo } from "@/server/expedientes/acciones-borradores";

/**
 * Cuántos expedientes van y cuántos faltan en cada grupo. «Son» lo escribe la Fundación: el portal solo conoce a los que ya
 * tiene, así que sin ese número no dice cuántos faltan.
 */
export function AvanceGrupos({ grupos, puedeEscribir }: { grupos: readonly AvanceGrupo[]; puedeEscribir: boolean }) {
  const t = useTranslations("expedientesPapel.avance");
  const avisar = useToast();
  const router = useRouter();
  const [guardando, guardar] = useTransition();
  const [nuevo, setNuevo] = useState("");

  const poner = (grupo: number, texto: string, antes: number | null) => {
    const total = texto.trim() === "" ? null : Number(texto);

    if (total === antes) return;
    guardar(async () => {
      const r = await guardarTotalDeGrupo(grupo, total).catch(() => "error" as const);

      avisar({ titulo: r === "ok" ? t("guardado", { n: grupo }) : t("noGuardado") });
      router.refresh();
    });
  };

  return (
    <div className="overflow-x-auto rounded-card border border-linea bg-card">
      <table className="text-body w-full min-w-[760px]">
        <thead className="bg-marca-50 text-marca-700">
          <tr className="text-left text-xs font-semibold uppercase">
            {(["grupo", "total", "enPortal", "porRevisar", "conCuenta", "faltan", "progreso"] as const).map((c) => (
              <th key={c} scope="col" className="px-4 py-2.5">{t(c)}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-linea">
          {grupos.map((g) => (
            <tr key={g.grupo ?? "sin"}>
              <th scope="row" className="px-4 py-2 text-left font-semibold text-tinta">{g.grupo ? t("numero", { n: g.grupo }) : t("sinGrupo")}</th>
              <td className="px-4 py-2">
                {g.grupo && puedeEscribir ? (
                  <Input
                    key={g.total ?? "vacio"}
                    type="number"
                    min={0}
                    max={2000}
                    defaultValue={g.total ?? ""}
                    placeholder="?"
                    disabled={guardando}
                    aria-label={t("totalDe", { n: g.grupo })}
                    className="w-24"
                    onBlur={(e) => poner(g.grupo!, e.target.value, g.total)}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  />
                ) : (
                  (g.total ?? "—")
                )}
              </td>
              <td className="px-4 py-2 tabular-nums">{g.enPortal}{g.delPapel > 0 && <span className="text-meta"> ({t("delPapel", { n: g.delPapel })})</span>}</td>
              <td className="px-4 py-2 tabular-nums">{g.porRevisar + g.porLeer}</td>
              <td className="px-4 py-2 tabular-nums">{g.conCuenta}{g.porAprobar > 0 && <span className="text-meta"> ({t("porAprobar", { n: g.porAprobar })})</span>}</td>
              <td className="px-4 py-2 font-semibold tabular-nums">{g.faltan ?? "—"}</td>
              <td className="min-w-32 px-4 py-2">
                {g.total ? <Progress value={(g.enPortal / g.total) * 100} aria-label={t("progresoDe", { n: g.grupo ?? 0, hechos: g.enPortal, total: g.total })} /> : <span className="text-meta">{g.grupo ? t("sinTotal") : "—"}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {puedeEscribir && (
        <form
          className="flex flex-wrap items-center gap-2 border-t border-linea px-4 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!nuevo) return;
            guardar(async () => {
              const r = await guardarTotalDeGrupo(Number(nuevo), grupos.find((g) => g.grupo === Number(nuevo))?.total ?? null).catch(() => "error" as const);

              if (r === "ok") setNuevo("");
              else avisar({ titulo: t("noGuardado") });
              router.refresh();
            });
          }}
        >
          <label htmlFor="otro-grupo" className="text-label text-tinta-2">{t("otroGrupo")}</label>
          <Input id="otro-grupo" type="number" min={1} max={999} value={nuevo} onChange={(e) => setNuevo(e.target.value)} className="w-24" disabled={guardando} />
          <button type="submit" disabled={guardando || !nuevo} className="text-label font-semibold text-marca-700 disabled:opacity-50">{t("agregarGrupo")}</button>
        </form>
      )}
    </div>
  );
}

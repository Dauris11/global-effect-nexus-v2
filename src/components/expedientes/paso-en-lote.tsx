"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, Search, Users } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { coincideNombre } from "@/lib/coincide-nombre";
import { cn } from "@/lib/utils";
import { moverEnLoteAction, volverEnLoteAction, type DestinoLote } from "@/server/expedientes/acciones-lote";
import type { TarjetaEmbudo } from "@/server/expedientes/embudo";

type Etapa = "reclutado" | "postulado" | "academia_liderazgo";

const PASOS = [
  { clave: "aPostulado", origen: "reclutado", destino: "postulado", atras: false },
  { clave: "aAcademia", origen: "postulado", destino: "academia_liderazgo", atras: false },
  // Volver atrás también va en lote, con un motivo para todos.
  { clave: "aReclutado", origen: "postulado", destino: "reclutado", atras: true },
  { clave: "dePostulado", origen: "academia_liderazgo", destino: "postulado", atras: true },
] as const satisfies readonly { clave: string; origen: Etapa; destino: Etapa; atras: boolean }[];

/**
 * Pasar a muchos de una etapa a la siguiente (reunión del 20 dic 2026): la Academia tiene más de cien estudiantes y
 * arrastrar tarjetas de una en una no escala. Se elige el paso, se marcan (o se marcan todos los que deja el
 * buscador) y un solo botón los pasa. La acción vuelve a comprobar permiso y etapa de cada uno.
 */
export function PasoEnLote({
  tarjetas,
  academias,
}: {
  tarjetas: readonly TarjetaEmbudo[];
  academias: readonly { id: string; nombre: string }[];
}) {
  const t = useTranslations("records.embudo");
  const router = useRouter();
  const avisar = useToast();
  const [clave, setClave] = useState<(typeof PASOS)[number]["clave"]>("aAcademia");
  const [motivo, setMotivo] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [academia, setAcademia] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, iniciar] = useTransition();

  const paso = PASOS.find((p) => p.clave === clave)!;
  const { destino, atras, origen } = paso;
  const Flecha = atras ? ArrowLeft : ArrowRight;
  const enEtapa = tarjetas.filter((x) => x.estado === origen);
  const visibles = enEtapa.filter((x) => coincideNombre([x.nombre, x.liceo, x.reclutador].filter(Boolean).join(" "), busqueda));
  // Solo cuentan los marcados que siguen en la etapa elegida (al cambiar de paso no se arrastra la selección).
  const elegidos = enEtapa.filter((x) => marcados.has(x.id));
  const todosVisibles = visibles.length > 0 && visibles.every((x) => marcados.has(x.id));
  const columna = t(`columnas.${destino}`);

  const cambiarPaso = (c: typeof clave) => {
    setClave(c);
    setMotivo("");
    setMarcados(new Set());
  };

  const alternar = (id: string) =>
    setMarcados((s) => {
      const n = new Set(s);

      if (n.has(id)) n.delete(id);
      else n.add(id);

      return n;
    });

  const alternarTodos = () =>
    setMarcados((s) => {
      const n = new Set(s);

      for (const x of visibles) {
        if (todosVisibles) n.delete(x.id);
        else n.add(x.id);
      }

      return n;
    });

  const pasar = () =>
    iniciar(async () => {
      const ids = elegidos.map((x) => x.id);
      const r = await (atras
        ? volverEnLoteAction(ids, destino, motivo)
        : moverEnLoteAction(ids, destino satisfies DestinoLote | "reclutado", destino === "academia_liderazgo" && academia ? academia : null)
      ).catch(() => ({ estado: "error" as const, movidos: 0, omitidos: 0 }));

      setConfirmar(false);
      if (r.estado === "ok") {
        setMarcados(new Set());
        avisar({ titulo: t("lote.listo", { n: r.movidos ?? 0, columna }) + (r.omitidos ? ` ${t("lote.omitidos", { n: r.omitidos })}` : "") });
        router.refresh();
      } else {
        avisar({ titulo: t("errorMover") });
      }
    });

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label={t("lote.paso")} className="flex flex-wrap gap-2">
        {PASOS.map((p) => (
          <button
            key={p.clave}
            type="button"
            role="radio"
            aria-checked={clave === p.clave}
            onClick={() => cambiarPaso(p.clave)}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              clave === p.clave ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea bg-card text-tinta-2 hover:bg-muted",
            )}
          >
            {t(`columnas.${p.origen}`)}
            <ArrowRight aria-hidden className="size-4" />
            {p.atras && <span className="sr-only">{t("lote.vuelta")}</span>}
            {t(`columnas.${p.destino}`)}
            <span className="text-meta">({tarjetas.filter((x) => x.estado === p.origen).length})</span>
          </button>
        ))}
      </div>

      {enEtapa.length === 0 ? (
        <EmptyState readOnly icon={Users} title={t("lote.vacio", { columna: t(`columnas.${paso.origen}`) })} />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <label className="relative block w-full sm:max-w-xs">
              <span className="sr-only">{t("lote.buscar")}</span>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-tinta-3" />
              <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder={t("lote.buscar")} className="pl-10" />
            </label>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              {destino === "academia_liderazgo" && academias.length > 0 && (
                <label className="text-label flex flex-col gap-1.5">
                  <span className="text-tinta-2">{t("lote.academia")}</span>
                  <select value={academia} onChange={(e) => setAcademia(e.target.value)} className="campo min-w-52">
                    <option value="">{t("lote.sinAcademia")}</option>
                    {academias.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Button type="button" disabled={elegidos.length === 0 || enviando} onClick={() => setConfirmar(true)}>
                <Flecha aria-hidden />
                {t(atras ? "lote.devolver" : "lote.pasar", { n: elegidos.length, columna })}
              </Button>
            </div>
          </div>

          <div className="overflow-hidden rounded-card border border-linea bg-card shadow-card">
            <table className="w-full text-sm">
              <thead className="border-b border-linea bg-marca-50 text-left text-marca-700">
                <tr>
                  <th className="w-12 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={todosVisibles}
                      onChange={alternarTodos}
                      aria-label={t("lote.todos", { n: visibles.length })}
                      className="size-4 rounded border-input text-marca-600 focus:ring-ring"
                    />
                  </th>
                  <th className="px-2 py-3 font-medium">{t("lote.estudiante")}</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">{t("lote.liceo")}</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">{t("lote.reclutador")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {visibles.map((x) => (
                  <tr key={x.id} className={cn("transition-colors hover:bg-muted/50", marcados.has(x.id) && "bg-marca-50/60")}>
                    <td className="px-4 py-2.5">
                      <input
                        type="checkbox"
                        checked={marcados.has(x.id)}
                        onChange={() => alternar(x.id)}
                        aria-label={x.nombre}
                        className="size-4 rounded border-input text-marca-600 focus:ring-ring"
                      />
                    </td>
                    {/* Toda la fila de nombre marca: más fácil de acertar en el celular que la casilla sola. */}
                    <td className="px-2 py-2.5">
                      <button type="button" onClick={() => alternar(x.id)} className="min-h-11 text-left font-medium text-tinta">
                        {x.nombre}
                      </button>
                    </td>
                    <td className="hidden px-4 py-2.5 text-tinta-2 md:table-cell">{x.liceo ?? "—"}</td>
                    <td className="hidden px-4 py-2.5 text-tinta-2 md:table-cell">{x.reclutador ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <DialogoConfirmacion
        abierto={confirmar}
        alCambiar={(o) => !o && setConfirmar(false)}
        titulo={t(atras ? "lote.devolverTitulo" : "lote.confirmarTitulo", { n: elegidos.length, columna })}
        mensaje={t("lote.confirmarAyuda")}
        conMotivo={atras}
        etiquetaMotivo={t("motivo")}
        valorMotivo={motivo}
        alCambiarMotivo={setMotivo}
        etiquetaConfirmar={t(atras ? "lote.devolver" : "lote.pasar", { n: elegidos.length, columna })}
        etiquetaCancelar={t("cancelar")}
        cargando={enviando}
        alConfirmar={pasar}
      />
    </div>
  );
}

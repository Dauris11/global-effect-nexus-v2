"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { EmptyState } from "@/components/app/empty-state";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { AlertCircle, Ban, Fuel, Gauge, Plus, Receipt, Save } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import type { CargaCombustible, RendimientoMes } from "@/lib/combustible";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { anularCarga, registrarCarga, type EstadoCarga } from "@/server/transporte/acciones-combustible";

/**
 * Combustible de la guagua (0211 y 0227): contabilidad anota cada carga con su recibo y ve el rendimiento del mes.
 * Solo registro: no paga ni crea asientos. Anular pide motivo: nada se borra.
 */
export function PanelCombustible({
  cargas,
  choferes,
  rendimiento,
  ultimoOdometro,
  hoy,
  puedeRegistrar,
}: {
  cargas: CargaCombustible[];
  choferes: { id: string; nombre: string }[];
  rendimiento: RendimientoMes[];
  ultimoOdometro: number | null;
  hoy: string;
  /** Sin él, solo se mira. */
  puedeRegistrar: boolean;
}) {
  const t = useTranslations("transport.combustible");
  const router = useRouter();
  const avisar = useToast();
  const [abierto, setAbierto] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoCarga, FormData>(registrarCarga, { estado: "inicial" });
  const [anulando, iniciarAnulacion] = useTransition();
  const [porAnular, setPorAnular] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");

  // `router.refresh()` trae textos nuevos y cambia `t`: sin recordar cuál se atendió, avisaba y refrescaba en bucle.
  const atendido = useRef<EstadoCarga | null>(null);

  useEffect(() => {
    if (estado.estado !== "ok" || atendido.current === estado) return;
    atendido.current = estado;
    avisar({ titulo: t("registrada") });
    router.refresh();
    // Cerrar el panel tras guardar es la respuesta al envío, no un estado derivado.
    setAbierto(false);
  }, [estado, avisar, router, t]);

  const error =
    estado.estado === "inicial" || estado.estado === "ok"
      ? null
      : estado.estado === "odometro_retrocede"
        ? t("error.odometro_retrocede_desde", { km: estado.ultimo ?? 0 })
        : t(`error.${estado.estado}` as never);

  function confirmarAnulacion(id: string) {
    iniciarAnulacion(async () => {
      const res = await anularCarga(id, motivo);
      if (res.ok) {
        setPorAnular(null);
        setMotivo("");
        router.refresh();
      } else {
        avisar({ titulo: t("error.anular") });
      }
    });
  }

  const botonNueva = puedeRegistrar && (
    <Button onClick={() => setAbierto(true)}>
      <Plus className="size-4" />
      {t("nueva")}
    </Button>
  );

  return (
    <div className="space-y-6">
      {botonNueva && <div className="flex justify-end">{botonNueva}</div>}

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-section font-semibold text-tinta">
          <Gauge className="size-[18px]" />
          {t("rendimiento")}
        </h2>
        {rendimiento.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("sinRendimiento")}</p>
        ) : (
          <div className="overflow-x-auto rounded-card border border-linea">
            <table className="w-full text-sm">
              <thead className="bg-marca-50 text-left text-xs font-semibold uppercase tracking-wide text-marca-700">
                <tr>
                  <th className="px-3 py-2">{t("mes")}</th>
                  <th className="px-3 py-2 text-right">{t("cargas")}</th>
                  <th className="px-3 py-2 text-right">{t("galones")}</th>
                  <th className="px-3 py-2 text-right">{t("monto")}</th>
                  <th className="px-3 py-2 text-right">{t("km")}</th>
                  <th className="px-3 py-2 text-right">{t("kmPorGalon")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {rendimiento.map((r) => (
                  <tr key={r.mes}>
                    <td className="px-3 py-2 font-mono">{r.mes}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.cargas}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.galones.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatearMonto(r.monto, "DOP")}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.km ?? "—"}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {r.kmPorGalon === null ? "—" : r.kmPorGalon.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-section font-semibold text-tinta">
          <Fuel className="size-[18px]" />
          {t("historial")}
        </h2>
        {cargas.length === 0 ? (
          <EmptyState icon={Fuel} title={t("vacio")} action={botonNueva || undefined} />
        ) : (
          <ul className="space-y-2">
            {cargas.map((c) => (
              <li key={c.id} className="rounded-card border border-linea bg-card p-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-tinta">{c.fecha}</span>
                  {c.anulada ? (
                    <StatusBadge status="anulada" />
                  ) : (
                    puedeRegistrar && porAnular !== c.id && (
                      <Button variant="ghost" size="sm" onClick={() => setPorAnular(c.id)}>
                        <Ban className="size-4" />
                        {t("anular")}
                      </Button>
                    )
                  )}
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                  <Dato etiqueta={t("galones")} valor={c.galones.toFixed(2)} />
                  <Dato etiqueta={t("monto")} valor={formatearMonto(c.monto, "DOP")} />
                  <Dato etiqueta={t("odometro")} valor={c.odometro === null ? t("sinOdometro") : String(c.odometro)} />
                  <Dato etiqueta={t("chofer")} valor={c.chofer} />
                  {c.registradaPor && <Dato etiqueta={t("registradaPor")} valor={c.registradaPor} />}
                  {c.estacion && <Dato etiqueta={t("estacion")} valor={c.estacion} />}
                </dl>
                {c.nota && <p className="mt-2 text-tinta-2">{c.nota}</p>}
                {c.anulada && c.motivoAnulacion && (
                  <p className="mt-2 text-xs text-tinta-3">{t("motivoAnulacion", { motivo: c.motivoAnulacion })}</p>
                )}
                {c.reciboUrl && (
                  <a href={c.reciboUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-marca-600 hover:underline">
                    <Receipt className="size-4" />
                    {t("verRecibo")}
                  </a>
                )}
                {porAnular === c.id && (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <Input
                      aria-label={t("motivo")}
                      placeholder={t("motivo")}
                      value={motivo}
                      maxLength={300}
                      onChange={(e) => setMotivo(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => setPorAnular(null)}>
                        {t("cancelar")}
                      </Button>
                      <Button cargando={anulando} disabled={motivo.trim().length < 3} onClick={() => confirmarAnulacion(c.id)}>
                        {t("confirmarAnular")}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t("nueva")}
        icon={Fuel}
        submitLabel={t("guardar")}
        submitIcon={<Save className="size-4" />}
        pending={enviando || subiendo}
        action={enviar}
        moreDetails={
          <>
            <Campo id="carga-odometro" etiqueta={t("odometroOpcional")}>
              <Input
                id="carga-odometro"
                name="odometro"
                type="number"
                inputMode="numeric"
                step="1"
                min={ultimoOdometro ?? 0}
                placeholder={ultimoOdometro ? t("ultimo", { km: ultimoOdometro }) : undefined}
                className="font-mono tabular-nums"
              />
            </Campo>
            <Campo id="carga-estacion" etiqueta={t("estacion")}>
              <Input id="carga-estacion" name="estacion" maxLength={120} />
            </Campo>
            <Campo id="carga-nota" etiqueta={t("nota")}>
              <Input id="carga-nota" name="nota" maxLength={500} />
            </Campo>
          </>
        }
      >
        <Campo id="carga-chofer" etiqueta={t("quienManejaba")} requerido>
          <select id="carga-chofer" name="chofer" required defaultValue={choferes.length === 1 ? choferes[0].id : ""} className="campo w-full">
            {choferes.length !== 1 && <option value="" />}
            {choferes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo id="carga-fecha" etiqueta={t("fecha")} requerido>
          <Input id="carga-fecha" name="fecha" type="date" required max={hoy} defaultValue={hoy} />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo id="carga-galones" etiqueta={t("galones")} requerido>
            <Input id="carga-galones" name="galones" type="number" inputMode="decimal" step="0.01" min="0.01" required className="font-mono tabular-nums" />
          </Campo>
          <Campo id="carga-monto" etiqueta={t("montoDop")} requerido>
            <Input id="carga-monto" name="monto" type="number" inputMode="decimal" step="0.01" min="0" required className="font-mono tabular-nums" />
          </Campo>
        </div>
        <CampoArchivo
          name="recibo"
          tipo="documento"
          etiqueta={t("recibo")}
          extensiones={["jpg", "jpeg", "png", "webp", "pdf"]}
          maxMb={10}
          reducirImagenes
          onSubiendoCambio={setSubiendo}
        />
        {error && (
          <p role="alert" className="flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-xs text-background">
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </p>
        )}
      </SidePanelForm>
    </div>
  );
}

function Campo({ id, etiqueta, requerido, children }: { id: string; etiqueta: string; requerido?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-medium text-tinta-2">
        {etiqueta}
        {requerido && <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>}
      </Label>
      {children}
    </div>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs text-tinta-3">{etiqueta}</dt>
      <dd className="font-medium tabular-nums text-tinta">{valor}</dd>
    </div>
  );
}

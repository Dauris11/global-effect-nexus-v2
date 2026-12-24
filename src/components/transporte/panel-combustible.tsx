"use client";

import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { EmptyState } from "@/components/app/empty-state";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { ModalDesgloseEfectivo } from "@/components/contabilidad/cajas/modal-desglose-efectivo";
import { Button } from "@/components/ui/button";
import { AlertCircle, Ban, Banknote, Fuel, Gauge, Plus, Receipt, Save } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { MOTIVO_MINIMO_ANULAR, type CargaCombustible, type OrigenCombustible, type RendimientoMes } from "@/lib/combustible";
import type { ConteoDenominacion } from "@/lib/contabilidad/cajas";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { anularCarga, registrarCarga, type EstadoCarga } from "@/server/transporte/acciones-combustible";

/**
 * Combustible de la guagua (0211, 0227 y 0228): contabilidad anota cada carga con su recibo, elige de qué caja o
 * banco sale el dinero y ve el rendimiento del mes. Anular pide motivo y devuelve el dinero: nada se borra.
 */
export function PanelCombustible({
  cargas,
  choferes,
  rendimiento,
  ultimoOdometro,
  origenes,
  hoy,
  puedeRegistrar,
  puedeAnular,
}: {
  cargas: CargaCombustible[];
  choferes: { id: string; nombre: string }[];
  rendimiento: RendimientoMes[];
  ultimoOdometro: number | null;
  origenes: OrigenCombustible[];
  hoy: string;
  /** Sin él, solo se mira. */
  puedeRegistrar: boolean;
  /** Quien aprueba: anular devuelve dinero. */
  puedeAnular: boolean;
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
  const [monto, setMonto] = useState("");
  const [origenElegido, setOrigenElegido] = useState("");
  const [contando, setContando] = useState(false);
  const [cantidades, setCantidades] = useState<Record<number, number>>({});
  const [billetes, setBilletes] = useState<ConteoDenominacion[]>([]);
  const origen = origenes.find((o) => `${o.tipo}:${o.id}` === origenElegido);
  const enEfectivo = origen !== undefined && origen.tipo !== "banco";

  // Con otro monto u otra caja, los billetes contados ya no valen.
  function olvidarBilletes() {
    setBilletes([]);
    setCantidades({});
  }

  // `router.refresh()` trae textos nuevos y cambia `t`: sin recordar cuál se atendió, avisaba y refrescaba en bucle.
  const atendido = useRef<EstadoCarga | null>(null);

  useEffect(() => {
    if (estado.estado !== "ok" || atendido.current === estado) return;
    atendido.current = estado;
    avisar({ titulo: t("registrada") });
    router.refresh();
    // Cerrar el panel tras guardar es la respuesta al envío, no un estado derivado.
    setAbierto(false);
    setMonto("");
    setOrigenElegido("");
    setBilletes([]);
    setCantidades({});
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
        avisar({ titulo: t(`error.${res.error}` as never) });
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
                    puedeAnular && porAnular !== c.id && (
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
                  {c.pagadoCon && <Dato etiqueta={t("pagadoCon")} valor={c.pagadoCon} />}
                  {c.registradaPor && <Dato etiqueta={t("registradaPor")} valor={c.registradaPor} />}
                  {c.estacion && <Dato etiqueta={t("estacion")} valor={c.estacion} />}
                </dl>
                {c.nota && <p className="mt-2 text-tinta-2">{c.nota}</p>}
                {c.anulada && c.motivoAnulacion && (
                  <p className="mt-2 text-xs text-tinta-3">{t("motivoAnulacion", { motivo: c.motivoAnulacion })}</p>
                )}
                {c.reciboUrl && (
                  <a href={c.reciboUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-marca-700 hover:underline">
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
                      <Button cargando={anulando} disabled={motivo.trim().length < MOTIVO_MINIMO_ANULAR} onClick={() => confirmarAnulacion(c.id)}>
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
        onSubmit={(e) => {
          e.preventDefault();
          // Sin `action`: React vaciaría el formulario también cuando la carga se rechaza (saldo, período…).
          const datos = new FormData(e.currentTarget);
          startTransition(() => enviar(datos));
        }}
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
            <Input id="carga-monto" name="monto" type="number" inputMode="decimal" step="0.01" min="0.01" required value={monto} onChange={(e) => { setMonto(e.target.value); olvidarBilletes(); }} className="font-mono tabular-nums" />
          </Campo>
        </div>
        <Campo id="carga-origen" etiqueta={t("pagadoCon")} requerido>
          <select
            id="carga-origen"
            name="origen"
            required
            value={origenElegido}
            onChange={(e) => {
              setOrigenElegido(e.target.value);
              olvidarBilletes();
            }}
            className="campo w-full"
          >
            <option value="">{t("elegirOrigen")}</option>
            {origenes.map((o) => (
              <option key={o.id} value={`${o.tipo}:${o.id}`} disabled={o.tipo !== "banco" && o.saldo < Number(monto || 0)}>
                {t("origenConSaldo", { tipo: t(`origen.${o.tipo}`), nombre: o.nombre, saldo: formatearMonto(o.saldo, "DOP") })}
              </option>
            ))}
          </select>
        </Campo>
        {enEfectivo && (
          <Campo id="carga-billetes" etiqueta={t("billetes")} requerido>
            <div className="flex gap-2">
              {/* No es `readOnly`: así el navegador exige contarlos antes de seguir. */}
              <Input
                id="carga-billetes"
                required
                inputMode="none"
                autoComplete="off"
                value={billetes.map((b) => `${b.cantidad} × ${b.denominacion}`).join(" · ")}
                onChange={() => {}}
                onClick={() => Number(monto) > 0 && setContando(true)}
                className="font-mono tabular-nums"
              />
              <Button type="button" variant="outline" disabled={!(Number(monto) > 0)} onClick={() => setContando(true)}>
                <Banknote className="size-4" />
                {t("contar")}
              </Button>
            </div>
            <input type="hidden" name="desglose" value={JSON.stringify(billetes)} />
          </Campo>
        )}
        {origen && origen.tipo !== "banco" && (
          <Campo id="carga-ncf" etiqueta={t(origen.tipo === "caja_chica" ? "ncfChica" : "ncf")}>
            <Input id="carga-ncf" name="ncf" maxLength={13} autoComplete="off" className="font-mono uppercase" />
          </Campo>
        )}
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

      {/* Fuera del formulario: su propio envío subiría hasta él y guardaría la carga a medias. */}
      {origen && enEfectivo && (
        <ModalDesgloseEfectivo
          abierto={contando}
          onOpenChange={setContando}
          titulo={t("billetes")}
          etiquetaObjetivo={t("monto")}
          etiquetaConfirmar={t("usarBilletes")}
          moneda="DOP"
          montoObjetivo={Number(monto) || 0}
          modo="egreso"
          desgloseDisponible={origen.desglose}
          cantidades={cantidades}
          onCambiarCantidad={(d, n) => setCantidades((c) => ({ ...c, [d]: n }))}
          guardando={false}
          errorExterno={null}
          onConfirmar={(conteos) => {
            setBilletes(conteos);
            setContando(false);
          }}
        />
      )}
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

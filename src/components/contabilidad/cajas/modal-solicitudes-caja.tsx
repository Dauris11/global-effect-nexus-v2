"use client";

import { useState } from "react";
import { Check, Inbox, Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { ModalDesgloseEfectivo } from "@/components/contabilidad/cajas/modal-desglose-efectivo";
import { AvisoError } from "@/components/contabilidad/comun";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";
import type { ConteoDenominacion } from "@/lib/contabilidad/cajas";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { fechaDdMmYyyy } from "@/lib/fechas";
import {
  aprobarFondoPasajeAction,
  rechazarFondoPasajeAction,
} from "@/server/contabilidad/pasaje/acciones";
import type { FondoPasajeResumen } from "@/server/contabilidad/pasaje/consultas";

import { Paginado } from "@/components/app/paginado";
/**
 * Botón y modal «Solicitudes» dentro de Caja (Etapa #3):
 * Muestra las solicitudes de fondo de pasaje en estado «Solicitado» con columnas
 * Tipo, Solicitado por y Acciones (Aprobar / Rechazar).
 *
 * Al aprobar una solicitud de origen Caja abre `ModalDesgloseEfectivo` para
 * dar salida a los billetes/monedas, genera el asiento `1.1.2.1` vs Caja y
 * pasa el fondo a estado «En fondo».
 */
export function ModalSolicitudesCaja({
  solicitudes,
  puedeGestionar,
}: {
  solicitudes: readonly FondoPasajeResumen[];
  puedeGestionar: boolean;
}) {
  const tg = useTranslations("contab.cajas.cajaGeneral");
  const tp = useTranslations("contab.pasaje");
  const router = useRouter();
  const avisar = useToast();

  const [abierto, setAbierto] = useState(false);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [errorTabla, setErrorTabla] = useState<string | null>(null);

  // Modal de desglose al aprobar una solicitud de origen Caja
  const [fondoAprobar, setFondoAprobar] = useState<FondoPasajeResumen | null>(null);
  const [cantidades, setCantidades] = useState<Record<number, number>>({});
  const [errorDesglose, setErrorDesglose] = useState<string | null>(null);
  const [guardandoDesglose, setGuardandoDesglose] = useState(false);

  async function manejarRechazar(fondo: FondoPasajeResumen) {
    setErrorTabla(null);
    setProcesandoId(fondo.id);
    try {
      const res = await rechazarFondoPasajeAction(fondo.id);
      if (!res.ok) {
        setErrorTabla(tp(`errores.${res.error}` as never));
        return;
      }
      avisar({ titulo: tp("fondoRechazadoOk") });
      router.refresh();
    } finally {
      setProcesandoId(null);
    }
  }

  async function manejarClickAprobar(fondo: FondoPasajeResumen) {
    setErrorTabla(null);
    if (fondo.origen === "caja") {
      setFondoAprobar(fondo);
      setCantidades({});
      setErrorDesglose(null);
      return;
    }

    // Origen Banco: aprueba directo sin desglose físico de caja
    setProcesandoId(fondo.id);
    try {
      const res = await aprobarFondoPasajeAction({ fondoId: fondo.id });
      if (!res.ok) {
        setErrorTabla(tp(`errores.${res.error}` as never));
        return;
      }
      avisar({ titulo: tp("fondoAprobadoOk") });
      router.refresh();
    } finally {
      setProcesandoId(null);
    }
  }

  async function confirmarAprobacionConDesglose(conteos: ConteoDenominacion[]) {
    if (!fondoAprobar) return;
    setGuardandoDesglose(true);
    setErrorDesglose(null);
    try {
      const res = await aprobarFondoPasajeAction({
        fondoId: fondoAprobar.id,
        desglose: conteos.map((c) => ({
          denominacion: c.denominacion,
          cantidad: c.cantidad,
        })),
      });
      if (!res.ok) {
        setErrorDesglose(tp(`errores.${res.error}` as never));
        return;
      }
      setFondoAprobar(null);
      setCantidades({});
      avisar({ titulo: tp("fondoAprobadoOk") });
      router.refresh();
    } finally {
      setGuardandoDesglose(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="md"
        className="whitespace-nowrap px-3.5"
        onClick={() => {
          setErrorTabla(null);
          setAbierto(true);
        }}
      >
        <Inbox className="size-4" />
        {tg("solicitudes")}
        {solicitudes.length > 0 && (
          <Badge variant="neutra" className="ml-0.5 px-1.5 py-0 text-[11px] font-mono tabular-nums">
            {solicitudes.length}
          </Badge>
        )}
      </Button>

      <Dialog
        open={abierto && fondoAprobar === null}
        onOpenChange={(open) => {
          if (!procesandoId) setAbierto(open);
        }}
      >
        <DialogContent className="md:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{tg("solicitudesTitulo")}</DialogTitle>
            <DialogDescription>{tg("solicitudesDescripcion")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-1">
            {errorTabla && <AvisoError>{errorTabla}</AvisoError>}

            <div className="overflow-x-auto rounded-control border border-linea">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-linea text-xs uppercase tracking-wider text-tinta-2">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{tg("colTipo")}</th>
                    <th className="px-4 py-2.5 font-medium">{tg("colSolicitadoPor")}</th>
                    <th className="px-4 py-2.5 text-right font-medium">{tg("colAcciones")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  <Paginado>{solicitudes.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-xs text-tinta-3">
                        {tg("sinSolicitudesFondo")}
                      </td>
                    </tr>
                  ) : (
                    solicitudes.map((f) => {
                      const ocupado = procesandoId === f.id;
                      const origenNombre =
                        f.origen === "caja"
                          ? (f.cajaNombre ?? tp("origenCaja"))
                          : (f.bancoNombre ?? tp("origenBanco"));
                      return (
                        <tr key={f.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3">
                            <span className="block font-medium text-tinta">
                              {tp("tipoFondoPasaje")}
                            </span>
                            <span className="block text-xs text-tinta-2 font-mono tabular-nums">
                              {formatearMonto(Number(f.monto).toFixed(2), f.moneda)} ·{" "}
                              {origenNombre} · {fechaDdMmYyyy(f.fecha)}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-medium text-tinta">
                            {f.solicitadoPorNombre}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                disabled={!puedeGestionar || Boolean(procesandoId)}
                                onClick={() => manejarClickAprobar(f)}
                              >
                                {ocupado ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Check className="size-3.5" />
                                )}
                                {tg("aprobar")}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                disabled={!puedeGestionar || Boolean(procesandoId)}
                                onClick={() => manejarRechazar(f)}
                              >
                                <X className="size-3.5" />
                                {tg("rechazar")}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}</Paginado>
                </tbody>
              </table>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {fondoAprobar && (
        <ModalDesgloseEfectivo
          abierto={true}
          onOpenChange={(open) => {
            if (!open && !guardandoDesglose) {
              setFondoAprobar(null);
              setErrorDesglose(null);
            }
          }}
          titulo={tp("desgloseAprobarFondoTitulo", {
            caja: fondoAprobar.cajaNombre ?? tp("origenCaja"),
          })}
          etiquetaObjetivo={tp("montoSolicitado")}
          etiquetaConfirmar={tp("confirmarAprobarFondo")}
          moneda={fondoAprobar.moneda}
          montoObjetivo={Number(fondoAprobar.monto) || 0}
          modo="egreso"
          desgloseDisponible={fondoAprobar.cajaDesglose}
          cantidades={cantidades}
          onCambiarCantidad={(denom, cant) => {
            setCantidades((prev) => ({ ...prev, [denom]: cant }));
            setErrorDesglose(null);
          }}
          guardando={guardandoDesglose}
          errorExterno={errorDesglose}
          onConfirmar={confirmarAprobacionConDesglose}
        />
      )}
    </>
  );
}

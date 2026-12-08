"use client";

import { useState } from "react";
import { Check, ShieldCheck, X } from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { EntityLink } from "@/components/acciones/entity-link";
import { useVistaRapida } from "@/components/acciones/vista-rapida";
import { AvatarPersona, PersonaConFoto } from "@/components/app/avatar-persona";
import { CeldaAcciones } from "@/components/app/celda-acciones";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { Locale } from "@/i18n/routing";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { fechaCorta } from "@/lib/fechas";
import { montoUsd } from "@/lib/finanzas";
import { ESTADOS_ABIERTOS, type AccionSolicitud } from "@/lib/solicitudes";
import type { FilaSolicitud } from "@/server/solicitudes/consultas";

import {
  accionesEnFila,
  ConfirmarAccionSolicitud,
  personaDeSolicitud,
} from "./confirmar-accion-solicitud";
import { DetalleSolicitud } from "./detalle-solicitud";
import { EfectoAltaExpediente } from "./efecto-alta-expediente";
import type { CatalogosSolicitud } from "./formulario-solicitud-dinamica";

/**
 * Bandeja de solicitudes (patrón Lista, docs/ux-rules.md): tabla densa; en pantalla
 * estrecha desplaza dentro de su contenedor. Un clic en la fila abre el panel lateral con el detalle y
 * los pasos; aprobar y rechazar se resuelven en la propia fila, con una confirmación
 * que nombra la solicitud.
 *
 * Hay UN solo panel y UN solo diálogo para toda la lista, no uno por fila: el estado
 * guarda el id y se busca en `filas`, así que tras `router.refresh()` el panel abierto
 * enseña el dato nuevo en vez de una copia vieja.
 */
export function ListaSolicitudes({
  filas,
  mostrarSolicitante,
  resaltarId,
  catalogos,
}: {
  filas: readonly FilaSolicitud[];
  /** En la bandeja de quien revisa importa quién lo pidió; en «lo mío» no. */
  mostrarSolicitante: boolean;
  /** Solicitud recién creada: entra resaltada unos segundos. */
  resaltarId?: string;
  catalogos?: CatalogosSolicitud;
}) {
  const t = useTranslations("requests");
  const tl = useTranslations("listas");
  const tEnt = useTranslations("entidades");
  const locale = useLocale() as Locale;
  const vistaRapida = useVistaRapida();
  const [abiertaId, setAbiertaId] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState<{ id: string; accion: AccionSolicitud } | null>(null);

  const abierta = filas.find((f) => f.id === abiertaId) ?? null;
  const porConfirmar = confirmando ? (filas.find((f) => f.id === confirmando.id) ?? null) : null;
  const l = (clave: string) => tl(`solicitudes.${clave}` as never);

  const fecha = (fila: FilaSolicitud) => fechaCorta(fila.creada.slice(0, 10), locale);
  const persona = (fila: FilaSolicitud) => personaDeSolicitud(fila, t("unknownUser"));
  // La misma persona que nombra `personaDeSolicitud`: el estudiante si lo hay, si no quien pidió.
  const fotoDePersona = (fila: FilaSolicitud) =>
    fila.estudiante ? fila.estudiante_foto : fila.solicitante_foto;
  const formatoMontoFila = (fila: FilaSolicitud) =>
    fila.monto === null
      ? null
      : fila.moneda === "DOP"
        ? formatearMonto(fila.monto.toFixed(2), "DOP")
        : montoUsd(fila.monto);

  return (
    <>
      {/* Teléfono: tarjetas que se tocan como en una app (docs/09: tabla en ≥ md, tarjetas en < md). La tabla de
          1080 px con columna fija dejaba el título en dos palabras y los botones encima del texto. */}
      <ul className="space-y-2 md:hidden">
        {filas.map((fila) => {
          const { positiva, puedeRechazar } = accionesEnFila(fila.acciones);
          const monto = formatoMontoFila(fila);

          return (
            <li
              key={fila.id}
              className={`rounded-card border border-linea bg-card shadow-card ${fila.id === resaltarId ? "animate-resaltar" : ""}`}
            >
              <button
                type="button"
                // Un alta abre con la ficha del candidato: se pide al apoyar el dedo para que el panel abra con ella.
                onPointerDown={() => {
                  if (fila.tipo === "alta_expediente" && fila.estudiante_id) void vistaRapida?.cargar("estudiante", fila.estudiante_id);
                }}
                onClick={() => setAbiertaId(fila.id)}
                aria-label={`${l("view")}: ${fila.titulo}`}
                className="flex w-full min-w-0 items-start gap-3 rounded-card p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring active:bg-muted"
              >
                <AvatarPersona nombre={persona(fila)} url={fotoDePersona(fila)} />
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="line-clamp-2 text-sm font-semibold text-tinta">{fila.titulo}</span>
                  <span className="text-meta block truncate">
                    #{fila.folio} · {t(`type.${fila.tipo}` as never)}
                    {mostrarSolicitante && fila.solicitante ? ` · ${fila.solicitante}` : ""}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StatusBadge status={fila.estado} />
                    {fila.requiere_direccion && (
                      <ShieldCheck aria-label={t("needsDirection")} className="size-4 text-tinta-3" />
                    )}
                    {monto && <span className="text-sm font-medium tabular-nums text-tinta">{monto}</span>}
                    <span className="text-meta">{fecha(fila)}</span>
                  </span>
                </span>
              </button>
              {(positiva || puedeRechazar) && (
                <div className="flex gap-2 border-t border-linea px-3 py-2">
                  {positiva && (
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-11 flex-1"
                      onClick={() => setConfirmando({ id: fila.id, accion: positiva })}
                    >
                      <Check />
                      {t(`step.action.${positiva}` as never)}
                    </Button>
                  )}
                  {puedeRechazar && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 text-(--btn-danger-fg)"
                      aria-label={`${t("step.action.rechazar")} · ${fila.titulo}`}
                      onClick={() => setConfirmando({ id: fila.id, accion: "rechazar" })}
                    >
                      <X />
                      {t("step.action.rechazar")}
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto rounded-card border border-linea bg-card shadow-card md:block">
        {/* Misma tabla en todos los anchos: en el móvil el contenedor desplaza en horizontal y la
            columna Solicitud (izquierda) y las acciones (derecha) quedan fijas. `table-fixed` +
            `colgroup` dan anchos definidos y la columna Solicitud, sin ancho, absorbe el sobrante,
            así que no queda hueco a la derecha. */}
        <table className="w-full min-w-[1080px] table-fixed text-sm">
          <colgroup>
            <col />
            {/* Estado: cabe «Pendiente de dirección» + el escudo sin montarse sobre el solicitante. */}
            <col className="w-[215px]" />
            {mostrarSolicitante && <col className="w-[180px]" />}
            <col className="w-[110px]" />
            <col className="w-[110px]" />
            {/* Acciones: la positiva con texto y Rechazar como icono (con nombre accesible): nunca se corta. */}
            <col className="w-[180px]" />
          </colgroup>
          <thead className="text-meta border-b border-linea text-left">
            <tr>
              <th className="sticky left-0 z-10 min-w-[320px] bg-card px-4 py-3 font-medium">{l("column.request")}</th>
              <th className="px-4 py-3 font-medium">{l("column.status")}</th>
              {mostrarSolicitante && <th className="px-4 py-3 font-medium">{l("column.requester")}</th>}
              <th className="px-4 py-3 text-right font-medium">{l("column.amount")}</th>
              <th className="px-4 py-3 font-medium">{l("column.date")}</th>
              <th className="sticky right-0 z-10 bg-card px-4 py-3">
                <span className="sr-only">{l("column.actions")}</span>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-linea">
            {filas.map((fila) => {
              const { positiva, puedeRechazar } = accionesEnFila(fila.acciones);

              return (
                <tr
                  key={fila.id}
                  // El botón de la primera celda es el control accesible; el clic en el resto de la fila
                  // hace lo mismo con el ratón (sin él, la capa que cubría la fila no cabe en una celda fija).
                  onClick={(e) => !(e.target as HTMLElement).closest("button, a") && setAbiertaId(fila.id)}
                  className={`group h-[52px] cursor-pointer transition-colors hover:bg-muted/50 ${fila.id === resaltarId ? "animate-resaltar" : ""}`}
                >
                  <td className="sticky left-0 z-10 min-w-[320px] bg-surface px-4 py-1.5 transition-colors group-hover:bg-muted">
                    <button
                      type="button"
                      onClick={() => setAbiertaId(fila.id)}
                      aria-label={`${l("view")}: ${fila.titulo}`}
                      className="flex w-full min-w-0 items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <AvatarPersona nombre={persona(fila)} url={fotoDePersona(fila)} />
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-sm font-semibold">{fila.titulo}</span>
                        <span className="text-meta block truncate">
                          #{fila.folio} · {t(`type.${fila.tipo}` as never)}
                        </span>
                      </span>
                    </button>
                  </td>
                  <td className="overflow-hidden px-4 py-1.5">
                    <span className="inline-flex max-w-full items-center gap-1.5 whitespace-nowrap">
                      <StatusBadge status={fila.estado} />
                      {fila.requiere_direccion && (
                        <ShieldCheck aria-label={t("needsDirection")} className="size-4 text-tinta-3" />
                      )}
                    </span>
                  </td>
                  {mostrarSolicitante && (
                    <td className="px-4 py-1.5">
                      {fila.solicitante ? (
                        <PersonaConFoto
                          nombre={fila.solicitante}
                          url={fila.solicitante_foto}
                          secundario={
                            fila.estudiante && fila.estudiante !== fila.solicitante ? fila.estudiante : undefined
                          }
                        />
                      ) : (
                        "—"
                      )}
                    </td>
                  )}
                  <td className="px-4 py-1.5 text-right tabular-nums">
                    {formatoMontoFila(fila) ?? <span className="text-meta">—</span>}
                  </td>
                  <td className="text-meta px-4 py-1.5 whitespace-nowrap">{fecha(fila)}</td>
                  {/* Rechazar abre el diálogo que nombra la solicitud y pide el motivo (no hay popover de Radix instalado). */}
                  <CeldaAcciones>
                    {positiva && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        title={t(`step.actionHint.${positiva}` as never)}
                        onClick={() => setConfirmando({ id: fila.id, accion: positiva })}
                      >
                        <Check />
                        {t(`step.action.${positiva}` as never)}
                      </Button>
                    )}
                    {puedeRechazar && (
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="text-(--btn-danger-fg)"
                        aria-label={`${t("step.action.rechazar")} · ${fila.titulo}`}
                        title={t("step.action.rechazar")}
                        onClick={() => setConfirmando({ id: fila.id, accion: "rechazar" })}
                      >
                        <X />
                      </Button>
                    )}
                  </CeldaAcciones>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Sheet open={abierta !== null} onOpenChange={(a) => !a && setAbiertaId(null)}>
        <SheetContent>
          {abierta && (
            <>
              <div className="space-y-2 border-b border-linea px-4 py-5 pr-14 sm:px-6">
                <SheetTitle className="text-section">{abierta.titulo}</SheetTitle>
                <SheetDescription className="text-meta">
                  #{abierta.folio} · {t(`type.${abierta.tipo}` as never)}
                  {formatoMontoFila(abierta) ? ` · ${formatoMontoFila(abierta)}` : ""}
                </SheetDescription>
                {/* Quién lo pidió y sobre quién: nombres que abren su vista rápida sin cerrar la solicitud. */}
                {abierta.solicitante && (
                  <span className="flex items-center gap-2 text-sm">
                    <AvatarPersona url={abierta.solicitante_foto} tamano="sm" />
                    {abierta.solicitante_id ? (
                      <EntityLink tipo="persona" id={abierta.solicitante_id}>
                        {abierta.solicitante}
                      </EntityLink>
                    ) : (
                      abierta.solicitante
                    )}
                  </span>
                )}
                {abierta.estudiante && abierta.estudiante_id && abierta.estudiante !== abierta.solicitante && (
                  <p className="text-meta flex items-center gap-1.5">
                    {tEnt("tipo.estudiante")}
                    <EntityLink tipo="estudiante" id={abierta.estudiante_id}>
                      {abierta.estudiante}
                    </EntityLink>
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={abierta.estado} />
                  {abierta.requiere_direccion && (
                    <span className="text-meta inline-flex items-center gap-1">
                      <ShieldCheck aria-hidden className="size-3.5" />
                      {t("needsDirection")}
                    </span>
                  )}
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
                {/* Antes de decidir un alta: quién es el candidato y qué le pasa al aprobar. */}
                {abierta.tipo === "alta_expediente" && abierta.estudiante_id && (ESTADOS_ABIERTOS as readonly string[]).includes(abierta.estado) && (
                  <div className="mb-5">
                    <EfectoAltaExpediente estudianteId={abierta.estudiante_id} />
                  </div>
                )}
                {/* `key`: al cambiar de solicitud se reinicia el comentario y el estado del formulario. */}
                <DetalleSolicitud key={abierta.id} solicitud={abierta} catalogos={catalogos} />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {porConfirmar && confirmando && (
        <ConfirmarAccionSolicitud
          solicitud={porConfirmar}
          accion={confirmando.accion}
          alCerrar={() => setConfirmando(null)}
        />
      )}
    </>
  );
}

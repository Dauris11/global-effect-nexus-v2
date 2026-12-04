"use client";

import { useTransition } from "react";
import {
  Activity,
  CheckCircle2,
  MailWarning,
  RefreshCw,
  Send,
  ShieldCheck,
  TriangleAlert,
} from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useRouter } from "@/i18n/navigation";
import { fechaConHora } from "@/lib/fechas";
import { TARJETA } from "@/lib/paleta";
import { CLASES_TOKEN } from "@/lib/status-map";
import { cn } from "@/lib/utils";
import {
  procesarColaCorreosAhora,
  reintentarColaCorreo,
} from "@/server/correos/acciones";
import type { EstadoApiCorreos as DatosEstadoApi } from "@/server/correos/consultas";

/**
 * Diagnóstico visible de la API de correos (Resend enviar/recibir) en `/patrocinadores/cartas`.
 * Permite saber al instante si la API responde, si el webhook receptor está configurado y
 * qué correos fallaron al recibirse, enviarse o rebotaron, con botón para reintentar.
 */
export function EstadoApiCorreos({ datos }: { datos: DatosEstadoApi }) {
  const t = useTranslations("sponsorMail.apiStatus");
  const idioma = useLocale() === "en" ? "en" : "es";
  const router = useRouter();
  const avisar = useToast();
  const [consultando, startConsultar] = useTransition();
  const [procesandoCola, startProcesarCola] = useTransition();
  const [reintentandoId, setReintentandoId] = useTransition();

  const statusBadge =
    datos.apiEstado === "conectada"
      ? { status: "activo", label: t("stateConnected") }
      : datos.apiEstado === "solo_envio"
        ? { status: "en_revision", label: t("stateSendOnly") }
        : datos.apiEstado === "sin_clave"
          ? { status: "pendiente", label: t("stateNoKey") }
          : { status: "rechazado", label: t("stateError") };

  const consultarAhora = () => {
    startConsultar(() => {
      router.refresh();
      avisar({ titulo: t("checkedToast") });
    });
  };

  const vaciarCola = () => {
    startProcesarCola(async () => {
      await procesarColaCorreosAhora();
      router.refresh();
      avisar({ titulo: t("queueProcessedToast") });
    });
  };

  const reintentar = (colaId: string) => {
    setReintentandoId(async () => {
      const fd = new FormData();
      fd.set("cola", colaId);
      await reintentarColaCorreo(fd);
      router.refresh();
      avisar({ titulo: t("retriedToast") });
    });
  };

  const totalErrores = datos.colaFallida.length + datos.eventosError.length;

  return (
    <Card className={TARJETA.contenido}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4 text-marca-700" aria-hidden />
              {t("title")}
            </CardTitle>
            <p className="text-sm text-tinta-2">{t("subtitle")}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={statusBadge.status} label={statusBadge.label} />
            <Badge variant={datos.webhookConfigurado ? "marca" : "neutra"} className="gap-1">
              <ShieldCheck className="size-3" aria-hidden />
              {datos.webhookConfigurado ? t("webhookOk") : t("webhookMissing")}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={consultarAhora}
              cargando={consultando}
            >
              <RefreshCw className={cn("size-4", consultando && "animate-spin")} aria-hidden />
              {t("checkNow")}
            </Button>
            {datos.resumenCola.pendientes > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={vaciarCola}
                cargando={procesandoCola}
              >
                <Send className="size-4" aria-hidden />
                {t("flushQueue")}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Métricas de consulta rápida */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-control border border-linea bg-muted/30 p-3">
            <p className="texto-meta">{t("metricPending")}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-tinta">
              {datos.resumenCola.pendientes}
            </p>
          </div>
          <div className="rounded-control border border-linea bg-muted/30 p-3">
            <p className="texto-meta">{t("metricSent")}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-tinta">
              {datos.resumenCola.enviadosCartas}
            </p>
          </div>
          <div className="rounded-control border border-linea bg-muted/30 p-3">
            <p className="texto-meta">{t("metricSendFailed")}</p>
            <p
              className={cn(
                "mt-1 text-xl font-bold tabular-nums",
                datos.resumenCola.fallidos > 0 ? "text-status-danger-fg" : "text-tinta",
              )}
            >
              {datos.resumenCola.fallidos}
            </p>
          </div>
          <div className="rounded-control border border-linea bg-muted/30 p-3">
            <p className="texto-meta">{t("metricBounced")}</p>
            <p
              className={cn(
                "mt-1 text-xl font-bold tabular-nums",
                datos.resumenCola.rebotados > 0 ? "text-status-danger-fg" : "text-tinta",
              )}
            >
              {datos.resumenCola.rebotados}
            </p>
          </div>
        </div>

        {/* Metadatos de conexión y dominios */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-tinta-2">
          <span>
            <b>{t("senderLabel")}:</b> <span className="font-mono text-tinta">{datos.remitente}</span>
          </span>
          {datos.apiCodigoHttp !== null && (
            <span>
              <b>HTTP:</b> <span className="font-mono text-tinta">{datos.apiCodigoHttp}</span>
            </span>
          )}
          <span>
            <b>{t("checkedAt")}:</b> {fechaConHora(datos.consultadoEn, null, idioma)}
          </span>
          {datos.dominios.length > 0 && (
            <span className="flex flex-wrap items-center gap-1.5">
              <b>{t("domainsLabel")}:</b>
              {datos.dominios.map((d) => (
                <Badge key={d.nombre} variant={d.estado === "verified" ? "marca" : "neutra"} className="font-mono text-[11px]">
                  {d.nombre} ({d.estado})
                </Badge>
              ))}
            </span>
          )}
        </div>

        {datos.apiEstado === "error" && (
          <Alert variant="danger">
            <p className="font-semibold">{t("apiErrorTitle")}</p>
            <p className="mt-0.5 font-mono text-xs break-all">
              {datos.apiMensaje ?? t("apiErrorFallback")}
            </p>
          </Alert>
        )}

        {datos.apiEstado === "sin_clave" && (
          <Alert variant="danger">
            <p>{t("apiNoKeyDesc")}</p>
          </Alert>
        )}

        {/* Errores recientes al enviar o recibir */}
        {totalErrores === 0 ? (
          <Alert variant="info">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              {t("noRecentFailures")}
            </span>
          </Alert>
        ) : (
          <div className="space-y-3">
            {datos.colaFallida.length > 0 && (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-tinta">
                  <MailWarning className={cn("size-4", CLASES_TOKEN.danger.icono)} aria-hidden />
                  {t("failedQueueTitle", { n: datos.colaFallida.length })}
                </p>
                <div className="divide-y divide-linea rounded-control border border-linea bg-background">
                  {datos.colaFallida.map((f) => (
                    <div key={f.id} className="flex flex-wrap items-start justify-between gap-3 p-3 text-xs">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            status={f.estado === "fallido" ? "rechazado" : "pendiente"}
                            label={f.estado === "fallido" ? t("queueFailed") : t("queueRetrying", { n: f.intentos })}
                          />
                          <span className="font-mono font-semibold text-tinta break-all">{f.destinatario}</span>
                          <span className="texto-meta">{fechaConHora(f.creado_en, null, idioma)}</span>
                        </div>
                        <p className="truncate text-tinta-2">{f.asunto}</p>
                        {f.ultimo_error && (
                          <p className={cn("rounded border px-2 py-1 font-mono text-[11px] break-all", CLASES_TOKEN.danger.pastilla)}>
                            {f.ultimo_error}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={reintentandoId}
                        onClick={() => reintentar(f.id)}
                      >
                        <RefreshCw className="size-4" aria-hidden />
                        {t("retrySend")}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {datos.eventosError.length > 0 && (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-tinta">
                  <TriangleAlert className={cn("size-4", CLASES_TOKEN.warning.icono)} aria-hidden />
                  {t("eventsTitle", { n: datos.eventosError.length })}
                </p>
                <div className="divide-y divide-linea rounded-control border border-linea bg-background">
                  {datos.eventosError.map((ev) => (
                    <div key={ev.id} className="space-y-1 p-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          status={ev.etapa === "rebote" || ev.etapa === "recepcion" ? "rechazado" : "en_revision"}
                          label={t(`stage.${ev.etapa}`)}
                        />
                        <span className="font-mono font-semibold text-tinta break-all">
                          {ev.destinatario_o_origen}
                        </span>
                        <span className="texto-meta">{fechaConHora(ev.fecha, null, idioma)}</span>
                      </div>
                      <p className="font-mono text-[11px] text-tinta-2 break-all">{ev.detalle}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

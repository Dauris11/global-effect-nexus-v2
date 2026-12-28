import { CheckCircle2, Mail, Send, TriangleAlert } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { TARJETA } from "@/lib/paleta";
import { CLASES_TOKEN } from "@/lib/status-map";
import { cn } from "@/lib/utils";
import type { CartaEnviadaReciente } from "@/server/correos/consultas";

/**
 * Historial del mes de cartas ya reenviadas a los patrocinadores, mostrando los
 * tres puntos de trazabilidad y el estado real reportado por los webhooks de
 * Resend (`email.delivered` y `email.bounced`).
 */
export async function CartasEnviadas({
  cartas,
  buzonConfigurado,
}: {
  cartas: readonly CartaEnviadaReciente[];
  buzonConfigurado: string;
}) {
  const t = await getTranslations("sponsorMail");

  return (
    <div className="space-y-3">
      {cartas.map((carta) => {
        const estadoEntrega = carta.estado_entrega ?? "enviado";
        const buzon = carta.buzon_destino || buzonConfigurado;

        return (
          <Card key={carta.id} className={TARJETA.contenido}>
            <CardContent className="space-y-3 pt-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold break-words">
                    {carta.asunto ?? t("noSubject")}
                  </p>
                  <p className="texto-meta">
                    {carta.automatica
                      ? t("delivery.modeAuto")
                      : carta.revisor
                        ? t("delivery.modeManual", { nombre: carta.revisor })
                        : t("delivery.modeManualSimple")}
                    {" · "}
                    {carta.mes}
                    {carta.modo_envio === "copia" && ` · ${t("mode.sentCopy")}`}
                    {carta.fotos > 0 && ` · ${t("photos.sent", { n: carta.fotos })}`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={carta.a_tiempo ? "marca" : "solida"}>
                    {carta.a_tiempo ? t("onTime") : t("late")}
                  </Badge>

                  {estadoEntrega === "entregado" && (
                    <span
                      className={cn(
                        "inline-flex h-[22px] items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold",
                        CLASES_TOKEN.success.pastilla,
                      )}
                    >
                      <CheckCircle2 className={cn("size-4 shrink-0", CLASES_TOKEN.success.icono)} aria-hidden />
                      {t(carta.modo_envio === "copia" ? "delivery.entregadoCopia" : "delivery.entregado")}
                    </span>
                  )}

                  {estadoEntrega === "rebotado" && (
                    <span
                      className={cn(
                        "inline-flex h-[22px] items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold",
                        CLASES_TOKEN.danger.pastilla,
                      )}
                    >
                      <TriangleAlert className={cn("size-4 shrink-0", CLASES_TOKEN.danger.icono)} aria-hidden />
                      {t("delivery.rebotado")}
                    </span>
                  )}

                  {estadoEntrega === "enviado" && (
                    <Badge variant="neutra" className="gap-1">
                      <Mail className="size-3" aria-hidden />
                      {t("delivery.enviado")}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid gap-2 text-xs md:grid-cols-3">
                <div className="rounded-control border border-linea bg-muted/30 p-2.5">
                  <p className="font-medium text-tinta-2">{t("route.from")}</p>
                  <p className="mt-0.5 font-semibold text-tinta break-words">
                    {carta.estudiante ?? t("unknownStudent")}
                    {carta.matricula ? ` (${carta.matricula})` : ""}
                  </p>
                  <p className="font-mono text-xs text-tinta-2 break-all">{carta.remitente}</p>
                </div>

                <div className="rounded-control border border-linea bg-muted/30 p-2.5">
                  <p className="font-medium text-tinta-2">{t("route.arrivedAt")}</p>
                  <p className="mt-0.5 font-mono font-semibold text-tinta break-all">{buzon}</p>
                </div>

                <div className="rounded-control border border-linea bg-muted/30 p-2.5">
                  <p className="font-medium text-tinta-2">{t("route.goingTo")}</p>
                  <p className="mt-0.5 flex items-center gap-1 font-semibold text-tinta break-words">
                    <Send className="size-4 shrink-0 text-tinta-2" aria-hidden />
                    <span>{carta.patrocinador ?? t("state.sin_patrocinador")}</span>
                    {carta.patrocinador_idioma && (
                      <span className="font-mono text-xs text-tinta-2">
                        · {carta.patrocinador_idioma.toUpperCase()}
                      </span>
                    )}
                  </p>
                  {carta.patrocinador_correo && (
                    <p className="font-mono text-xs text-tinta-2 break-all">
                      {carta.patrocinador_correo}
                    </p>
                  )}
                </div>
              </div>

              {estadoEntrega === "rebotado" && carta.entrega_detalle && (
                <p className={cn("rounded-control border px-3 py-2 text-xs", CLASES_TOKEN.danger.pastilla)}>
                  {carta.entrega_detalle}
                </p>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

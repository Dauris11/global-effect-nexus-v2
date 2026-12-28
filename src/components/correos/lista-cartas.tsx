import {
  AlertCircle,
  Check,
  Inbox,
  Link2,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  UserCheck,
  X,
} from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { TARJETA } from "@/lib/paleta";
import { CLASES_TOKEN } from "@/lib/status-map";
import { cn } from "@/lib/utils";
import {
  aprobarCarta,
  corregirCarta,
  rechazarCarta,
  reprocesarCarta,
  vincularCarta,
} from "@/server/correos/acciones";
import type { CartaPorRevisar } from "@/server/correos/consultas";

import { FotosCarta } from "./fotos-carta";

/**
 * Cartas que esperan a una persona. Es un componente de servidor: cada botón es
 * un formulario con su Server Action, así que no hay estado en el navegador y la
 * decisión no depende de que el JavaScript haya cargado.
 *
 * Muestra explícitamente los tres puntos del recorrido:
 *   1. De quién llegó (estudiante + matrícula + correo remitente)
 *   2. A dónde llegó (buzón receptor de Resend Inbound)
 *   3. A dónde va (patrocinador asignado + correo destino + idioma)
 * Además permite editar la traducción, elegir qué fotos salen y si va directa o con copia antes de aprobar.
 */
export async function ListaCartas({
  cartas,
  estudiantes,
  buzonConfigurado,
  correoFundacion,
  puede,
}: {
  cartas: readonly CartaPorRevisar[];
  estudiantes: readonly { id: string; nombre: string; email: string | null }[];
  buzonConfigurado: string;
  correoFundacion: string;
  /** Permisos propios de las cartas: cada botón sale solo a quien puede usarlo. */
  puede: { editar: boolean; revisar: boolean; aprobar: boolean };
}) {
  const t = await getTranslations("sponsorMail");

  return (
    <div className="space-y-3">
      {cartas.map((carta) => {
        const formularioAprobar = `aprobar-${carta.id}`;
        const seAprueba = puede.aprobar && carta.estado === "retenido" && Boolean(carta.traduccion && carta.estudiante);
        const sinIdentificar = carta.estado === "sin_identificar" || !carta.estudiante;

        return (
          <Card key={carta.id} className={TARJETA.contenido}>
            <CardContent className="space-y-4 pt-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold break-words">
                    {carta.asunto ?? t("noSubject")}
                  </p>
                  <p className="texto-meta break-all">
                    {carta.remitente} · {carta.mes}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="neutra">{t(`state.${carta.estado}`)}</Badge>
                  <Badge variant={carta.a_tiempo ? "marca" : "solida"}>
                    {carta.a_tiempo ? t("onTime") : t("late")}
                  </Badge>
                  {carta.autenticacion !== "pass" && (
                    <Badge variant="solida" className="gap-1">
                      <ShieldAlert className="size-3" />
                      {t("unverified")}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Tres bloques de trazabilidad: De quién llegó → A dónde llegó → A dónde va */}
              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-control border border-linea bg-muted/30 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-tinta-2">
                    {sinIdentificar ? (
                      <AlertCircle className={cn("size-4 shrink-0", CLASES_TOKEN.warning.icono)} aria-hidden />
                    ) : (
                      <UserCheck className="size-4 shrink-0 text-marca-700" aria-hidden />
                    )}
                    {t("route.from")}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-tinta break-words">
                    {sinIdentificar ? t("state.sin_identificar") : carta.estudiante}
                  </p>
                  {carta.matricula && (
                    <p className="mt-0.5 font-mono text-xs text-tinta-2">
                      {t("route.studentCode")}: {carta.matricula}
                    </p>
                  )}
                  <p className="mt-0.5 font-mono text-xs text-tinta-2 break-all">{carta.remitente}</p>
                </div>

                <div className="rounded-control border border-linea bg-muted/30 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-tinta-2">
                    <Inbox className="size-4 shrink-0 text-marca-700" aria-hidden />
                    {t("route.arrivedAt")}
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold text-tinta break-all">
                    {carta.buzon_destino ?? buzonConfigurado}
                  </p>
                  {!carta.buzon_destino && (
                    <p className="mt-0.5 text-xs text-tinta-2">{t("route.configuredFallback")}</p>
                  )}
                </div>

                <div className="rounded-control border border-linea bg-muted/30 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-tinta-2">
                    <Send className="size-4 shrink-0 text-marca-700" aria-hidden />
                    {t("route.goingTo")}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-semibold text-tinta break-words">
                      {carta.patrocinador ?? t("state.sin_patrocinador")}
                    </p>
                    {carta.patrocinador_idioma && (
                      <Badge variant="outline" className="font-mono">
                        {carta.patrocinador_idioma.toUpperCase()}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-tinta-2 break-all">
                    {carta.patrocinador_correo ?? t("route.noSponsorEmail")}
                  </p>
                </div>
              </div>

              {carta.motivos.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {carta.motivos.map((m) => (
                    <Badge key={m} variant="outline">
                      {t(`reasons.${m}`)}
                    </Badge>
                  ))}
                </div>
              )}

              {carta.traduccion && (
                <details className="rounded-control border border-linea px-3 py-2">
                  <summary className="cursor-pointer text-sm font-medium">
                    {t(puede.editar ? "editTranslation" : "translation")}
                  </summary>
                  {puede.editar ? (
                    <form action={corregirCarta} id={`corregir-${carta.id}`} className="mt-2 space-y-2">
                      <input type="hidden" name="carta" value={carta.id} />
                      {seAprueba && <p className="text-xs text-tinta-2">{t("editTranslationHint")}</p>}
                      {/* Quien también aprueba envía lo que está escrito; quien solo corrige, lo guarda. */}
                      <Textarea name="traduccion" form={seAprueba ? formularioAprobar : undefined} aria-label={t("editTranslation")} rows={6} defaultValue={carta.traduccion} />
                      {!seAprueba && carta.estado === "retenido" && (
                        <Button type="submit" variant="outline" size="sm">
                          <Save className="size-4" />
                          {t("saveTranslation")}
                        </Button>
                      )}
                    </form>
                  ) : (
                    <p className="mt-2 text-sm whitespace-pre-wrap break-words">{carta.traduccion}</p>
                  )}
                </details>
              )}

              <details className="rounded-control border border-linea px-3 py-2">
                <summary className="cursor-pointer text-sm font-medium">{t("original")}</summary>
                <p className="mt-2 text-sm whitespace-pre-wrap break-words">{carta.original}</p>
              </details>

              <FotosCarta fotos={carta.fotos} formulario={seAprueba ? formularioAprobar : null} />

              <div className="flex flex-wrap items-end gap-2">
                {seAprueba && (
                  <form id={formularioAprobar} action={aprobarCarta} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="carta" value={carta.id} />
                    <label className="block space-y-1.5">
                      <span className="text-label">{t("mode.label")}</span>
                      <select name="modo" defaultValue="directo" className="campo max-w-full">
                        <option value="directo">{t("mode.directo")}</option>
                        <option value="copia">{t("mode.copia", { correo: correoFundacion })}</option>
                      </select>
                    </label>
                    <Button type="submit" variant="default" size="sm">
                      <Check className="size-4" />
                      {t("approve")}
                    </Button>
                  </form>
                )}
                {puede.revisar && carta.estado !== "sin_identificar" && (
                  <Accion
                    accion={reprocesarCarta}
                    id={carta.id}
                    icono={<RefreshCw className="size-4" />}
                    texto={t("reprocess")}
                  />
                )}
                {puede.revisar && <Accion
                  accion={rechazarCarta}
                  id={carta.id}
                  icono={<X className="size-4" />}
                  texto={t("reject")}
                />}
              </div>

              {puede.editar && carta.estado === "sin_identificar" && (
                <form action={vincularCarta} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="carta" value={carta.id} />
                  <label htmlFor={`est-${carta.id}`} className="sr-only">
                    {t("linkStudent")}
                  </label>
                  <select
                    id={`est-${carta.id}`}
                    name="estudiante"
                    required
                    defaultValue=""
                    className="campo min-w-56"
                  >
                    <option value="" disabled>
                      {t("linkStudent")}
                    </option>
                    {estudiantes.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nombre}
                      </option>
                    ))}
                  </select>
                  <Button type="submit" variant="outline" size="sm">
                    <Link2 className="size-4" />
                    {t("link")}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function Accion({
  accion,
  id,
  icono,
  texto,
}: {
  accion: (datos: FormData) => Promise<void>;
  id: string;
  icono: React.ReactNode;
  texto: string;
}) {
  return (
    <form action={accion}>
      <input type="hidden" name="carta" value={id} />
      <Button type="submit" variant="outline" size="sm">
        {icono}
        {texto}
      </Button>
    </form>
  );
}

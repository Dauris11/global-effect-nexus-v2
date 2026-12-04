"use client";

import { useActionState, useEffect, useState } from "react";
import { Bot, CheckCircle2, Lock, Mail, Save, UserCheck } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TARJETA } from "@/lib/paleta";
import { cn } from "@/lib/utils";
import {
  guardarConfiguracionCorreos,
  type EstadoConfiguracionCorreos,
} from "@/server/correos/acciones";

type Props = {
  esAdmin: boolean;
  buzonRecepcion: string;
  reenvioAutomatico: boolean;
};

const INICIAL: EstadoConfiguracionCorreos = { estado: "inicial" };

/**
 * Panel superior de `/patrocinadores/cartas` para definir el correo receptor
 * de Resend Inbound y alternar entre revisión manual y reenvío automático con
 * Elly AI. Solo roles administradores pueden guardar cambios.
 */
export function ConfiguracionCorreos({
  esAdmin,
  buzonRecepcion,
  reenvioAutomatico,
}: Props) {
  const t = useTranslations("sponsorMail.config");
  const avisar = useToast();
  const [estado, accion, enviando] = useActionState(guardarConfiguracionCorreos, INICIAL);
  const [modoAuto, setModoAuto] = useState(reenvioAutomatico ? "1" : "0");

  useEffect(() => {
    if (estado.estado === "ok") {
      avisar({ titulo: t("saved") });
    } else if (estado.estado === "sin_cambios") {
      avisar({ titulo: t("noChanges") });
    }
  }, [estado, avisar, t]);

  return (
    <Card className={TARJETA.contenido}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-base">{t("title")}</CardTitle>
            <p className="text-sm text-tinta-2">{t("description")}</p>
          </div>
          <Badge variant={reenvioAutomatico ? "marca" : "neutra"} className="gap-1.5">
            {reenvioAutomatico ? <Bot className="size-3.5" /> : <UserCheck className="size-3.5" />}
            {reenvioAutomatico ? t("modeAutoTitle") : t("modeManualTitle")}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {!esAdmin ? (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-control border border-linea bg-muted/40 p-3">
              <p className="text-xs font-medium text-tinta-2">{t("mailboxLabel")}</p>
              <p className="mt-1 font-mono text-sm font-semibold text-tinta break-all">
                {buzonRecepcion}
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-control border border-linea bg-muted/40 p-3 text-xs text-tinta-2">
              <Lock className="size-4 shrink-0" aria-hidden />
              <span>{t("adminOnlyNote")}</span>
            </div>
          </div>
        ) : (
          <form action={accion} className="space-y-4">
            <input type="hidden" name="reenvioAutomatico" value={modoAuto} />

            {estado.estado === "invalido" && (
              <Alert variant="danger">
                <p>{t("invalidMailbox")}</p>
              </Alert>
            )}
            {estado.estado === "error" && (
              <Alert variant="danger">
                <p>{t("error")}</p>
              </Alert>
            )}

            <div className="space-y-2">
              <Label>{t("modeLabel")}</Label>
              <div className="grid gap-3 md:grid-cols-2" role="radiogroup" aria-label={t("modeLabel")}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={modoAuto === "0"}
                  onClick={() => setModoAuto("0")}
                  className={cn(
                    "flex items-start gap-3 rounded-control border p-3 text-left transition-colors",
                    modoAuto === "0"
                      ? "border-marca-500 bg-marca-50/60"
                      : "border-linea bg-background hover:border-linea-fuerte",
                  )}
                >
                  <UserCheck className="mt-0.5 size-4 shrink-0 text-marca-700" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-tinta">{t("modeManualTitle")}</p>
                    <p className="mt-0.5 text-xs text-tinta-2">{t("modeManualDesc")}</p>
                  </div>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={modoAuto === "1"}
                  onClick={() => setModoAuto("1")}
                  className={cn(
                    "flex items-start gap-3 rounded-control border p-3 text-left transition-colors",
                    modoAuto === "1"
                      ? "border-marca-500 bg-marca-50/60"
                      : "border-linea bg-background hover:border-linea-fuerte",
                  )}
                >
                  <Bot className="mt-0.5 size-4 shrink-0 text-marca-700" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-tinta">{t("modeAutoTitle")}</p>
                    <p className="mt-0.5 text-xs text-tinta-2">{t("modeAutoDesc")}</p>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor="buzon-recepcion">{t("mailboxLabel")}</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-2" aria-hidden />
                  <Input
                    id="buzon-recepcion"
                    name="buzonRecepcion"
                    type="email"
                    required
                    placeholder={t("mailboxPlaceholder")}
                    className="pl-9 font-mono text-sm"
                    defaultValue={buzonRecepcion}
                  />
                </div>
              </div>

              <Button type="submit" disabled={enviando} className="shrink-0">
                {estado.estado === "ok" && !enviando ? (
                  <CheckCircle2 className="size-4" aria-hidden />
                ) : (
                  <Save className="size-4" aria-hidden />
                )}
                {enviando ? t("saving") : t("save")}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

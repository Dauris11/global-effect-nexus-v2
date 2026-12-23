"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { AlertCircle, CircleCheck, Loader2 } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { marcarMiAsistencia } from "@/server/bienestar/asistencia-acciones";

type Resultado = Awaited<ReturnType<typeof marcarMiAsistencia>>;

/** Lo que ve el estudiante al abrir el QR. La marca sale de su toque y no de abrir el enlace: una vista previa del enlace no asiste a nadie. */
export function ConfirmarAsistencia({ mes, codigo, nombre }: { mes: string; codigo: string; nombre: string }) {
  const t = useTranslations("servicioMensual.lista");
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [enviando, empezar] = useTransition();
  const hecho = resultado === "ok" || resultado === "ya";

  return (
    <div className="w-full max-w-sm space-y-5 rounded-hoja border border-linea bg-card p-6 text-center shadow-card">
      {hecho ? (
        <div role="status" className="space-y-3">
          <CircleCheck aria-hidden className="mx-auto size-12 text-status-success-fg" />
          <h1 className="text-page font-semibold">{t(resultado === "ok" ? "marcada" : "yaMarcada")}</h1>
          <Button asChild variant="outline">
            <Link href="/portal/estudiante/servicio-mensual">{t("verMes")}</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="space-y-1">
            <h1 className="text-page font-semibold">{t("reunionDe", { mes })}</h1>
            <p className="text-body text-tinta-2">{nombre}</p>
          </div>
          {resultado && (
            <p role="alert" className="flex items-start gap-2 rounded-control bg-tinta px-3 py-2 text-left text-sm text-background">
              <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t(`fallo.${resultado}`)}
            </p>
          )}
          <Button type="button" size="lg" className="w-full" disabled={enviando} onClick={() => empezar(async () => setResultado(await marcarMiAsistencia(mes, codigo).catch(() => "error" as const)))}>
            {enviando ? <Loader2 aria-hidden className="animate-spin" /> : <CircleCheck aria-hidden />}
            {t("confirmar")}
          </Button>
        </>
      )}
    </div>
  );
}

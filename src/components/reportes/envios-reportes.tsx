"use client";

import { useActionState, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CalendarClock, Save, Trash2 } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { fechaCorta } from "@/lib/fechas";
import { FORMATOS_ENVIO, FRECUENCIAS_ENVIO, type EnvioProgramado, type ReporteEnviable } from "@/lib/reportes-envio";
import { programarEnvio, quitarEnvio, type EstadoEnvio } from "@/server/reportes/envios-acciones";

/** `personas` llega solo a quien administra usuarios: los demás programan los suyos. */
export function NuevoEnvio({ reportes, personas, yo }: { reportes: readonly { clave: ReporteEnviable; nombre: string }[]; personas: readonly { id: string; nombre: string }[]; yo: string }) {
  const t = useTranslations("reports.envios");
  const avisar = useToast();
  const [abierto, setAbierto] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoEnvio, FormData>(async (previo, datos) => {
    const r = await programarEnvio(previo, datos);

    if (r.estado === "ok") {
      setAbierto(false);
      avisar({ titulo: t("guardado") });
    }

    return r;
  }, { estado: "inicial" });

  return (
    <>
      <Button type="button" onClick={() => setAbierto(true)}>
        <CalendarClock aria-hidden />
        {t("nuevo")}
      </Button>
      <SidePanelForm open={abierto} onOpenChange={setAbierto} title={t("nuevo")} icon={CalendarClock} submitLabel={t("guardar")} submitIcon={<Save aria-hidden />} pending={enviando} action={enviar}>
        <div className="space-y-1.5">
          <Label htmlFor="envio-reporte">{t("reporte")}</Label>
          <select id="envio-reporte" name="reporte" required className="campo w-full">
            {reportes.map((r) => (
              <option key={r.clave} value={r.clave}>
                {r.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="envio-frecuencia">{t("cada")}</Label>
          <select id="envio-frecuencia" name="frecuencia" required defaultValue="semanal" className="campo w-full">
            {FRECUENCIAS_ENVIO.map((f) => (
              <option key={f} value={f}>
                {t(`frecuencia.${f}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="envio-formato">{t("formato")}</Label>
          <select id="envio-formato" name="formato" required className="campo w-full">
            {FORMATOS_ENVIO.map((f) => (
              <option key={f} value={f}>
                {t(`formatos.${f}`)}
              </option>
            ))}
          </select>
        </div>
        {personas.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="envio-persona">{t("para")}</Label>
            <select id="envio-persona" name="persona" defaultValue={yo} className="campo w-full">
              {personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
        )}
        <p className="text-meta">{t("ayuda")}</p>
        {estado.estado !== "inicial" && estado.estado !== "ok" && (
          <p role="alert" className="text-label text-status-danger-fg">
            {t(`error.${estado.estado}`)}
          </p>
        )}
      </SidePanelForm>
    </>
  );
}

export function ListaEnvios({ envios, nombres }: { envios: readonly EnvioProgramado[]; nombres: Record<string, string> }) {
  const t = useTranslations("reports.envios");
  const idioma = useLocale() === "en" ? "en" : "es";
  const avisar = useToast();
  const [ocupado, empezar] = useTransition();

  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {envios.map((v) => (
        <li key={v.id}>
          <Card className="flex-row flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-semibold">{nombres[v.reporte] ?? v.reporte}</p>
              <p className="text-sm text-tinta-2">
                {t(`frecuencia.${v.frecuencia}`)} · {t(`formatos.${v.formato}`)} · {v.persona}
              </p>
              <p className="text-meta">
                {t("proximo", { fecha: fechaCorta(v.proximo, idioma) })}
                {v.ultimo_estado && v.ultimo_en ? ` · ${t(`ultimo.${v.ultimo_estado}`, { fecha: fechaCorta(v.ultimo_en, idioma) })}` : ""}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={ocupado}
              onClick={() =>
                empezar(async () => {
                  const r = await quitarEnvio(v.id);

                  avisar({ titulo: r.estado === "ok" ? t("quitado") : t("error.error") });
                })
              }
            >
              <Trash2 aria-hidden />
              {t("quitar")}
            </Button>
          </Card>
        </li>
      ))}
    </ul>
  );
}

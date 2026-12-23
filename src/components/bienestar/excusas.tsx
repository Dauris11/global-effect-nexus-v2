"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Check, FileText, Send, X } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { SelectBuscable } from "@/components/ui/select-buscable";
import { Textarea } from "@/components/ui/textarea";
import { MAXIMO_EXCUSA, TIPOS_EXCUSA, type ExcusaMensual } from "@/lib/servicio-mensual";
import { pedirExcusa, registrarExcusa, resolverExcusa, type EstadoExcusa } from "@/server/bienestar/excusas-acciones";

/** Pedir una excusa (el estudiante, para el mes en curso) o registrarla ya aprobada (administración, con `equipo`). */
export function NuevaExcusa({ equipo }: { equipo?: { mes: string; estudiantes: readonly { id: string; nombre: string }[] } }) {
  const t = useTranslations("servicioMensual.excusa");
  const avisar = useToast();
  const [abierto, setAbierto] = useState(false);
  const [elegido, setElegido] = useState("");
  const [estado, enviar, enviando] = useActionState<EstadoExcusa, FormData>(async (previo, datos) => {
    const r = await (equipo ? registrarExcusa : pedirExcusa)(previo, datos);

    if (r.estado === "ok") {
      setAbierto(false);
      setElegido("");
      avisar({ titulo: t(equipo ? "registrada" : "pedida") });
    }

    return r;
  }, { estado: "inicial" });

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAbierto(true)}>
        <FileText aria-hidden />
        {t(equipo ? "registrar" : "pedir")}
      </Button>
      <SidePanelForm open={abierto} onOpenChange={setAbierto} title={t(equipo ? "registrar" : "pedir")} icon={FileText} submitLabel={t(equipo ? "guardar" : "enviar")} submitIcon={<Send aria-hidden />} pending={enviando} action={enviar}>
        {equipo && (
          <>
            <input type="hidden" name="mes" value={equipo.mes} />
            <div className="space-y-1.5">
              <Label htmlFor="excusa-estudiante">{t("estudiante")}</Label>
              <SelectBuscable
                id="excusa-estudiante"
                name="estudiante"
                required
                value={elegido}
                onChange={setElegido}
                opciones={equipo.estudiantes.map((e) => ({ value: e.id, label: e.nombre }))}
                placeholder={t("elegir")}
                placeholderBuscar={t("buscar")}
                sinResultados={t("sinResultados")}
              />
            </div>
          </>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="excusa-tipo">{t("deQue")}</Label>
          <select id="excusa-tipo" name="tipo" required defaultValue="" className="campo w-full">
            <option value="" disabled>
              {t("elegir")}
            </option>
            {TIPOS_EXCUSA.map((x) => (
              <option key={x} value={x}>
                {t(`tipo.${x}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="excusa-motivo">{t("motivo")}</Label>
          <Textarea id="excusa-motivo" name="motivo" required rows={5} maxLength={MAXIMO_EXCUSA} placeholder={t("motivoEjemplo")} />
        </div>
        {estado.estado !== "inicial" && estado.estado !== "ok" && (
          <p role="alert" className="text-label text-status-danger-fg">
            {t(`error.${estado.estado}`)}
          </p>
        )}
      </SidePanelForm>
    </>
  );
}

/** Las excusas del mes para quien decide: aprobar, rechazar (con motivo) o quitar una ya aprobada. */
export function ExcusasDelMes({ excusas }: { excusas: readonly ExcusaMensual[] }) {
  const t = useTranslations("servicioMensual.excusa");
  const avisar = useToast();
  const [rechazando, setRechazando] = useState<ExcusaMensual | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, empezar] = useTransition();

  if (excusas.length === 0) return null;
  const decidir = (id: string, decision: "aprobada" | "rechazada", respuesta = "") =>
    empezar(async () => {
      const r = await resolverExcusa(id, decision, respuesta);

      setRechazando(null);
      setMotivo("");
      if (r.estado !== "ok") avisar({ titulo: t(`error.${r.estado === "inicial" ? "error" : r.estado}`) });
    });

  return (
    <section aria-labelledby="excusas-titulo" className="space-y-3 print:hidden">
      <h2 id="excusas-titulo" className="text-section font-semibold">
        {t("delMes")} <span className="text-tinta-3">({excusas.length})</span>
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {excusas.map((x) => (
          <li key={x.id}>
            <Card className="gap-3 p-4">
              <div>
                <p className="font-semibold">{x.estudiante}</p>
                <p className="text-meta">
                  {t(`tipo.${x.tipo}`)} · {t(`estado.${x.estado}`)}
                </p>
              </div>
              <p className="text-sm whitespace-pre-line">{x.motivo}</p>
              <div className="flex flex-wrap gap-2">
                {x.estado === "pendiente" && (
                  <Button type="button" size="sm" disabled={ocupado} onClick={() => decidir(x.id, "aprobada")}>
                    <Check aria-hidden />
                    {t("aprobar")}
                  </Button>
                )}
                <Button type="button" variant="ghost" size="sm" disabled={ocupado} onClick={() => setRechazando(x)}>
                  <X aria-hidden />
                  {t(x.estado === "pendiente" ? "rechazar" : "quitar")}
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <DialogoConfirmacion
        abierto={rechazando !== null}
        alCambiar={(v) => !v && setRechazando(null)}
        titulo={t("rechazarTitulo")}
        mensaje={t("rechazarMensaje")}
        etiquetaConfirmar={t(rechazando?.estado === "aprobada" ? "quitar" : "rechazar")}
        conMotivo
        etiquetaMotivo={t("porQue")}
        valorMotivo={motivo}
        alCambiarMotivo={setMotivo}
        cargando={ocupado}
        alConfirmar={() => {
          if (rechazando) decidir(rechazando.id, "rechazada", motivo);
        }}
      />
    </section>
  );
}

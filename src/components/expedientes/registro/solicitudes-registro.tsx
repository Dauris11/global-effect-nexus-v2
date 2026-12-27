"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { AlertCircle, Info, UserCheck } from "@/components/ui/icon";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { aprobarRegistro, rechazarRegistro } from "@/server/registro/acciones";
import type { SolicitudPorAtender } from "@/server/registro/consultas";

/** Solo la misma cédula propone por sí sola; un nombre parecido lo decide la persona. */
const propuesta = (s: SolicitudPorAtender) => s.candidatos.find((c) => c.mismaCedula && !c.impide)?.id ?? "";

export function SolicitudesRegistro({ solicitudes }: { solicitudes: readonly SolicitudPorAtender[] }) {
  const t = useTranslations("registroGrupo.equipo");
  const te = useTranslations("estados");
  const avisar = useToast();
  const router = useRouter();
  const [abierta, setAbierta] = useState<SolicitudPorAtender | null>(null);
  const [aRechazar, setARechazar] = useState<SolicitudPorAtender | null>(null);
  const [eleccion, setEleccion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [trabajando, trabajar] = useTransition();
  const elegido = abierta?.candidatos.find((c) => c.id === eleccion);
  const cedulaDistinta = Boolean(elegido?.cedula && !elegido.mismaCedula);
  const conMismaCedula = abierta?.candidatos.some((c) => c.mismaCedula) ?? false;

  const abrir = (s: SolicitudPorAtender) => {
    setAbierta(s);
    setEleccion(propuesta(s));
    setError(null);
  };

  const aprobar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!abierta || !eleccion) return setError("elige");
    trabajar(async () => {
      const r = await aprobarRegistro(
        abierta.id,
        // La casilla de la cédula distinta es obligatoria en el formulario: si se envía, está marcada.
        eleccion === "nuevo" || eleccion === "ninguno" ? { tipo: eleccion } : { tipo: "existente", estudianteId: eleccion, cedulaDistinta },
      ).catch(() => "error" as const);

      if (r !== "ok") return setError(r);
      avisar({ titulo: t("aprobada", { nombre: abierta.nombre }) });
      setAbierta(null);
      router.refresh();
    });
  };

  return (
    <>
      <ul className="divide-y divide-linea overflow-hidden rounded-card border border-linea bg-card">
        {solicitudes.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1 basis-56">
              <p className="truncate font-semibold text-tinta">{s.nombre}</p>
              <p className="text-meta break-words">{[t("grupoN", { n: s.grupo }), s.cedula, s.email].join(" · ")}</p>
              {s.repetida && (
                <p className="text-meta mt-1 flex items-center gap-1.5 text-tinta">
                  <Info aria-hidden className="size-4 shrink-0" />
                  {t("repetida")}
                </p>
              )}
            </div>
            <StatusBadge status={s.aprobada ? "sin_expediente" : "pendiente"} />
            <div className="flex gap-2">
              {!s.aprobada && <Button type="button" size="sm" variant="ghost" onClick={() => setARechazar(s)}>{t("rechazar")}</Button>}
              <Button type="button" size="sm" variant="outline" onClick={() => abrir(s)}>{t(s.aprobada ? "elegirExpediente" : "revisar")}</Button>
            </div>
          </li>
        ))}
      </ul>

      <SidePanelForm
        open={abierta !== null}
        onOpenChange={(v) => !v && setAbierta(null)}
        title={abierta?.nombre ?? ""}
        icon={UserCheck}
        submitLabel={t(abierta?.aprobada ? "vincular" : "aprobar")}
        pending={trabajando}
        onSubmit={aprobar}
      >
        <p className="text-body text-tinta-2">{abierta && [abierta.cedula, abierta.email, t("grupoN", { n: abierta.grupo })].join(" · ")}</p>
        <fieldset className="space-y-2">
          <legend className="text-label mb-2 font-semibold text-tinta">{t("cualEs")}</legend>
          {abierta?.candidatos.map((c) => (
            <Opcion key={c.id} valor={c.id} elegida={eleccion} alElegir={setEleccion} deshabilitada={c.impide !== null}>
              <span className="font-semibold text-tinta">{c.nombre}</span>
              <span className="text-meta block">
                {[c.cedula ?? t("sinCedula"), te(c.estado as never), c.grupo && t("grupoN", { n: c.grupo })].filter(Boolean).join(" · ")}
              </span>
              <span className={cn("text-meta block", c.mismaCedula && "font-semibold text-marca-700")}>{c.impide ? t(`impide.${c.impide}`) : t(c.mismaCedula ? "mismaCedula" : "nombreParecido")}</span>
            </Opcion>
          ))}
          <Opcion valor="nuevo" elegida={eleccion} alElegir={setEleccion} deshabilitada={conMismaCedula}>
            <span className="font-semibold text-tinta">{t("nuevo")}</span>
            <span className="text-meta block">{t(conMismaCedula ? "nuevoNo" : "nuevoAyuda")}</span>
          </Opcion>
          {!abierta?.aprobada && (
            <Opcion valor="ninguno" elegida={eleccion} alElegir={setEleccion}>
              <span className="font-semibold text-tinta">{t("ninguno")}</span>
              <span className="text-meta block">{t("ningunoAyuda")}</span>
            </Opcion>
          )}
        </fieldset>
        {cedulaDistinta && (
          <label className="text-body flex items-start gap-2 text-tinta">
            <input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-marca-500" />
            {t("cedulaDistinta", { suya: abierta?.cedula ?? "", expediente: elegido?.cedula ?? "" })}
          </label>
        )}
        {error && (
          <p role="alert" className="text-label flex items-start gap-2 rounded-control bg-tinta px-3 py-2 text-background">
            <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t(`errores.${error}` as "errores.error")}
          </p>
        )}
      </SidePanelForm>

      <DialogoConfirmacion
        abierto={aRechazar !== null}
        alCambiar={(v) => !v && setARechazar(null)}
        titulo={t("rechazarTitulo", { nombre: aRechazar?.nombre ?? "" })}
        mensaje={t("rechazarMensaje")}
        etiquetaConfirmar={t("rechazar")}
        destructivo
        cargando={trabajando}
        alConfirmar={() =>
          trabajar(async () => {
            const r = aRechazar ? await rechazarRegistro(aRechazar.id).catch(() => "error" as const) : "error";

            setARechazar(null);
            avisar({ titulo: r === "ok" ? t("rechazada") : t(`errores.${r}`) });
            router.refresh();
          })
        }
      />
    </>
  );
}

function Opcion({ valor, elegida, alElegir, deshabilitada = false, children }: { valor: string; elegida: string; alElegir: (v: string) => void; deshabilitada?: boolean; children: React.ReactNode }) {
  return (
    <label className={cn("text-body flex items-start gap-3 rounded-control border p-3", elegida === valor ? "border-marca-500 bg-marca-50" : "border-linea", deshabilitada ? "opacity-60" : "cursor-pointer")}>
      <input type="radio" name="expediente" value={valor} checked={elegida === valor} disabled={deshabilitada} onChange={() => alElegir(valor)} className="mt-1 size-4 shrink-0 accent-marca-500" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

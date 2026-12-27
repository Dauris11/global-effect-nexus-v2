"use client";

import { useActionState, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { CalendarCog, Loader2, Save } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { mesLargo } from "@/lib/fechas";
import { MAXIMO_REUNION, ultimoDomingo, type FechasDelMes } from "@/lib/servicio-mensual";
import { configuracionDelMes, guardarReunionMensual, type EstadoReunionMensual } from "@/server/bienestar/reunion-mensual-acciones";

/**
 * Configurar la reunión mensual, mes a mes: el mismo formulario desde el calendario, la planilla y la lista de
 * asistencia. Al cambiar de mes se lee lo guardado de ese mes, para que guardar uno no copie los datos de otro.
 */
export function ConfigurarReunion({ mes: inicial, meses }: { mes: string; meses: readonly string[] }) {
  const t = useTranslations("servicioMensual.reunionMensual");
  const idioma = useLocale() === "en" ? "en" : "es";
  const avisar = useToast();
  const [abierto, setAbierto] = useState(false);
  const [mes, setMes] = useState(inicial);
  const [datos, setDatos] = useState<FechasDelMes | null>(null);
  const [hay, setHay] = useState(true);
  const [fallo, setFallo] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoReunionMensual, FormData>(async (previo, formulario) => {
    const r = await guardarReunionMensual(previo, formulario).catch(() => ({ estado: "error" as const }));

    if (r.estado === "ok") {
      setAbierto(false);
      avisar({ titulo: t("guardada") });
    }

    return r;
  }, { estado: "inicial" });

  useEffect(() => {
    if (!abierto) return;
    let vivo = true;

    configuracionDelMes(mes)
      .then((d) => {
        if (!vivo) return;
        if (!d) return setFallo(true);
        setHay(!d.sin_reunion);
        setDatos(d);
      })
      .catch(() => vivo && setFallo(true));

    return () => {
      vivo = false;
    };
  }, [abierto, mes]);

  const elegir = (nuevo: string) => {
    setDatos(null);
    setFallo(false);
    setMes(nuevo);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          elegir(inicial);
          setAbierto(true);
        }}
      >
        <CalendarCog aria-hidden />
        {t("configurar")}
      </Button>

      <SidePanelForm open={abierto} onOpenChange={setAbierto} title={t("configurar")} icon={CalendarCog} submitLabel={t("guardar")} submitIcon={<Save aria-hidden />} pending={enviando || !datos} action={enviar}>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="reunion-mes">{t("mes")}</Label>
            <select id="reunion-mes" name="mes" value={mes} onChange={(e) => elegir(e.target.value)} className="campo w-full">
              {[...new Set([...meses, inicial])].sort().map((m) => (
                <option key={m} value={m}>
                  {mesLargo(m, idioma)}
                </option>
              ))}
            </select>
          </div>
          {datos ? (
            <CuandoYDonde key={mes} datos={datos} hay={hay} setHay={setHay} />
          ) : (
            <p role="status" className="text-meta flex items-center gap-2">
              {!fallo && <Loader2 aria-hidden className="size-4 animate-spin" />}
              {t(fallo ? "error.error" : "cargando")}
            </p>
          )}
        </div>
        {datos && <FlyerYLimite key={`detalle-${mes}`} datos={datos} hay={hay} />}
        {estado.estado !== "inicial" && estado.estado !== "ok" && (
          <p role="alert" className="text-label text-status-danger-fg">
            {t(`error.${estado.estado}`)}
          </p>
        )}
      </SidePanelForm>
    </>
  );
}

/** Con «no hay reunión» los campos se esconden y no se quitan: si vuelve a haberla, el lugar y el flyer siguen ahí. */
function CuandoYDonde({ datos, hay, setHay }: { datos: FechasDelMes; hay: boolean; setHay: (hay: boolean) => void }) {
  const t = useTranslations("servicioMensual.reunionMensual");

  return (
    <>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="sin_reunion" value="1" checked={!hay} onChange={(e) => setHay(!e.target.checked)} className="size-5 accent-marca-500" />
        <span className="text-body font-medium">{t("sinReunion")}</span>
      </label>
      <div hidden={!hay} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="reunion-fecha">{t("fecha")}</Label>
            <Input id="reunion-fecha" name="reunion_fecha" type="date" defaultValue={datos.reunion_fecha ?? (datos.sin_reunion ? ultimoDomingo(datos.mes) : "")} aria-describedby="reunion-fecha-ayuda" />
            <p id="reunion-fecha-ayuda" className="text-meta">
              {t("fechaAyuda")}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reunion-hora">{t("hora")}</Label>
            <Input id="reunion-hora" name="reunion_hora" type="time" defaultValue={datos.reunion_hora ?? ""} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reunion-lugar">{t("lugar")}</Label>
          <Input id="reunion-lugar" name="reunion_lugar" maxLength={MAXIMO_REUNION.lugar} defaultValue={datos.reunion_lugar ?? ""} />
        </div>
      </div>
    </>
  );
}

function FlyerYLimite({ datos, hay }: { datos: FechasDelMes; hay: boolean }) {
  const t = useTranslations("servicioMensual.reunionMensual");
  const [quitar, setQuitar] = useState(false);
  const flyer = quitar ? null : datos.flyer;

  return (
    <div className="space-y-4">
      <div hidden={!hay} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="reunion-descripcion">{t("descripcion")}</Label>
          <Textarea id="reunion-descripcion" name="descripcion" rows={3} maxLength={MAXIMO_REUNION.descripcion} defaultValue={datos.descripcion ?? ""} />
        </div>
        {flyer && (
          <div className="flex items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- vista previa de un archivo de Storage */}
            <img src={flyer} alt={datos.flyer_alt ?? t("flyer")} className="max-h-40 rounded-control border border-linea" />
            <Button type="button" variant="ghost" size="sm" onClick={() => setQuitar(true)}>
              {t("quitarFlyer")}
            </Button>
          </div>
        )}
        {quitar && <input type="hidden" name="quitar_flyer" value="1" />}
        <CampoArchivo name="flyer" tipo="imagen" etiqueta={t(flyer ? "cambiarFlyer" : "flyer")} reducirImagenes />
        <div className="space-y-1.5">
          <Label htmlFor="flyer-alt">{t("flyerAlt")}</Label>
          <Input id="flyer-alt" name="flyer_alt" maxLength={MAXIMO_REUNION.alt} defaultValue={datos.flyer_alt ?? ""} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="servicio-limite">{t("limite")}</Label>
        <Input id="servicio-limite" name="servicio_limite" type="date" defaultValue={datos.servicio_limite ?? ""} />
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Check, CheckCircle2, Images, LocateFixed, RotateCcw, UserPlus } from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { useToast } from "@/components/app/toaster";
import { TuUbicacion } from "@/components/habitudes/ubicacion/tu-ubicacion";
import { useUbicacion } from "@/components/habitudes/ubicacion/use-ubicacion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import type { HabitudesLiceo } from "@/lib/habitudes";
import { fechaLarga } from "@/lib/fechas";
import { distanciaMetros } from "@/lib/la-vega-geografia";
import { cn } from "@/lib/utils";
import { completarVisitaLiceoAction, registrarVisitaLiceoAction } from "@/server/habitudes/acciones";
import type { VisitaPropia } from "@/server/habitudes/visita-propia";

/** Tope de `registrarVisitaLiceoAction` (`MAXIMO_FOTOS_VISITA`) y los formatos que admite (`TIPOS_FOTO_VISITA`). */
const MAXIMO_FOTOS = 8;
const EXTENSIONES_FOTO = ["jpg", "jpeg", "png"];

/**
 * Registrar visita en cuatro campos: Liceo, Fecha (hoy), Nº de estudiantes y
 * Fotos. Tema, tanda y observaciones van en «Más detalles». Pensado para el
 * celular: controles de 44 px, teclado numérico y la cámara directa
 * (`capture="environment"`) además de la galería.
 */
export function FormularioVisita({
  liceos,
  hoy,
  visita = null,
}: {
  liceos: HabitudesLiceo[];
  hoy: string;
  /** Una visita propia que se retoma: el borrador llega relleno; a la registrada solo se le añaden fotos. */
  visita?: VisitaPropia | null;
}) {
  const t = useTranslations("habitudes.visitForm");
  const avisar = useToast();
  const idioma = useLocale() === "en" ? "en" : "es";
  const soloFotos = visita?.estado === "completada";

  const [liceoId, setLiceoId] = useState(visita?.liceo_id ?? liceos[0]?.id ?? "");
  // A una visita ya registrada solo se le añaden fotos: su ubicación no cambia y no hay por qué pedirla.
  const { ubicacion, reintentar } = useUbicacion(!soloFotos);
  const [fecha, setFecha] = useState(visita?.fecha ?? hoy);
  // Dónde está ahora solo prueba algo de la visita de hoy; el servidor aplica la misma regla.
  const esDeHoy = fecha === hoy;
  // Las fotos suben directo a Storage al elegirlas (`CampoArchivo`): el envío ya no tiene el tope del cuerpo
  // de la acción, así que no hace falta reducirlas antes. Tras guardar, el campo se vuelve a montar vacío.
  const [subiendo, setSubiendo] = useState(false);
  const [vueltaFotos, setVueltaFotos] = useState(0);
  const [masDetalles, setMasDetalles] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  // Visita recién guardada: en vez de saltar a otra pantalla se ofrece reclutar DESDE ella, que
  // es lo que la Fundación pidió (la ficha queda enlazada a la visita).
  const [guardada, setGuardada] = useState<{ id: string; liceo: string } | null>(null);

  /** Solo cambia el liceo quien lo pide: la posición se lee sola, pero no elige por el profesor. */
  const elegirElMasCercano = () => {
    if (ubicacion.estado !== "lista") return;
    const cercania = (l: HabitudesLiceo) =>
      l.latitud != null && l.longitud != null ? distanciaMetros(ubicacion, { lat: l.latitud, lng: l.longitud }) : Infinity;
    const mejor = liceos.reduce<HabitudesLiceo | null>((m, l) => (cercania(l) < (m ? cercania(m) : Infinity) ? l : m), null);

    if (mejor) setLiceoId(mejor.id);
  };

  const liceo = liceos.find((l) => l.id === liceoId);

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!liceoId) return setError(t("errSchool"));
    const datos = new FormData(e.currentTarget);

    if (visita) datos.set("visita_id", visita.id);
    if (!soloFotos && Number(datos.get("estudiantes_impactados")) <= 0) return setError(t("errStudents"));
    datos.set("liceo_id", liceoId);
    if (esDeHoy && ubicacion.estado === "lista") {
      datos.set("latitud", String(ubicacion.lat));
      datos.set("longitud", String(ubicacion.lng));
    }

    iniciar(async () => {
      const res = await (visita ? completarVisitaLiceoAction : registrarVisitaLiceoAction)(datos);

      if (res.ok && res.id) {
        avisar({ titulo: t("saved") });
        setGuardada({ id: res.id, liceo: liceo?.nombre ?? "" });
        setVueltaFotos((n) => n + 1);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setError(res.mensaje ?? t("errGeneric"));
      }
    });
  };

  if (guardada) {
    return (
      <section aria-live="polite" className="space-y-5 rounded-card border border-linea bg-card p-5 shadow-card sm:p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 aria-hidden className="mt-0.5 size-6 shrink-0 text-tinta" />
          <div className="min-w-0 space-y-1">
            <h2 className="text-section font-semibold">{t("savedTitle", { school: guardada.liceo })}</h2>
            <p className="text-body text-tinta-2">{t("savedHint")}</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button asChild size="lg">
            <Link href={`/habitudes/visitas/precalificacion?visita=${guardada.id}`}>
              <UserPlus aria-hidden />
              {t("recruitFromVisit")}
            </Link>
          </Button>
          {visita ? (
            <Button asChild size="lg" variant="outline">
              <Link href="/habitudes/visitas/registrar">
                <RotateCcw aria-hidden />
                {t("logAnother")}
              </Link>
            </Button>
          ) : (
            <Button type="button" size="lg" variant="outline" onClick={() => setGuardada(null)}>
              <RotateCcw aria-hidden />
              {t("logAnother")}
            </Button>
          )}
          <Button asChild size="lg" variant="ghost">
            <Link href="/habitudes/evidencias">
              <Images aria-hidden />
              {t("seeEvidences")}
            </Link>
          </Button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-6 pb-24 md:pb-0">
      {soloFotos && visita ? (
        <p className="text-body font-semibold">
          {visita.liceo} · {fechaLarga(visita.fecha, idioma)}
        </p>
      ) : (
        <>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="liceo">{t("school")}</Label>
              {esDeHoy && (
                <Button type="button" variant="ghost" size="sm" onClick={elegirElMasCercano} disabled={ubicacion.estado !== "lista"}>
                  <LocateFixed aria-hidden />
                  {t("detect")}
                </Button>
              )}
            </div>
            <select
              id="liceo"
              value={liceoId}
              onChange={(e) => setLiceoId(e.target.value)}
              className="campo w-full"
            >
              {liceos.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="fecha">{t("date")}</Label>
              <Input id="fecha" name="fecha_visita" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} max={hoy} required className="text-base sm:text-sm" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="n">{t("students")}</Label>
              <Input
                id="n"
                name="estudiantes_impactados"
                type="number"
                inputMode="numeric"
                min={1}
                max={2000}
                defaultValue={visita?.estudiantes || undefined}
                required
                className="text-base sm:text-sm"
              />
            </div>
          </div>

          {esDeHoy ? (
            <TuUbicacion
              ubicacion={ubicacion}
              reintentar={reintentar}
              liceo={{ lat: liceo?.latitud ?? null, lng: liceo?.longitud ?? null }}
              nombreLiceo={liceo?.nombre ?? ""}
            />
          ) : (
            <p className="text-meta">{t("locationOnlyToday")}</p>
          )}
        </>
      )}

      {/* Sin `capture`: en el celular el selector ofrece la cámara y la galería a la vez. */}
      <CampoArchivo
        key={vueltaFotos}
        name="fotos"
        tipo="imagen"
        // Evidencia desde el liceo con datos móviles: la foto se reduce en el teléfono antes de subirla.
        reducirImagenes
        etiqueta={t("photos")}
        extensiones={EXTENSIONES_FOTO}
        multiple
        maxArchivos={MAXIMO_FOTOS - (visita?.fotos ?? 0)}
        onSubiendoCambio={setSubiendo}
      />

      {!soloFotos && (
        <div className="border-t border-linea pt-4">
          <button
            type="button"
            aria-expanded={masDetalles}
            onClick={() => setMasDetalles((v) => !v)}
            className="text-label flex min-h-11 w-full items-center justify-between text-tinta-2"
          >
            {t("moreDetails")}
          </button>
          <div className={cn("mt-3 space-y-4", !masDetalles && "hidden")}>
            <div className="space-y-2">
              <Label htmlFor="tema">{t("topic")}</Label>
              <Input id="tema" name="tema_impartido" defaultValue={visita?.tema} maxLength={180} className="text-base sm:text-sm" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tanda">{t("shift")}</Label>
              <select id="tanda" name="tanda" defaultValue={visita?.tanda ?? "matutina"} className="campo w-full">
                <option value="matutina">{t("shifts.matutina")}</option>
                <option value="vespertina">{t("shifts.vespertina")}</option>
                <option value="jornada_extendida">{t("shifts.jornada_extendida")}</option>
                <option value="nocturna">{t("shifts.nocturna")}</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="obs">{t("notes")}</Label>
              <Textarea id="obs" name="observaciones" defaultValue={visita?.observaciones ?? undefined} rows={3} maxLength={1200} />
            </div>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-body flex items-start gap-2 rounded-control bg-tinta p-3 text-background">
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}

      {/* En el celular el botón queda fijo sobre la barra de pestañas (h-16). */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-linea bg-background/95 p-3 backdrop-blur-md md:static md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <Button type="submit" size="lg" className="w-full md:w-auto" cargando={pendiente} disabled={subiendo}>
          <Check aria-hidden />
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

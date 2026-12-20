"use client";

import { useEffect, useState, useTransition } from "react";
import { AlertCircle, Camera, Clock, LocateFixed, MapPin } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { EmptyState } from "@/components/app/empty-state";
import { Paginado } from "@/components/app/paginado";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { estadoDeBloque, evaluarUbicacion, sePuedeMarcar, type BloqueDelDia } from "@/lib/habitudes-horario";
import { registrarClaseAction } from "@/server/habitudes/horario-acciones";

/** Tope de `registrarClaseAction` (`MAXIMO_FOTOS`) y los formatos que admite (`TIPOS_FOTO`). */
const MAXIMO_FOTOS = 8;
const EXTENSIONES_FOTO = ["jpg", "jpeg", "png"];

type Coordenadas = Record<string, { lat: number | null; lng: number | null }>;
type Ubicacion = { estado: "buscando" } | { estado: "lista"; lat: number; lng: number } | { estado: "sin_permiso" };

/**
 * «Mi clase de ahora y las próximas de hoy» del profesor. Cada bloque muestra su estado y, si
 * ya se puede marcar, el botón «Marcar clase y subir evidencia». El panel pide la ubicación al
 * abrirse y enseña una estimación de la distancia al liceo; la que vale es la que recalcula el
 * servidor con las coordenadas guardadas del liceo.
 */
export function ClasesDeHoy({ bloques, ahora, coordenadas }: { bloques: BloqueDelDia[]; ahora: string; coordenadas: Coordenadas }) {
  const t = useTranslations("habitudes.horario");
  const [bloqueAbierto, setBloqueAbierto] = useState<BloqueDelDia | null>(null);

  if (bloques.length === 0) {
    return <EmptyState icon={Clock} title={t("hoyVacio")} description={t("hoyVacioDesc")} readOnly />;
  }

  // La «de ahora» es la primera que ya se puede marcar y sigue sin marca; si no, la próxima.
  const actual =
    bloques.find((b) => sePuedeMarcar(b, ahora) && !b.evidencia_id && ahora <= b.hora_fin) ??
    bloques.find((b) => !b.sin_clases && ahora < b.hora_inicio);

  return (
    <>
      <ul className="space-y-3">
        <Paginado como="item">{bloques.map((b) => {
          const estado = estadoDeBloque(b, ahora);
          const puede = sePuedeMarcar(b, ahora);

          return (
            <li key={b.id} className="rounded-card border border-linea bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="text-section tabular-nums">
                    {b.hora_inicio}–{b.hora_fin}
                  </p>
                  <p className="text-body flex items-center gap-1.5 text-tinta-2">
                    <MapPin aria-hidden className="size-4 shrink-0" />
                    <span className="truncate">{b.liceo_nombre}</span>
                  </p>
                  {b.sin_clases && b.motivo_sin_clases && <p className="text-meta">{b.motivo_sin_clases}</p>}
                  {b.evidencia_id && (
                    <p className="text-meta tabular-nums">
                      {t("marcadaA", { hora: b.hora_marca ?? "—", fotos: b.fotos })}
                      {b.distancia_m != null && ` · ${t("aMetros", { m: b.distancia_m })}`}
                    </p>
                  )}
                </div>
                <StatusBadge status={estado} />
              </div>
              {puede && (
                <Button
                  type="button"
                  size="lg"
                  variant={b.id === actual?.id ? "primary" : "secondary"}
                  className="mt-3 w-full sm:w-auto"
                  onClick={() => setBloqueAbierto(b)}
                >
                  <Camera aria-hidden />
                  {b.evidencia_id ? t("agregarFotos") : t("marcarClase")}
                </Button>
              )}
            </li>
          );
        })}</Paginado>
      </ul>

      {bloqueAbierto && (
        <PanelMarcarClase
          key={bloqueAbierto.id}
          bloque={bloqueAbierto}
          liceo={coordenadas[bloqueAbierto.liceo_id] ?? { lat: null, lng: null }}
          alCerrar={() => setBloqueAbierto(null)}
        />
      )}
    </>
  );
}

function PanelMarcarClase({
  bloque,
  liceo,
  alCerrar,
}: {
  bloque: BloqueDelDia;
  liceo: { lat: number | null; lng: number | null };
  alCerrar: () => void;
}) {
  const t = useTranslations("habitudes.horario");
  const router = useRouter();
  const avisar = useToast();
  const [ubicacion, setUbicacion] = useState<Ubicacion>({ estado: "buscando" });
  // Las fotos suben directo a Storage al elegirlas (`CampoArchivo`): sin el tope del cuerpo de la acción ya no
  // hace falta reducirlas antes. Aquí solo se cuentan, para el aviso de «sin fotos».
  const [cuantasFotos, setCuantasFotos] = useState(0);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const pedir = () =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setUbicacion({ estado: "lista", lat: coords.latitude, lng: coords.longitude }),
      () => setUbicacion({ estado: "sin_permiso" }),
      // Sin caché: una posición de hace un rato es justo lo que no sirve para decir dónde está ahora.
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );

  const leerUbicacion = () => {
    if (!("geolocation" in navigator)) return setUbicacion({ estado: "sin_permiso" });
    setUbicacion({ estado: "buscando" });
    pedir();
  };

  // La ubicación se pide sola al abrir el panel: el profesor no tiene que acordarse.
  useEffect(() => {
    if ("geolocation" in navigator) pedir();
    else queueMicrotask(() => setUbicacion({ estado: "sin_permiso" }));
  }, []);

  const estimada =
    ubicacion.estado === "lista" ? evaluarUbicacion(liceo, { lat: ubicacion.lat, lng: ubicacion.lng }) : null;

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (subiendo) return;
    if (cuantasFotos === 0) return setError(t("errores.sin_fotos"));
    const datos = new FormData(e.currentTarget);

    datos.set("horario_id", bloque.id);
    if (ubicacion.estado === "lista") {
      datos.set("latitud", String(ubicacion.lat));
      datos.set("longitud", String(ubicacion.lng));
    }

    iniciar(async () => {
      const res = await registrarClaseAction(datos);

      if (!res.ok) return setError(t(`errores.${res.codigo}`));
      avisar({
        titulo:
          res.en_liceo === true ? t("guardadaEnLiceo") : res.en_liceo === false ? t("guardadaFuera") : t("guardada"),
      });
      alCerrar();
      router.refresh();
    });
  };

  return (
    <SidePanelForm
      open
      onOpenChange={(abierto) => !abierto && alCerrar()}
      title={t("panelTitulo", { liceo: bloque.liceo_nombre })}
      description={`${bloque.hora_inicio}–${bloque.hora_fin}`}
      submitLabel={t("guardarClase")}
      submitIcon={<Camera />}
      pending={pendiente}
      onSubmit={enviar}
      moreDetails={
        <>
          <div className="space-y-1.5">
            <Label htmlFor="clase-tema">{t("tema")}</Label>
            <Input id="clase-tema" name="tema_impartido" maxLength={180} className="text-base sm:text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="clase-obs">{t("observaciones")}</Label>
            <Textarea id="clase-obs" name="observaciones" rows={3} maxLength={1200} />
          </div>
        </>
      }
    >
      <div className="flex items-start gap-3 rounded-control border border-linea p-3" aria-live="polite">
        <LocateFixed aria-hidden className="mt-0.5 size-5 shrink-0 text-tinta-2" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-label">{t("tuUbicacion")}</p>
          <p className="text-meta">
            {ubicacion.estado === "buscando" && t("buscandoUbicacion")}
            {ubicacion.estado === "sin_permiso" && t("sinUbicacion")}
            {estimada && estimada.distancia_m == null && t("liceoSinUbicacion")}
            {estimada && estimada.distancia_m != null && t("aMetrosDelLiceo", { m: estimada.distancia_m })}
          </p>
        </div>
        {estimada?.en_liceo != null && <StatusBadge status={estimada.en_liceo ? "en_liceo" : "fuera_del_liceo"} />}
        {ubicacion.estado === "sin_permiso" && (
          <Button type="button" variant="ghost" size="sm" onClick={leerUbicacion}>
            {t("reintentar")}
          </Button>
        )}
      </div>

      {/* Sin `capture`: en el celular el selector ofrece la cámara y la galería a la vez. */}
      <CampoArchivo
        name="fotos"
        tipo="imagen"
        // Evidencia desde el liceo con datos móviles: la foto se reduce en el teléfono antes de subirla.
        reducirImagenes
        etiqueta={t("fotos")}
        extensiones={EXTENSIONES_FOTO}
        multiple
        maxArchivos={MAXIMO_FOTOS}
        onCambio={(refs) => {
          setError(null);
          setCuantasFotos(refs.length);
        }}
        onSubiendoCambio={setSubiendo}
      />

      <div className="space-y-1.5">
        <Label htmlFor="clase-n">{t("estudiantes")}</Label>
        <Input
          id="clase-n"
          name="estudiantes_impactados"
          type="number"
          inputMode="numeric"
          min={0}
          max={2000}
          className="text-base sm:text-sm"
        />
      </div>

      {error && (
        <p role="alert" className="text-body flex items-start gap-2 rounded-control bg-tinta p-3 text-background">
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </SidePanelForm>
  );
}

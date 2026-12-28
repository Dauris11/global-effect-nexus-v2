"use client";

import { useState, useTransition } from "react";
import { Building2, MapPinned, Pencil, Plus, Power, UserPlus, X } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { StatusBadge } from "@/components/app/status-badge";
import { PanelAsignarProfesor, PanelLiceo, PanelVincularEstudiante } from "@/components/habitudes/liceos/paneles-liceo";
import { UbicarLiceo } from "@/components/habitudes/ubicar-liceo";
import { MapaLaVega, type LiceoMapaItem } from "@/components/mapa/mapa-la-vega";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import type { HabitudesLiceo } from "@/lib/habitudes";
import { estadoDeLiceo } from "@/lib/habitudes-estado";
import { buscarMunicipio } from "@/lib/la-vega-geografia";
import { cn } from "@/lib/utils";
import { cambiarActivoLiceoAction, quitarProfesorLiceoAction } from "@/server/habitudes/liceos-acciones";

import { Paginado } from "@/components/app/paginado";
type Panel =
  | { tipo: "liceo"; liceo: HabitudesLiceo | null }
  | { tipo: "profesor"; liceo: HabitudesLiceo }
  | { tipo: "estudiante"; liceo: HabitudesLiceo };

type Confirmacion =
  | { tipo: "quitar"; liceo: HabitudesLiceo; profesorId: string; profesorNombre: string }
  | { tipo: "desactivar"; liceo: HabitudesLiceo };

/**
 * Liceos de la dirección: aquí se crea y edita cada liceo, se decide qué profesor da clases en
 * cuál (antes estaba en «Equipo») y se fija su ubicación exacta en el mapa, que es contra la
 * que el servidor mide si el profesor está en el liceo al marcar su clase.
 */
export function GestionLiceos({
  liceos,
  docentes,
  estudiantes,
  hoy,
  soloLectura,
}: {
  liceos: HabitudesLiceo[];
  docentes: { id: string; nombre: string; email: string }[];
  estudiantes: { id: string; nombre: string; matricula: string | null }[];
  hoy: string;
  /** Administración: la misma red y el mapa, sin ninguna acción. */
  soloLectura: boolean;
}) {
  const t = useTranslations("habitudes.liceosGestion");
  const tMapa = useTranslations("common.mapa");
  const tEstados = useTranslations("habitudes.schools.states");
  const router = useRouter();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [confirmar, setConfirmar] = useState<Confirmacion | null>(null);
  const [pendiente, iniciar] = useTransition();

  const activos = liceos.filter((l) => l.activo);
  const inactivos = liceos.filter((l) => !l.activo);
  const [ubicarId, setUbicarId] = useState(activos.find((l) => l.latitud == null)?.id ?? activos[0]?.id ?? "");

  const ubicar = (id: string) => {
    setUbicarId(id);
    document.getElementById("ubicar-liceo-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Los liceos sin coordenadas se pintan huecos en el centro de su municipio hasta que alguien los ubique.
  const paraMapa: LiceoMapaItem[] = activos.flatMap((l) => {
    const exacto = l.latitud != null && l.longitud != null;
    const centro = buscarMunicipio(l.municipio)?.centro;
    if (!exacto && !centro) return [];

    return [
      {
        id: l.id,
        nombre: l.nombre,
        codigo: l.codigo,
        direccion: l.direccion,
        municipio: l.municipio,
        sector: l.sector,
        latitud: exacto ? l.latitud! : centro![0],
        longitud: exacto ? l.longitud! : centro![1],
        aproximado: !exacto,
        ultimaVisita: l.ultimaVisita,
        profesores: l.profesoresAsignados?.map((p) => ({ nombre: p.profesorNombre, tanda: p.tanda })),
        estudiantesCount: l.totalEstudiantes,
      },
    ];
  });

  const ejecutarConfirmacion = () =>
    iniciar(async () => {
      if (confirmar?.tipo === "quitar") await quitarProfesorLiceoAction(confirmar.liceo.id, confirmar.profesorId);
      if (confirmar?.tipo === "desactivar") await cambiarActivoLiceoAction(confirmar.liceo.id, false);
      setConfirmar(null);
      router.refresh();
    });

  return (
    <div className="space-y-8">
      {!soloLectura && (
        <div className="flex justify-end">
          <Button type="button" onClick={() => setPanel({ tipo: "liceo", liceo: null })}>
            <Plus aria-hidden />
            {t("nuevo")}
          </Button>
        </div>
      )}

      {activos.length === 0 && soloLectura ? (
        <EmptyState icon={Building2} title={t("vacio")} readOnly />
      ) : activos.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={t("vacio")}
          action={
            <Button type="button" onClick={() => setPanel({ tipo: "liceo", liceo: null })}>
              <Plus aria-hidden />
              {t("nuevo")}
            </Button>
          }
        />
      ) : (
        /* `grid-cols-1` y no `grid` a secas: la columna implícita mide lo que el nombre más largo (`max-content`)
           y en el teléfono la tarjeta se salía 100 px; `grid-cols-1` es `minmax(0, 1fr)` y el nombre se trunca. */
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Paginado como="item">{activos.map((l) => {
            const estado = estadoDeLiceo(l.ultimaVisita ?? null, hoy);
            // Un chip por profesor aunque tenga varias tandas en el mismo liceo.
            const profesores = [...new Map((l.profesoresAsignados ?? []).map((p) => [p.profesorId, p])).values()];

            return (
              <li key={l.id} className="space-y-3 rounded-card border border-linea bg-card p-4 shadow-card">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-section truncate">{l.nombre}</p>
                    <p className="text-meta truncate">
                      {[l.municipio, l.sector].filter(Boolean).join(" · ")}
                      {l.latitud == null && ` · ${t("sinUbicacion")}`}
                    </p>
                  </div>
                  <StatusBadge status={estado} label={tEstados(estado)} />
                  {!soloLectura && <MenuMasAcciones
                    compacto
                    acciones={[
                      { etiqueta: t("editar"), icono: <Pencil />, onClick: () => setPanel({ tipo: "liceo", liceo: l }) },
                      { etiqueta: t("ubicar"), icono: <MapPinned />, onClick: () => ubicar(l.id) },
                      { etiqueta: t("vincularEstudiante"), icono: <UserPlus />, onClick: () => setPanel({ tipo: "estudiante", liceo: l }) },
                      { etiqueta: t("desactivar"), icono: <Power />, peligro: true, onClick: () => setConfirmar({ tipo: "desactivar", liceo: l }) },
                    ]}
                  />}
                </div>

                <div className="space-y-2">
                  <p className="text-label">{t("profesores")}</p>
                  {profesores.length === 0 ? (
                    <p className="text-meta">{t("sinProfesores")}</p>
                  ) : (
                    <ul className="flex flex-wrap gap-2">
                      {profesores.map((p) => (
                        <li key={p.profesorId} className="flex items-center gap-1 min-h-8 rounded-full border border-linea py-0.5 pr-0.5 pl-3 text-label">
                          <span className={cn("max-w-48 truncate", soloLectura && "pr-3")}>{p.profesorNombre}</span>
                          {!soloLectura && <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("quitarProfesor", { nombre: p.profesorNombre })}
                            title={t("quitarProfesor", { nombre: p.profesorNombre })}
                            onClick={() => setConfirmar({ tipo: "quitar", liceo: l, profesorId: p.profesorId, profesorNombre: p.profesorNombre })}
                          >
                            <X aria-hidden />
                          </Button>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {!soloLectura && <Button type="button" variant="secondary" size="sm" onClick={() => setPanel({ tipo: "profesor", liceo: l })} disabled={docentes.length === 0}>
                    <UserPlus aria-hidden />
                    {t("asignarProfesor")}
                  </Button>}
                </div>
              </li>
            );
          })}</Paginado>
        </ul>
      )}

      {activos.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-section">{tMapa("redLiceos.titulo")}</h2>
            <span className="text-meta">
              {tMapa("redLiceos.geolocalizados", { n: paraMapa.filter((l) => !l.aproximado).length, total: activos.length })}
            </span>
          </div>
          <MapaLaVega modo="liceos" liceos={paraMapa} altura="460px" etiqueta={tMapa("redLiceos.etiqueta")} />
          {!soloLectura && <UbicarLiceo liceos={activos} liceoId={ubicarId} alCambiarLiceo={setUbicarId} />}
        </section>
      )}

      {inactivos.length > 0 && (
        <details className="rounded-card border border-linea bg-card p-4">
          <summary className="text-label min-h-11 cursor-pointer content-center text-tinta-2">{t("inactivos", { n: inactivos.length })}</summary>
          <ul className="mt-2 divide-y divide-linea">
            <Paginado como="item">{inactivos.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-2 py-2">
                <span className="text-body min-w-0 truncate">{l.nombre}</span>
                {!soloLectura && <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  cargando={pendiente}
                  onClick={() =>
                    iniciar(async () => {
                      await cambiarActivoLiceoAction(l.id, true);
                      router.refresh();
                    })
                  }
                >
                  <Power aria-hidden />
                  {t("reactivar")}
                </Button>}
              </li>
            ))}</Paginado>
          </ul>
        </details>
      )}

      {panel?.tipo === "liceo" && <PanelLiceo liceo={panel.liceo} alCerrar={() => setPanel(null)} />}
      {panel?.tipo === "profesor" && <PanelAsignarProfesor liceo={panel.liceo} docentes={docentes} alCerrar={() => setPanel(null)} />}
      {panel?.tipo === "estudiante" && (
        <PanelVincularEstudiante liceo={panel.liceo} estudiantes={estudiantes} alCerrar={() => setPanel(null)} />
      )}

      <DialogoConfirmacion
        abierto={confirmar !== null}
        alCambiar={(v) => !v && setConfirmar(null)}
        titulo={
          confirmar?.tipo === "quitar"
            ? t("quitarProfesorTitulo", { nombre: confirmar.profesorNombre, liceo: confirmar.liceo.nombre })
            : t("desactivarTitulo", { liceo: confirmar?.liceo.nombre ?? "" })
        }
        mensaje={confirmar?.tipo === "quitar" ? t("quitarProfesorAviso") : t("desactivarAviso")}
        etiquetaConfirmar={confirmar?.tipo === "quitar" ? t("quitar") : t("desactivar")}
        destructivo
        cargando={pendiente}
        alConfirmar={ejecutarConfirmacion}
      />
    </div>
  );
}

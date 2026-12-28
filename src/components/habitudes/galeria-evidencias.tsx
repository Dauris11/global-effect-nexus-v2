"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  BadgeCheck,
  Building2,
  Loader2,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  GraduationCap,
  MapPin,
  Sparkles,
  User,
  Users,
  X,
} from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { EntityLink } from "@/components/acciones/entity-link";
import { StatusBadge } from "@/components/app/status-badge";
import { VerEnMapa } from "@/components/habitudes/ubicacion/ver-en-mapa";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { HabitudesLiceo, HabitudesVisitaEvidencia } from "@/lib/habitudes";
import { estadoDeUbicacion } from "@/lib/habitudes-horario";
import { cn } from "@/lib/utils";
import { auditarVisitaHabitudesAction } from "@/server/habitudes/acciones";

interface GaleriaEvidenciasProps {
  visitasIniciales: HabitudesVisitaEvidencia[];
  liceos: HabitudesLiceo[];
  puedeAuditar?: boolean;
}

export function GaleriaEvidencias({
  visitasIniciales,
  liceos,
  puedeAuditar = false,
}: GaleriaEvidenciasProps) {
  const t = useTranslations("habitudes");

  // Se lee de las props, no de un estado inicializado con ellas: así la
  // visita recién registrada (o recién auditada) aparece al revalidar la
  // página sin tener que recargarla.
  const visitas = visitasIniciales;
  const [auditando, startAuditar] = useTransition();
  const [visitaEnCurso, setVisitaEnCurso] = useState<string | null>(null);
  const [errorAuditoria, setErrorAuditoria] = useState<string | null>(null);

  const auditar = (visitaId: string) => {
    setErrorAuditoria(null);
    setVisitaEnCurso(visitaId);
    startAuditar(async () => {
      const res = await auditarVisitaHabitudesAction(visitaId);
      if (!res.ok) setErrorAuditoria(res.mensaje ?? t("auditError"));
      setVisitaEnCurso(null);
    });
  };
  const [liceoFiltro, setLiceoFiltro] = useState<string>("todos");
  const [fotoModal, setFotoModal] = useState<{ url: string; titulo: string } | null>(
    null,
  );

  const visitasFiltradas = visitas.filter((v) => {
    return liceoFiltro === "todos" || v.liceo_id === liceoFiltro;
  });

  return (
    <div className="space-y-6">
      {/* Filtro por Liceo */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-tinta/70 mr-1">
          {t("filterByHighSchool")}:
        </span>
        <button
          type="button"
          onClick={() => setLiceoFiltro("todos")}
          className={cn(
            "rounded-full px-3 py-1.5 text-xs font-semibold transition-all active:scale-95",
            liceoFiltro === "todos"
              ? "bg-primary text-primary-foreground"
              : "border border-linea-fuerte bg-card text-tinta-2 hover:bg-muted/60",
          )}
        >
          {t("catAll")} ({visitas.length})
        </button>
        {liceos.map((lic) => {
          const cuenta = visitas.filter((v) => v.liceo_id === lic.id).length;
          return (
            <button
              key={lic.id}
              type="button"
              onClick={() => setLiceoFiltro(lic.id)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition-all active:scale-95",
                liceoFiltro === lic.id
                  ? "bg-primary text-primary-foreground"
                  : "border border-linea-fuerte bg-card text-tinta-2 hover:bg-muted/60",
              )}
            >
              {lic.nombre} ({cuenta})
            </button>
          );
        })}
      </div>

      {errorAuditoria && (
        <p role="alert" className="flex items-center gap-2 rounded-control bg-tinta p-3 text-sm text-background">
          <AlertCircle className="size-4 shrink-0" />
          {errorAuditoria}
        </p>
      )}

      {/* Lista de Visitas con Galería */}
      {visitasFiltradas.length === 0 ? (
        <Card className="border-dashed border-2 py-12 text-center">
          <CardContent className="space-y-2">
            <Building2 className="mx-auto size-8 text-tinta/30" />
            <p className="font-semibold text-tinta">{t("emptyVisitsTitle")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {visitasFiltradas.map((visita) => (
            <Card
              key={visita.id}
              className="border-linea-fuerte bg-card p-5 shadow-xs transition-shadow hover:shadow-md"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <EntityLink tipo="liceo" id={visita.liceo_id} className="text-sm font-semibold">
                      {visita.liceo_nombre}
                    </EntityLink>
                    <Badge variant="neutra" className="capitalize">
                      {visita.tanda}
                    </Badge>
                    <span className="flex items-center gap-1 text-xs text-tinta/60">
                      <Calendar className="size-3.5" />
                      {visita.fecha_visita}
                    </span>
                    {/* Dónde estaba al registrarla, según el servidor. */}
                    {visita.horario_id && (
                      <span className="flex items-center gap-1 text-xs text-tinta/60 tabular-nums">
                        <Clock className="size-4" />
                        {t("horario.claseDeLas", { hora: visita.hora_clase ?? "—" })}
                      </span>
                    )}
                    <StatusBadge status={estadoDeUbicacion(visita)} />
                    {visita.distancia_m != null && (
                      <span className="text-xs text-tinta/60 tabular-nums">{t("horario.aMetros", { m: visita.distancia_m })}</span>
                    )}
                    <VerEnMapa evidencia={{ ...visita, liceo: visita.liceo_nombre, profesor: visita.facilitador_nombre }} />
                  </div>

                  <h3 className="text-base font-bold text-tinta">
                    {visita.tema_impartido}
                  </h3>

                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-tinta-2">
                    <span className="flex items-center gap-1 font-semibold text-marca-700">
                      <Users className="size-4" />
                      {visita.estudiantes_impactados} {t("studentsImpactedLabel")}
                    </span>
                    <span className="flex items-center gap-1 text-tinta/60">
                      <User className="size-4" />
                      {visita.facilitador_nombre}
                    </span>
                    <span className="flex items-center gap-1 text-tinta/60">
                      <MapPin className="size-4" />
                      {visita.distrito_educativo}
                    </span>
                  </p>

                  {visita.observaciones && (
                    <blockquote className="rounded-r-control border-l-2 border-marca-500 bg-muted/40 p-2.5 text-xs text-tinta-2 italic">
                      &ldquo;{visita.observaciones}&rdquo;
                    </blockquote>
                  )}
                </div>

                <div className="flex shrink-0 flex-col items-end gap-2">
                  {visita.estado === "auditada" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
                      <BadgeCheck className="size-3.5" />
                      {t("statusAudited")}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-marca-50 px-3 py-1 text-xs font-semibold text-marca-700">
                      <CheckCircle2 className="size-4" />
                      {t("statusCompleted")}
                    </span>
                  )}
                  {puedeAuditar && visita.estado === "completada" && (
                    <Button
                      type="button"
                      size="lg"
                      variant="outline"
                      cargando={auditando && visitaEnCurso === visita.id}
                      disabled={auditando}
                      onClick={() => auditar(visita.id)}
                      className="gap-1.5"
                    >
                      {auditando && visitaEnCurso === visita.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <BadgeCheck className="size-4" />
                      )}
                      {t("auditVisitButton")}
                    </Button>
                  )}
                </div>
              </div>

              {/* Mosaico de Fotografías de Evidencia */}
              {visita.fotos_urls && visita.fotos_urls.length > 0 && (
                <div className="mt-4 border-t border-linea pt-3">
                  <p className="mb-2 text-xs font-semibold text-tinta/70">
                    {t("photoEvidenceLabel")} ({visita.fotos_urls.length}):
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {visita.fotos_urls.map((foto, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setFotoModal({
                            url: foto,
                            titulo: `${visita.liceo_nombre} — ${visita.tema_impartido}`,
                          })
                        }
                        className="group relative aspect-video overflow-hidden rounded-control border border-linea-fuerte bg-muted text-left transition-transform active:scale-95 hover:opacity-90"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={foto}
                          alt={`Evidencia ${idx + 1}`}
                          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <span className="absolute bottom-1 right-1 flex size-6 items-center justify-center rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <Eye className="size-4" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Lightbox / Modal de Fotografía en Alta Resolución */}
      <Dialog open={!!fotoModal} onOpenChange={(v) => !v && setFotoModal(null)}>
        <DialogContent className="max-w-3xl p-4">
          <DialogHeader className="mb-2">
            <DialogTitle className="text-sm font-semibold truncate text-tinta">
              {fotoModal?.titulo}
            </DialogTitle>
          </DialogHeader>
          {fotoModal && (
            <div className="overflow-hidden rounded-control bg-ink/90">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={fotoModal.url}
                alt={fotoModal.titulo}
                className="max-h-[75vh] w-full object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

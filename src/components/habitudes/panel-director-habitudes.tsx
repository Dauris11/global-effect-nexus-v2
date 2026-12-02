"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import {
  Building2,
  UserPlus,
} from "lucide-react";

import { UbicarLiceo } from "@/components/habitudes/ubicar-liceo";
import { MapaLaVega, type LiceoMapaItem } from "@/components/mapa/mapa-la-vega";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { HabitudesLiceo, ProfesorMonitoreoItem, TandaLiceo } from "@/lib/habitudes";
import { buscarMunicipio } from "@/lib/la-vega-geografia";
import {
  asignarEstudianteLiceoAction,
  asignarProfesorLiceoAction,
} from "@/server/habitudes/acciones";

interface PropsPanelDirector {
  liceos: HabitudesLiceo[];
  profesores: ProfesorMonitoreoItem[];
  docentesDisponibles: Array<{ id: string; nombre: string; email: string }>;
  estudiantesDisponibles: Array<{ id: string; nombre: string; matricula: string | null }>;
  /** Qué parte del panel dibujar: el mapa de liceos o el centro de asignaciones. */
  parte?: "liceos" | "asignaciones";
}

export function PanelDirectorHabitudes({
  liceos,
  profesores,
  docentesDisponibles,
  estudiantesDisponibles,
  parte = "liceos",
}: PropsPanelDirector) {
  const [tabAccion, setTabAccion] = useState<"profesor" | "estudiante">("profesor");
  const [profesorId, setProfesorId] = useState(docentesDisponibles[0]?.id ?? "");
  const [liceoId, setLiceoId] = useState(liceos[0]?.id ?? "");
  const [tanda, setTanda] = useState("matutina");
  const [estudianteId, setEstudianteId] = useState(estudiantesDisponibles[0]?.id ?? "");
  const [grado, setGrado] = useState("5to Secundaria");
  const [seccion, setSeccion] = useState("A");

  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const tMapa = useTranslations("common.mapa");
  const tHab = useTranslations("habitudes");
  const tDir = useTranslations("habitudes.director");
  const tTanda = (tanda: TandaLiceo) =>
    ({
      matutina: tHab("shiftMorning"),
      vespertina: tHab("shiftAfternoon"),
      jornada_extendida: tHab("shiftExtended"),
      nocturna: tHab("shiftNight"),
    })[tanda] ?? tanda;

  // Los liceos sin coordenadas no desaparecen del mapa: se pintan huecos en
  // el centro de su municipio, marcados como aproximados, hasta que alguien
  // los ubique con «Ubicar liceo».
  const liceosParaMapa: LiceoMapaItem[] = liceos.flatMap((l) => {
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
        profesores: l.profesoresAsignados?.map((p) => ({
          nombre: p.profesorNombre,
          tanda: tTanda(p.tanda),
        })),
        estudiantesCount: l.totalEstudiantes,
      },
    ];
  });
  const geolocalizados = liceosParaMapa.filter((l) => !l.aproximado).length;

  const handleAsignarProfesor = (e: React.FormEvent) => {
    e.preventDefault();
    setMensaje(null);

    startTransition(async () => {
      const res = await asignarProfesorLiceoAction({
        liceoId,
        profesorId,
        tanda,
        // Valor de datos que se guarda en la base, no texto de interfaz: no se traduce.
        materiaTaller: "Liderazgo Habitudes",
      });

      if (res.ok) {
        setMensaje({ tipo: "exito", texto: res.mensaje ?? tDir("okProfesor") });
      } else {
        setMensaje({ tipo: "error", texto: res.mensaje ?? tDir("errProfesor") });
      }
    });
  };

  const handleAsignarEstudiante = (e: React.FormEvent) => {
    e.preventDefault();
    setMensaje(null);

    startTransition(async () => {
      const res = await asignarEstudianteLiceoAction({
        liceoId,
        estudianteId,
        grado,
        seccion,
      });

      if (res.ok) {
        setMensaje({ tipo: "exito", texto: res.mensaje ?? tDir("okEstudiante") });
      } else {
        setMensaje({ tipo: "error", texto: res.mensaje ?? tDir("errEstudiante") });
      }
    });
  };

  return (
    <div className="space-y-8">
      {/* 1. Red de liceos en el mapa */}
      {parte === "liceos" && <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="texto-titulo-seccion flex items-center gap-2">
              <Building2 className="size-5 text-marca-600" />
              {tMapa("redLiceos.titulo")}
            </h3>
          </div>
          <span className="texto-meta">
            {tMapa("redLiceos.geolocalizados", { n: geolocalizados, total: liceos.length })}
          </span>
        </div>

        <MapaLaVega
          modo="liceos"
          liceos={liceosParaMapa}
          altura="460px"
          etiqueta={tMapa("redLiceos.etiqueta")}
        />

        {liceos.length > 0 && <UbicarLiceo liceos={liceos} />}
      </section> }

      {/* 3. CENTRO DE ASIGNACIONES (PROFESORES Y ESTUDIANTES A LICEOS) */}
      {parte === "asignaciones" && (
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="size-4 text-marca-500" />
              {tDir("asignacionesTitulo")}
            </CardTitle>

            <div className="inline-flex rounded-full border border-linea bg-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTabAccion("profesor")}
                className={`cursor-pointer rounded-full px-3 py-1 font-medium transition-colors ${
                  tabAccion === "profesor"
                    ? "bg-card text-tinta shadow-card"
                    : "text-tinta-2 hover:text-tinta"
                }`}
              >
                {tDir("tabProfesor")}
              </button>
              <button
                type="button"
                onClick={() => setTabAccion("estudiante")}
                className={`cursor-pointer rounded-full px-3 py-1 font-medium transition-colors ${
                  tabAccion === "estudiante"
                    ? "bg-card text-tinta shadow-card"
                    : "text-tinta-2 hover:text-tinta"
                }`}
              >
                {tDir("tabEstudiante")}
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
        {mensaje && (
          <Alert variant={mensaje.tipo === "exito" ? "info" : "danger"}>
            {mensaje.texto}
          </Alert>
        )}

        {/* Formulario 1: Asignar Profesor */}
        {tabAccion === "profesor" && (
          <form onSubmit={handleAsignarProfesor} className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-tinta-2 mb-1">
                {tDir("profesorLabel")}
              </label>
              <select
                value={profesorId}
                onChange={(e) => setProfesorId(e.target.value)}
                className="w-full h-9 rounded-control border border-linea bg-card px-3 text-xs outline-none focus:border-marca-500"
              >
                {docentesDisponibles.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.nombre} ({doc.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-tinta-2 mb-1">
                {tDir("liceoLabel")}
              </label>
              <select
                value={liceoId}
                onChange={(e) => setLiceoId(e.target.value)}
                className="w-full h-9 rounded-control border border-linea bg-card px-3 text-xs outline-none focus:border-marca-500"
              >
                {liceos.map((lic) => (
                  <option key={lic.id} value={lic.id}>
                    {lic.nombre} ({lic.municipio ?? tDir("municipioPorDefecto")})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-tinta-2 mb-1">
                {tDir("tandaLabel")}
              </label>
              <select
                value={tanda}
                onChange={(e) => setTanda(e.target.value)}
                className="w-full h-9 rounded-control border border-linea bg-card px-3 text-xs outline-none focus:border-marca-500"
              >
                <option value="matutina">{tTanda("matutina")}</option>
                <option value="vespertina">{tTanda("vespertina")}</option>
                <option value="jornada_extendida">{tTanda("jornada_extendida")}</option>
                <option value="nocturna">{tTanda("nocturna")}</option>
              </select>
            </div>

            <div className="flex items-end">
              <Button size="md"
                type="submit"
                cargando={isPending}
                className="w-full"
              >
                {isPending ? tDir("asignando") : tDir("guardarAsignacion")}
              </Button>
            </div>
          </form>
        )}

        {/* Formulario 2: Vincular Estudiante */}
        {tabAccion === "estudiante" && (
          <form onSubmit={handleAsignarEstudiante} className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-tinta-2 mb-1">
                {tDir("estudianteLabel")}
              </label>
              <select
                value={estudianteId}
                onChange={(e) => setEstudianteId(e.target.value)}
                className="w-full h-9 rounded-control border border-linea bg-card px-3 text-xs outline-none focus:border-marca-500"
              >
                {estudiantesDisponibles.map((est) => (
                  <option key={est.id} value={est.id}>
                    {est.nombre} {est.matricula ? `(${est.matricula})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-tinta-2 mb-1">
                {tDir("liceoDestino")}
              </label>
              <select
                value={liceoId}
                onChange={(e) => setLiceoId(e.target.value)}
                className="w-full h-9 rounded-control border border-linea bg-card px-3 text-xs outline-none focus:border-marca-500"
              >
                {liceos.map((lic) => (
                  <option key={lic.id} value={lic.id}>
                    {lic.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-tinta-2 mb-1">
                {tDir("gradoLabel")}
              </label>
              <input
                type="text"
                value={grado}
                onChange={(e) => setGrado(e.target.value)}
                placeholder={tDir("gradoPlaceholder")}
                className="w-full h-9 rounded-control border border-linea bg-card px-3 text-xs outline-none focus:border-marca-500"
              />
            </div>

            <div className="flex items-end">
              <Button size="md"
                type="submit"
                cargando={isPending}
                className="w-full"
              >
                {isPending ? tDir("vinculando") : tDir("vincularEstudiante")}
              </Button>
            </div>
          </form>
        )}
        </CardContent>
      </Card>
      )}
    </div>
  );
}

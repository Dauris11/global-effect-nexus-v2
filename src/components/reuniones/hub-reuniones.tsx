"use client";

import { useState, useTransition } from "react";
import {
  Calendar,
  CalendarCheck,
  CalendarPlus,
  Clock,
  FileText,
  MapPin,
  Search,
  MonitorSmartphone,
  Users,
  Video,
  X,
  CheckCircle2,
  ClipboardCheck,
  AlertCircle,
  Ban,
  ListChecks,
  Repeat,
} from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { AvatarPersona } from "@/components/app/avatar-persona";
import { StatusBadge } from "@/components/app/status-badge";
import { Paginado } from "@/components/app/paginado";
import { fechaCorta } from "@/lib/fechas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import { ALERTA_RIESGO, AZUL, AZUL_OSCURO, AZUL_SUAVE, PILDORA_FILTRO } from "@/lib/paleta";
import { cn } from "@/lib/utils";
import type {
  CandidatoParticipante,
  MetricasReuniones,
  Reunion,
} from "@/lib/reuniones";
import { CompartirEnlace } from "@/components/reuniones/compartir-enlace";
import { BotonUnirseLlamada } from "@/components/reuniones/boton-unirse-llamada";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { FormularioAgendarReunion } from "@/components/reuniones/formulario-agendar-reunion";
import { abrirVentanaLlamada, enlaceSeguro } from "@/lib/enlaces-llamada";
import {
  cambiarEstadoLlamadaAction,
  guardarMinutaReunionAction,
  reunirseAhoraAction,
  cancelarReunionAction,
} from "@/server/reuniones/acciones";

export function HubReuniones({
  reunionesIniciales,
  candidatos,
  metricas,
  usuarioActualId,
  puedeGestionar,
  puedeAgendar,
  maximoSala,
  abrirAgendarAlCargar = false,
}: {
  reunionesIniciales: Reunion[];
  candidatos: CandidatoParticipante[];
  metricas: MetricasReuniones;
  usuarioActualId: string;
  puedeGestionar: boolean;
  puedeAgendar: boolean;
  maximoSala: number;
  abrirAgendarAlCargar?: boolean;
}) {
  const t = useTranslations("reuniones");
  const idioma = useLocale() === "en" ? "en" : "es";
  const router = useRouter();
  const [reuniones, setReuniones] = useState<Reunion[]>(reunionesIniciales);
  // La lista local sigue a la del servidor: tras agendar se refresca la página
  // y la reunión llega con sus participantes reales (los ids que luego usa la
  // minuta para el pase de asistencia).
  const [reunionesPrevias, setReunionesPrevias] = useState(reunionesIniciales);
  if (reunionesPrevias !== reunionesIniciales) {
    setReunionesPrevias(reunionesIniciales);
    setReuniones(reunionesIniciales);
  }
  const [filtroTipo, setFiltroTipo] = useState<string>("todos");
  const [filtroEstado, setFiltroEstado] = useState<string>("todas");
  const [busqueda, setBusqueda] = useState<string>("");

  // Modales
  const [dialogoAgendarAbierto, setDialogoAgendarAbierto] = useState(
    abrirAgendarAlCargar && puedeAgendar,
  );
  const [ahoraAbierto, setAhoraAbierto] = useState(false);
  const [tituloAhora, setTituloAhora] = useState("");
  const [reunionParaMinuta, setReunionParaMinuta] = useState<Reunion | null>(null);
  const [reunionParaCancelar, setReunionParaCancelar] = useState<Reunion | null>(null);

  // Formulario minuta
  const [textoMinuta, setTextoMinuta] = useState("");
  const [asistencias, setAsistencias] = useState<Record<string, string>>({});
  const [marcarRealizada, setMarcarRealizada] = useState(true);

  // Motivo de cancelación
  const [motivoCancelacion, setMotivoCancelacion] = useState("");
  // En una serie que se repite, cancelar también las fechas que siguen (0212).
  const [cancelarSiguientes, setCancelarSiguientes] = useState(false);

  const [isPending, startTransition] = useTransition();
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  // Filtrado de reuniones
  const reunionesFiltradas = reuniones.filter((r) => {
    if (filtroTipo !== "todos" && r.tipo !== filtroTipo) return false;
    if (filtroEstado !== "todas") {
      if (filtroEstado === "programadas" && r.estado !== "programada" && r.estado !== "reprogramada") return false;
      if (filtroEstado === "realizadas" && r.estado !== "realizada") return false;
    }
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase();
      const coincideTitulo = r.titulo.toLowerCase().includes(q);
      const coincideDesc = (r.descripcion ?? "").toLowerCase().includes(q);
      const coincideOrganizador = r.organizador_nombre.toLowerCase().includes(q);
      const coincideLugar = (r.lugar_o_enlace ?? "").toLowerCase().includes(q);
      if (!coincideTitulo && !coincideDesc && !coincideOrganizador && !coincideLugar) {
        return false;
      }
    }
    return true;
  });

  function reunirseAhora(e: React.FormEvent) {
    e.preventDefault();
    setMensajeError(null);
    startTransition(async () => {
      const res = await reunirseAhoraAction(tituloAhora).catch(() => ({ error: "error_iniciar" as const, reunionId: undefined }));

      if (res.reunionId) router.push(`/calendario/reuniones/sala/${res.reunionId}`);
      else {
        // El aviso sale en la página: con la ventana abierta quedaría tapado.
        setAhoraAbierto(false);
        setMensajeError(t(`feedback.errors.${res.error ?? "error_iniciar"}`));
      }
    });
  }

  function abrirModalMinuta(reunion: Reunion) {
    setReunionParaMinuta(reunion);
    setTextoMinuta(reunion.conclusiones_o_minuta ?? "");
    const mapa: Record<string, string> = {};
    // Lo ya registrado se respeta; lo pendiente o confirmado se propone como asistió.
    for (const p of reunion.participantes ?? []) {
      mapa[p.id] =
        p.asistencia === "ausente" || p.asistencia === "justificada" ? p.asistencia : "asistio";
    }
    setAsistencias(mapa);
  }

  function handleGuardarMinuta(e: React.FormEvent) {
    e.preventDefault();
    if (!reunionParaMinuta) return;
    setMensajeError(null);

    const formData = new FormData();
    formData.set("reunion_id", reunionParaMinuta.id);
    formData.set("minuta", textoMinuta);
    formData.set("marcar_realizada", String(marcarRealizada));
    formData.set("asistencias", JSON.stringify(asistencias));

    startTransition(async () => {
      const res = await guardarMinutaReunionAction({}, formData);
      if (res.error) {
        setMensajeError(t(`feedback.errors.${res.error}`));
      } else {
        // Con tareas dentro, el paso que sigue es repartirlas, y eso está en el acta.
        if (res.tareas) router.push(`/calendario/reuniones/acta/${reunionParaMinuta.id}`);
        setMensajeExito(t("feedback.minutesSaved"));
        setReuniones((prev) =>
          prev.map((r) =>
            r.id === reunionParaMinuta.id
              ? {
                  ...r,
                  conclusiones_o_minuta: textoMinuta,
                  estado: marcarRealizada ? "realizada" : r.estado,
                }
              : r
          )
        );
        setReunionParaMinuta(null);
      }
    });
  }

  function handleCancelarReunion(e: React.FormEvent) {
    e.preventDefault();
    if (!reunionParaCancelar) return;
    setMensajeError(null);

    const formData = new FormData();
    formData.set("reunion_id", reunionParaCancelar.id);
    formData.set("motivo", motivoCancelacion);
    if (cancelarSiguientes) formData.set("siguientes", "1");

    startTransition(async () => {
      const res = await cancelarReunionAction({}, formData);
      if (res.error) {
        setMensajeError(t(`feedback.errors.${res.error}`));
      } else {
        if (cancelarSiguientes) router.refresh();
        setCancelarSiguientes(false);
        setMensajeExito(t("feedback.cancelled"));
        setReuniones((prev) =>
          prev.map((r) =>
            r.id === reunionParaCancelar.id
              ? { ...r, estado: "cancelada" }
              : r
          )
        );
        setReunionParaCancelar(null);
        setMotivoCancelacion("");
      }
    });
  }

  return (
    <div className="space-y-6">
      <SidePanelForm
        open={ahoraAbierto}
        onOpenChange={setAhoraAbierto}
        title={t("actions.meetNow")}
        icon={Video}
        submitLabel={t("actions.startNow")}
        submitIcon={<Video className="size-4" />}
        pending={isPending}
        onSubmit={reunirseAhora}
      >
        <div className="space-y-1.5">
          <Label htmlFor="reu-ahora-titulo">{t("dialogNow.subject")}</Label>
          <Input
            id="reu-ahora-titulo"
            autoFocus
            maxLength={160}
            placeholder={t("dialogSchedule.subjectPlaceholder")}
            value={tituloAhora}
            onChange={(e) => setTituloAhora(e.target.value)}
          />
        </div>
      </SidePanelForm>

      {/* Banner de mensajes de éxito o error */}
      {mensajeExito && (
        <div className="flex items-center justify-between rounded-control border border-marca-600/30 bg-marca-50/50 p-4 text-sm text-marca-900 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-marca-600" />
            <span className="font-medium">{mensajeExito}</span>
          </div>
          <button
            type="button"
            onClick={() => setMensajeExito(null)}
            className="text-marca-700 hover:text-marca-900"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {mensajeError && (
        <div className="flex items-center justify-between rounded-control border border-linea bg-muted p-4 text-sm text-tinta animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-5 text-tinta" />
            <span className="font-medium">{mensajeError}</span>
          </div>
          <button
            type="button"
            onClick={() => setMensajeError(null)}
            className="text-tinta-2 hover:text-tinta"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Métricas destacadas */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="border-linea bg-card shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-marca-600 mb-1">
              <Calendar className="size-4" />
              <span className="text-xs font-semibold text-tinta-2">
                {t("metrics.total")}
              </span>
            </div>
            <div className="text-2xl font-bold text-tinta">
              {metricas.total_reuniones}
            </div>
          </CardContent>
        </Card>

        <Card className="border-linea bg-card shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-marca-600 mb-1">
              <Clock className="size-4" />
              <span className="text-xs font-semibold text-tinta-2">
                {t("metrics.scheduled")}
              </span>
            </div>
            <div className="text-2xl font-bold text-tinta">
              {metricas.programadas}
            </div>
          </CardContent>
        </Card>

        <Card className="border-linea bg-card shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-marca-600 mb-1">
              <CalendarCheck className="size-4" />
              <span className="text-xs font-semibold text-tinta-2">
                {t("metrics.completedMonth")}
              </span>
            </div>
            <div className="text-2xl font-bold text-tinta">
              {metricas.realizadas_mes}
            </div>
          </CardContent>
        </Card>

        <Card className="border-linea bg-card shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-marca-600 mb-1">
              <Users className="size-4" />
              <span className="text-xs font-semibold text-tinta-2">
                {t("metrics.attendees")}
              </span>
            </div>
            <div className="text-2xl font-bold text-tinta">
              {metricas.total_participantes}
            </div>
          </CardContent>
        </Card>
      </div>


      {/* Barra de controles, filtros y acción de agendar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 size-4 text-tinta-2" />
            <Input
              type="text"
              placeholder={t("filters.searchPlaceholder")}
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select value={filtroEstado} onValueChange={setFiltroEstado}>
            <SelectTrigger className="w-auto min-w-36" aria-label={t("filters.status")}>
              <SelectValue placeholder={t("filters.status")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">{t("filters.all")}</SelectItem>
              <SelectItem value="programadas">{t("status.programada")}</SelectItem>
              <SelectItem value="realizadas">{t("status.realizada")}</SelectItem>
            </SelectContent>
          </Select>

          <Select value={filtroTipo} onValueChange={setFiltroTipo}>
            <SelectTrigger className="w-auto min-w-40" aria-label={t("filters.type")}>
              <SelectValue placeholder={t("filters.type")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">{t("filters.allTypes")}</SelectItem>
              <SelectItem value="coordinacion">{t("types.coordinacion")}</SelectItem>
              <SelectItem value="tutoria">{t("types.tutoria")}</SelectItem>
              <SelectItem value="seguimiento_estudiante">{t("types.seguimiento_estudiante")}</SelectItem>
              <SelectItem value="departamental">{t("types.departamental")}</SelectItem>
              <SelectItem value="direccion">{t("types.direccion")}</SelectItem>
              <SelectItem value="general">{t("types.general")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {puedeAgendar && (
        <div className="flex shrink-0 flex-wrap gap-2 max-sm:[&>button]:flex-1">
        <Button size="lg" type="button" variant="outline" onClick={() => setAhoraAbierto(true)} className="gap-2">
          <Video className="size-4.5" />
          {t("actions.meetNow")}
        </Button>
        <Button size="lg"
          type="button"
          onClick={() => {
              setMensajeError(null);
              setDialogoAgendarAbierto(true);
            }}
          className="gap-2 shrink-0"
        >
          <CalendarPlus className="size-4.5" />
          <span>{t("actions.scheduleNew")}</span>
        </Button>
        </div>
        )}
      </div>

      {/* Lista de tarjetas de reuniones */}
      {reunionesFiltradas.length === 0 ? (
        <Card className="border-dashed border-linea p-12 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted text-tinta-2 mb-3">
            <Calendar className="size-6" />
          </div>
          <h3 className="text-base font-semibold text-tinta">
            {t("empty.title")}
          </h3>
          {puedeAgendar && (
          <Button size="lg"
            type="button"
            variant="outline"
            onClick={() => {
              setMensajeError(null);
              setDialogoAgendarAbierto(true);
            }}
            className="mt-4 gap-2"
          >
            <CalendarPlus className="size-4" />
            {t("actions.scheduleNew")}
          </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Paginado como="bloque">
          {reunionesFiltradas.map((r) => {
            const esAnfitrionOAdmin =
              puedeGestionar || r.organizador_usuario_id === usuarioActualId;
            const porHacerse = r.estado === "programada" || r.estado === "reprogramada";
            const tieneMinuta = Boolean(r.conclusiones_o_minuta);
            const hayAcciones =
              (r.modalidad !== "presencial" && r.estado !== "cancelada" && r.estado !== "realizada") ||
              (esAnfitrionOAdmin && r.estado !== "cancelada");

            return (
              <Card
                key={r.id}
                id={`reunion-${r.id}`}
                className={cn(
                  "scroll-mt-16 flex flex-col border-linea bg-card transition-[border-color] hover:border-linea-fuerte",
                  r.estado === "cancelada" && "bg-muted/30"
                )}
              >
                <CardHeader className="space-y-2 p-5 pb-3">
                  {/* El estado va con su pastilla estándar; tipo y folio son datos, no chips: tres pastillas
                      seguidas competían con el título (15 dic 2026). */}
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-section line-clamp-2 leading-snug font-semibold text-tinta">{r.titulo}</h3>
                    <StatusBadge status={r.estado} className="mt-0.5" />
                  </div>
                  <p className="text-label text-tinta-2">
                    {t(`types.${r.tipo}` as never) || r.tipo}
                    <span className="text-tinta-3 tabular-nums"> · {t("cards.folio", { n: String(r.folio).padStart(3, "0") })}</span>
                  </p>
                  {r.descripcion && <p className="text-body line-clamp-2 text-tinta-2">{r.descripcion}</p>}
                </CardHeader>

                <CardContent className="flex flex-1 flex-col gap-4 p-5 pt-0">
                  <ul className="text-label space-y-1.5 text-tinta">
                    <li className="flex items-center gap-2">
                      <Calendar aria-hidden className="size-4 shrink-0 text-tinta-3" />
                      <span className="first-letter:uppercase">{fechaCorta(r.fecha, idioma)}</span>
                      <span className="text-tinta-3" aria-hidden>·</span>
                      <span className="tabular-nums">{r.hora_inicio}–{r.hora_fin}</span>
                    </li>
                    <li className="flex min-w-0 items-center gap-2">
                      {r.modalidad === "virtual" ? (
                        <Video aria-hidden className="size-4 shrink-0 text-tinta-3" />
                      ) : r.modalidad === "hibrida" ? (
                        <MonitorSmartphone aria-hidden className="size-4 shrink-0 text-tinta-3" />
                      ) : (
                        <MapPin aria-hidden className="size-4 shrink-0 text-tinta-3" />
                      )}
                      <span className="shrink-0">{t(`modality.${r.modalidad}` as never)}</span>
                      {r.plataforma && (
                        <>
                          <span className="text-tinta-3" aria-hidden>·</span>
                          <span className="shrink-0">{t(`platforms.${r.plataforma}`)}</span>
                        </>
                      )}
                      {/* Un enlace de llamada no se lee como lugar: para eso está el botón de unirse. */}
                      {r.lugar_o_enlace && !enlaceSeguro(r.lugar_o_enlace) && (
                        <>
                          <span className="text-tinta-3" aria-hidden>·</span>
                          <span className="min-w-0 truncate text-tinta-2" title={r.lugar_o_enlace}>{r.lugar_o_enlace}</span>
                        </>
                      )}
                    </li>
                    {r.repeticion && (
                      <li className="flex items-center gap-2">
                        <Repeat aria-hidden className="size-4 shrink-0 text-tinta-3" />
                        <span>{t(`repeats.${r.repeticion}`)}</span>
                      </li>
                    )}
                  </ul>

                  {r.agenda && (
                    <div className="space-y-1">
                      <p className="text-label flex items-center gap-1.5 font-semibold text-tinta">
                        <ListChecks aria-hidden className="size-4 text-tinta-3" />
                        {t("dialogSchedule.agenda")}
                      </p>
                      <ul className="text-label list-disc space-y-0.5 pl-6 text-tinta-2">
                        {r.agenda.split("\n").filter((l) => l.trim()).slice(0, 4).map((l, i) => (
                          <li key={i} className="line-clamp-1">{l.trim()}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Las caras en vez de un muro de nombres cortados; la lista completa va al lector de pantalla y
                      al pasar el puntero. */}
                  {(r.participantes ?? []).length > 0 && (
                    <div className="flex items-center gap-3" title={(r.participantes ?? []).map((p) => p.nombre).join(", ")}>
                      <div aria-hidden className="flex shrink-0 -space-x-2">
                        {(r.participantes ?? []).slice(0, 5).map((p) => (
                          <AvatarPersona key={p.id} nombre={p.nombre} url={null} tamano="sm" className="ring-2 ring-card" />
                        ))}
                      </div>
                      <p className="text-label min-w-0 text-tinta-2">
                        <span className="font-semibold text-tinta">{t("cards.participantsCount", { n: (r.participantes ?? []).length })}</span>
                        <span className="sr-only">: {(r.participantes ?? []).map((p) => p.nombre).join(", ")}</span>
                        <span className="block truncate">{t("cards.host")}: {r.organizador_nombre}</span>
                      </p>
                    </div>
                  )}

                  {/* Minuta si existe */}
                  {tieneMinuta && (
                    <div className="rounded-control border border-linea bg-muted/40 p-3 space-y-1 text-xs">
                      <div className="flex items-center gap-1 font-semibold text-tinta">
                        <FileText className="size-4 text-marca-600" />
                        <span>{t("minuta.title")}:</span>
                      </div>
                      <p className="text-tinta-2 whitespace-pre-line line-clamp-3">
                        {r.conclusiones_o_minuta}
                      </p>
                    </div>
                  )}

                  {/* Acciones: sin fila vacía cuando no hay ninguna, y al pie aunque la tarjeta vecina sea más alta. */}
                  {hayAcciones && (
                  <div className="mt-auto flex flex-wrap items-center justify-end gap-2 pt-1">
                    {r.modalidad !== "presencial" &&
                      r.estado !== "cancelada" &&
                      r.estado !== "realizada" && (
                        <>
                          {esAnfitrionOAdmin && porHacerse && (
                            <Button
                              type="button"
                              
                              cargando={isPending}
                              onClick={() => {
                                // La ventana se abre dentro del clic (si no, el navegador la bloquea).
                                const enlace = enlaceSeguro(r.lugar_o_enlace);
                                if (enlace && r.plataforma !== "nativa") abrirVentanaLlamada(enlace, r.id);
                                startTransition(async () => {
                                  const res = await cambiarEstadoLlamadaAction(
                                    r.id,
                                    "en_curso",
                                  );
                                  // La sala nativa es una página del portal: se entra a ella al iniciar.
                                  if (res.exito && r.plataforma === "nativa") router.push(`/calendario/reuniones/sala/${r.id}`);
                                  else if (res.exito) router.refresh();
                                  else if (res.error) setMensajeError(t(`feedback.errors.${res.error}`));
                                });
                              }}
                              className="gap-1.5"
                            >
                              <Video className="size-4" />
                              <span>{t("liveRoom.startCall")}</span>
                            </Button>
                          )}

                          {r.plataforma === "nativa" ? (
                            <Button asChild size="sm" variant={r.estado === "en_curso" ? "default" : "outline"}>
                              <Link href={`/calendario/reuniones/sala/${r.id}`}>
                                <Video className="size-4" />
                                {t("liveRoom.enterNative")}
                              </Link>
                            </Button>
                          ) : (
                            <BotonUnirseLlamada
                              enlace={r.lugar_o_enlace}
                              clave={r.id}
                              tamano="sm"
                              variante={r.estado === "en_curso" ? "default" : "outline"}
                            />
                          )}

                          {r.plataforma === "nativa" && <CompartirEnlace reunionId={r.id} titulo={r.titulo} />}

                          {esAnfitrionOAdmin && r.estado === "en_curso" && (
                            <Button
                              type="button"
                              
                              variant="outline"
                              cargando={isPending}
                              onClick={() => {
                                startTransition(async () => {
                                  const res = await cambiarEstadoLlamadaAction(
                                    r.id,
                                    "realizada",
                                  );
                                  if (res.error) setMensajeError(t(`feedback.errors.${res.error}`));
                                  router.refresh();
                                });
                              }}
                              className="gap-1.5"
                            >
                              <CheckCircle2 className="size-4" />
                              <span>{t("liveRoom.endCall")}</span>
                            </Button>
                          )}
                        </>
                      )}

                    {r.estado !== "cancelada" && (r.estado === "realizada" || r.plataforma === "nativa") && (
                      <Button asChild variant="outline">
                        <Link href={`/calendario/reuniones/acta/${r.id}`}>
                          <ClipboardCheck className="size-4" />
                          {t("actions.openActa")}
                        </Link>
                      </Button>
                    )}

                    {esAnfitrionOAdmin && r.estado !== "cancelada" && r.plataforma !== "nativa" && (
                      <Button
                        type="button"
                        
                        variant="outline"
                        onClick={() => {
                          setMensajeError(null);
                          abrirModalMinuta(r);
                        }}
                        className="gap-1.5"
                      >
                        <FileText className="size-4 text-marca-600" />
                        <span>
                          {tieneMinuta ? t("actions.editMinuta") : t("actions.writeMinuta")}
                        </span>
                      </Button>
                    )}

                    {esAnfitrionOAdmin && porHacerse && (
                      <Button
                        type="button"
                        
                        variant="ghost"
                        onClick={() => {
                          setMensajeError(null);
                          setReunionParaCancelar(r);
                        }}
                        className="gap-1.5 text-tinta-2 hover:text-tinta"
                      >
                        <Ban className="size-4" />
                        <span>{t("actions.cancel")}</span>
                      </Button>
                    )}
                  </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
          </Paginado>
        </div>
      )}

      {/* Agendar: formulario de alta en panel lateral (docs/ux-rules.md §6–7). */}
      {puedeAgendar && (
        <FormularioAgendarReunion
          open={dialogoAgendarAbierto}
          onOpenChange={setDialogoAgendarAbierto}
          candidatos={candidatos}
          usuarioActualId={usuarioActualId}
          maximoSala={maximoSala}
          alAgendar={setMensajeExito}
        />
      )}

      {/* Modal: Redactar Minuta y Acuerdos */}
      <Dialog
        open={Boolean(reunionParaMinuta)}
        onOpenChange={(abierto) => !abierto && setReunionParaMinuta(null)}
      >
        <DialogContent className="max-w-xl">
          <form onSubmit={handleGuardarMinuta} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl font-bold text-tinta">
                <FileText className="size-5 text-marca-600" />
                {t("dialogMinuta.title")}
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-3">
              {/* El acta responde a la agenda: los puntos a la vista mientras se escribe. */}
              {reunionParaMinuta?.agenda && (
                <div className="rounded-control border border-linea bg-muted/40 p-3">
                  <p className="text-label mb-1 font-semibold text-tinta">{t("dialogSchedule.agenda")}</p>
                  <ul className="text-label list-disc space-y-0.5 pl-5 text-tinta-2">
                    {reunionParaMinuta.agenda.split("\n").filter((l) => l.trim()).map((l, i) => (
                      <li key={i}>{l.trim()}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="reu-minuta-texto" className="text-xs font-semibold">
                  {t("dialogMinuta.conclusionsAndAgreements")} *
                </Label>
                <Textarea
                  id="reu-minuta-texto"
                  required
                  rows={6}
                  value={textoMinuta}
                  onChange={(e) => setTextoMinuta(e.target.value)}
                  className="border-linea text-xs font-sans"
                />
              </div>

              {/* Registro de Asistencia */}
              {reunionParaMinuta?.participantes &&
                reunionParaMinuta.participantes.length > 0 && (
                  <div className="space-y-2 border-t border-linea pt-2">
                    <Label className="text-xs font-semibold">
                      {t("dialogMinuta.attendanceCheck")}
                    </Label>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {reunionParaMinuta.participantes.map((p) => {
                        const estado = asistencias[p.id] ?? "asistio";
                        return (
                          <div
                            key={p.id}
                            className="flex items-center justify-between p-2 rounded-control bg-muted/40 border border-linea text-xs"
                          >
                            <span className="font-medium text-tinta truncate max-w-[200px]">
                              {p.nombre}
                            </span>
                            <div className="flex items-center gap-1">
                              {(["asistio", "ausente", "justificada"] as const).map(
                                (opcion) => (
                                  <button
                                    key={opcion}
                                    type="button"
                                    onClick={() =>
                                      setAsistencias((prev) => ({
                                        ...prev,
                                        [p.id]: opcion,
                                      }))
                                    }
                                    aria-pressed={estado === opcion}
                                    className={cn(
                                      PILDORA_FILTRO.base,
                                      estado === opcion ? PILDORA_FILTRO.activa : PILDORA_FILTRO.inactiva,
                                    )}
                                  >
                                    {t(`asistencia.${opcion}`)}
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="chk-realizada"
                  checked={marcarRealizada}
                  onChange={(e) => setMarcarRealizada(e.target.checked)}
                  className="rounded border-linea size-4 text-marca-600"
                />
                <Label htmlFor="chk-realizada" className="text-xs font-medium cursor-pointer">
                  {t("dialogMinuta.markCompleted")}
                </Label>
              </div>
            </div>

            {/* El banner de arriba queda tapado por el diálogo: el error se
                repite aquí para que el botón no parezca no hacer nada. */}
            {mensajeError && (
              <p role="alert" className={ALERTA_RIESGO.contenedor}>
                <AlertCircle className={ALERTA_RIESGO.icono} />
                <span className={ALERTA_RIESGO.texto}>{mensajeError}</span>
              </p>
            )}
            <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-linea">
              <Button size="lg"
                type="button"
                variant="outline"
                onClick={() => setReunionParaMinuta(null)}
              >
                {t("actions.cancel")}
              </Button>
              <Button size="lg"
                type="submit"
                cargando={isPending}
              >
                {isPending ? t("actions.saving") : t("actions.saveMinuta")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Cancelar Reunión */}
      <Dialog
        open={Boolean(reunionParaCancelar)}
        onOpenChange={(abierto) => !abierto && setReunionParaCancelar(null)}
      >
        <DialogContent className="max-w-md">
          <form onSubmit={handleCancelarReunion} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg font-bold text-tinta">
                <Ban className="size-5 text-tinta" />
                {t("dialogCancel.title")}
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-1">
              <Label htmlFor="reu-motivo-cancel" className="text-xs font-semibold">
                {t("dialogCancel.reason")} *
              </Label>
              <Textarea
                id="reu-motivo-cancel"
                required
                rows={3}
                value={motivoCancelacion}
                onChange={(e) => setMotivoCancelacion(e.target.value)}
                className="border-linea text-xs"
              />
            </div>
            {reunionParaCancelar?.serie_id && (
              <label className="text-label flex min-h-11 items-center gap-2 text-tinta">
                <input
                  type="checkbox"
                  checked={cancelarSiguientes}
                  onChange={(e) => setCancelarSiguientes(e.target.checked)}
                  className="size-4 accent-marca-600"
                />
                {t("dialogCancel.alsoNext")}
              </label>
            )}

            {/* El banner de arriba queda tapado por el diálogo: el error se
                repite aquí para que el botón no parezca no hacer nada. */}
            {mensajeError && (
              <p role="alert" className={ALERTA_RIESGO.contenedor}>
                <AlertCircle className={ALERTA_RIESGO.icono} />
                <span className={ALERTA_RIESGO.texto}>{mensajeError}</span>
              </p>
            )}
            <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-linea">
              <Button size="lg"
                type="button"
                variant="outline"
                onClick={() => setReunionParaCancelar(null)}
              >
                {t("actions.back")}
              </Button>
              <Button size="lg"
                type="submit"
                cargando={isPending}
              >
                {isPending ? t("actions.cancelling") : t("actions.confirmCancel")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

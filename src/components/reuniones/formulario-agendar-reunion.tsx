"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  GraduationCap,
  Save,
  Search,
  Users,
  X,
} from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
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
import { useRouter } from "@/i18n/navigation";
import { claveDia } from "@/lib/fechas";
import { ALERTA_RIESGO } from "@/lib/paleta";
import {
  PLATAFORMAS_REUNION,
  RECORDATORIOS_REUNION,
  REPETICIONES_REUNION,
  type CandidatoParticipante,
  type ModalidadReunion,
  type PlataformaReunion,
  type RepeticionReunion,
  type TipoReunion,
} from "@/lib/reuniones";
import { cn } from "@/lib/utils";
import { agendarReunionAction } from "@/server/reuniones/acciones";

/**
 * Agendar una reunión en panel lateral (docs/ux-rules.md §6–7). A la vista, lo que la acción
 * rechaza vacío: asunto, fecha y horas. Tipo, modalidad, lugar o enlace, descripción y
 * participantes van en «Más detalles», porque una reunión se agenda de un toque y se completa
 * después; si la modalidad es virtual y falta el enlace, la acción lo dice en el aviso.
 *
 * El estado vive aquí y no en el panel: plegar «Más detalles» no borra lo escrito, y cerrar sin
 * guardar conserva el borrador hasta el siguiente intento (como el diálogo de antes).
 */
export function FormularioAgendarReunion({
  open,
  onOpenChange,
  candidatos,
  usuarioActualId,
  maximoSala,
  alAgendar,
}: {
  open: boolean;
  maximoSala: number;
  onOpenChange: (abierto: boolean) => void;
  candidatos: CandidatoParticipante[];
  usuarioActualId: string;
  alAgendar: (mensaje: string) => void;
}) {
  const t = useTranslations("reuniones");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tipo, setTipo] = useState<TipoReunion>("coordinacion");
  const [modalidad, setModalidad] = useState<ModalidadReunion>("presencial");
  const [lugarOEnlace, setLugarOEnlace] = useState("");
  // La sala del portal primero: no hace falta crear un enlace en otra plataforma (0212).
  const [plataforma, setPlataforma] = useState<PlataformaReunion>("nativa");
  const [recordatorio, setRecordatorio] = useState("15");
  const [repeticion, setRepeticion] = useState<RepeticionReunion | "no">("no");
  const [repetirHasta, setRepetirHasta] = useState("");
  const [agenda, setAgenda] = useState("");
  const virtualNativa = modalidad === "virtual" && plataforma === "nativa";
  // «Hoy» en RD, no en UTC: de noche el servidor ya va por mañana (CLAUDE.md regla 12).
  const [fecha, setFecha] = useState(() => claveDia());
  const [horaInicio, setHoraInicio] = useState("10:00");
  const [horaFin, setHoraFin] = useState("11:00");
  const [participantesSeleccionados, setParticipantesSeleccionados] = useState<
    CandidatoParticipante[]
  >([]);
  const [busquedaCandidato, setBusquedaCandidato] = useState("");

  function toggleParticipante(candidato: CandidatoParticipante) {
    if (participantesSeleccionados.some((p) => p.id === candidato.id)) {
      setParticipantesSeleccionados((prev) => prev.filter((p) => p.id !== candidato.id));
    } else {
      setParticipantesSeleccionados((prev) => [...prev, candidato]);
    }
  }

  const candidatosFiltrados = candidatos
    .filter(
      (c) =>
        c.id !== usuarioActualId &&
        (c.nombre.toLowerCase().includes(busquedaCandidato.toLowerCase()) ||
          c.email.toLowerCase().includes(busquedaCandidato.toLowerCase())),
    )
    .slice(0, 8);

  function cambiarApertura(abierto: boolean) {
    // Un error del intento anterior no debe recibir a quien vuelve a abrir el panel.
    if (!abierto) setMensajeError(null);
    onOpenChange(abierto);
  }

  function handleAgendar(e: React.FormEvent) {
    e.preventDefault();
    setMensajeError(null);

    const formData = new FormData();
    formData.set("titulo", titulo);
    formData.set("descripcion", descripcion);
    formData.set("tipo", tipo);
    formData.set("modalidad", modalidad);
    formData.set("lugar_o_enlace", virtualNativa ? "" : lugarOEnlace);
    if (modalidad !== "presencial") formData.set("plataforma", plataforma);
    formData.set("recordatorio_min", recordatorio);
    formData.set("agenda", agenda);
    if (repeticion !== "no") {
      formData.set("repeticion", repeticion);
      formData.set("repetir_hasta", repetirHasta);
    }
    formData.set("fecha", fecha);
    formData.set("hora_inicio", horaInicio);
    formData.set("hora_fin", horaFin);

    // La reunión se ata al primer estudiante convocado (seguimiento, tutoría).
    const primerEstudiante = participantesSeleccionados.find((p) => p.tipo === "estudiante");
    if (primerEstudiante) {
      formData.set("estudiante_id", primerEstudiante.id);
    }

    formData.set(
      "participantes",
      JSON.stringify(participantesSeleccionados.map((p) => ({ id: p.id, tipo: p.tipo }))),
    );

    startTransition(async () => {
      const res = await agendarReunionAction({}, formData);
      if (res.error) {
        setMensajeError(t(`feedback.errors.${res.error}`));
      } else {
        alAgendar(
          res.folio
            ? t("feedback.scheduledWithFolio", { folio: res.folio })
            : t("feedback.scheduled"),
        );
        onOpenChange(false);
        setTitulo("");
        setDescripcion("");
        setLugarOEnlace("");
        setAgenda("");
        setRepeticion("no");
        setRepetirHasta("");
        setParticipantesSeleccionados([]);
        router.refresh();
      }
    });
  }

  return (
    <SidePanelForm
      open={open}
      onOpenChange={cambiarApertura}
      title={t("dialogSchedule.title")}
      icon={CalendarPlus}
      submitLabel={t("actions.confirmSchedule")}
      submitIcon={<Save className="size-4" />}
      pending={isPending}
      onSubmit={handleAgendar}
      moreDetails={
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("dialogSchedule.type")}</Label>
              <Select value={tipo} onValueChange={(v) => setTipo(v as TipoReunion)}>
                <SelectTrigger aria-label={t("dialogSchedule.type")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="coordinacion">{t("types.coordinacion")}</SelectItem>
                  <SelectItem value="tutoria">{t("types.tutoria")}</SelectItem>
                  <SelectItem value="seguimiento_estudiante">{t("types.seguimiento_estudiante")}</SelectItem>
                  <SelectItem value="departamental">{t("types.departamental")}</SelectItem>
                  <SelectItem value="direccion">{t("types.direccion")}</SelectItem>
                  <SelectItem value="general">{t("types.general")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t("dialogSchedule.modality")}</Label>
              <Select value={modalidad} onValueChange={(v) => setModalidad(v as ModalidadReunion)}>
                <SelectTrigger aria-label={t("dialogSchedule.modality")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="presencial">{t("modality.presencial")}</SelectItem>
                  <SelectItem value="virtual">{t("modality.virtual")}</SelectItem>
                  <SelectItem value="hibrida">{t("modality.hibrida")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {modalidad !== "presencial" && (
            <div className="space-y-1.5">
              <Label>{t("dialogSchedule.platform")}</Label>
              <Select value={plataforma} onValueChange={(v) => setPlataforma(v as PlataformaReunion)}>
                <SelectTrigger aria-label={t("dialogSchedule.platform")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLATAFORMAS_REUNION.map((p) => (
                    <SelectItem key={p} value={p}>
                      {t(`platforms.${p}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {plataforma === "nativa" && (
                <p className="text-meta text-tinta-2">{t("dialogSchedule.nativeHint", { n: maximoSala })}</p>
              )}
            </div>
          )}

          {!virtualNativa && (
            <div className="space-y-1.5">
              <Label htmlFor="reu-lugar">
                {modalidad === "virtual" ? t("dialogSchedule.linkVirtual") : t("dialogSchedule.roomOrLink")}
              </Label>
              <Input
                id="reu-lugar"
                placeholder={
                  modalidad === "virtual"
                    ? "https://meet.google.com/… · https://zoom.us/j/…"
                    : t("dialogSchedule.roomPlaceholder")
                }
                value={lugarOEnlace}
                onChange={(e) => setLugarOEnlace(e.target.value)}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("dialogSchedule.reminder")}</Label>
              <Select value={recordatorio} onValueChange={setRecordatorio}>
                <SelectTrigger aria-label={t("dialogSchedule.reminder")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">{t("reminders.none")}</SelectItem>
                  {RECORDATORIOS_REUNION.map((m) => (
                    <SelectItem key={m} value={String(m)}>
                      {t(`reminders.m${m}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("dialogSchedule.repeat")}</Label>
              <Select value={repeticion} onValueChange={(v) => setRepeticion(v as RepeticionReunion | "no")}>
                <SelectTrigger aria-label={t("dialogSchedule.repeat")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="no">{t("repeats.no")}</SelectItem>
                  {REPETICIONES_REUNION.map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(`repeats.${r}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {repeticion !== "no" && (
            <div className="space-y-1.5">
              <Label htmlFor="reu-hasta">{t("dialogSchedule.repeatUntil")}</Label>
              <Input id="reu-hasta" type="date" min={fecha} value={repetirHasta} onChange={(e) => setRepetirHasta(e.target.value)} required />
              <p className="text-meta text-tinta-2">{t("dialogSchedule.repeatHint")}</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="reu-agenda">{t("dialogSchedule.agenda")}</Label>
            <Textarea
              id="reu-agenda"
              rows={3}
              maxLength={4000}
              placeholder={t("dialogSchedule.agendaPlaceholder")}
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reu-desc">{t("dialogSchedule.descriptionLabel")}</Label>
            <Textarea
              id="reu-desc"
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              className="resize-none"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="reu-buscar-participante">{t("dialogSchedule.inviteParticipants")}</Label>

            {participantesSeleccionados.length > 0 && (
              <div className="flex flex-wrap gap-1.5 rounded-control border border-linea bg-muted/40 p-2">
                {participantesSeleccionados.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1 rounded-full border border-marca-600/30 bg-marca-50 px-2 py-0.5 text-xs font-medium text-marca-800"
                  >
                    {p.tipo === "estudiante" && <GraduationCap className="size-4 text-marca-600" />}
                    <span>{p.nombre}</span>
                    <button type="button" onClick={() => toggleParticipante(p)} className="hover:text-marca-900">
                      <X className="size-4" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="relative">
              <Search className="absolute top-3 left-3 size-4 text-tinta-2" />
              <Input
                id="reu-buscar-participante"
                type="text"
                placeholder={t("dialogSchedule.searchAttendeesPlaceholder")}
                value={busquedaCandidato}
                onChange={(e) => setBusquedaCandidato(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="max-h-48 divide-y divide-linea overflow-y-auto rounded-control border border-linea">
              {candidatosFiltrados.map((c) => {
                const seleccionado = participantesSeleccionados.some((p) => p.id === c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={seleccionado}
                    onClick={() => toggleParticipante(c)}
                    className={cn(
                      "flex w-full items-center justify-between p-2 text-left text-xs transition-colors hover:bg-muted/60",
                      seleccionado && "bg-marca-50/70 font-medium text-marca-900",
                    )}
                  >
                    <div className="flex items-center gap-2 truncate">
                      {c.tipo === "estudiante" ? (
                        <GraduationCap className="size-4 shrink-0 text-marca-600" />
                      ) : (
                        <Users className="size-4 shrink-0 text-tinta-2" />
                      )}
                      <span className="truncate">{c.nombre}</span>
                      <span className="text-xs text-tinta-2">({c.detalle_rol})</span>
                    </div>
                    {seleccionado && <CheckCircle2 className="size-4 shrink-0 text-marca-600" />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      }
    >
      <div className="space-y-1.5">
        <Label htmlFor="reu-titulo">{t("dialogSchedule.subject")} *</Label>
        <Input
          id="reu-titulo"
          required
          placeholder={t("dialogSchedule.subjectPlaceholder")}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="reu-fecha">{t("dialogSchedule.date")} *</Label>
          <Input id="reu-fecha" type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reu-hora-inicio">{t("dialogSchedule.startTime")} *</Label>
          <Input
            id="reu-hora-inicio"
            type="time"
            required
            value={horaInicio}
            onChange={(e) => setHoraInicio(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reu-hora-fin">{t("dialogSchedule.endTime")} *</Label>
          <Input id="reu-hora-fin" type="time" required value={horaFin} onChange={(e) => setHoraFin(e.target.value)} />
        </div>
      </div>

      {/* El aviso queda en el cuerpo del panel: el banner de la página queda tapado mientras está abierto. */}
      {mensajeError && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>{mensajeError}</span>
        </p>
      )}
    </SidePanelForm>
  );
}

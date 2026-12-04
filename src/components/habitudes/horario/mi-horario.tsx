"use client";

import { useActionState, useState, useTransition } from "react";
import { CalendarPlus, MapPin, Pencil, Save, School, Trash2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { DIAS_SEMANA, type BloqueHorario } from "@/lib/habitudes-horario";
import {
  guardarBloqueHorarioAction,
  quitarBloqueHorarioAction,
  type EstadoHorario,
} from "@/server/habitudes/horario-acciones";

/** Clase del `<select>` nativo: 44 px de alto para el dedo y 16 px en móvil para que iOS no haga zoom. */
export const CLASE_SELECT =
  "h-11 w-full rounded-control border border-linea-fuerte bg-card px-3 text-base text-tinta outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";

/**
 * Horario semanal de un profesor, agrupado por día. Lo usa el profesor para el suyo y la
 * dirección para el de cualquiera (`profesorId`); el servidor comprueba quién puede qué.
 */
export function MiHorario({
  bloques,
  liceos,
  profesorId,
  compacto = false,
}: {
  bloques: BloqueHorario[];
  /** Liceos asignados al profesor: solo en esos puede poner clases. */
  liceos: { id: string; nombre: string }[];
  profesorId?: string;
  /** Dentro de la tarjeta de un profesor en «Hoy»: sin el estado vacío grande. */
  compacto?: boolean;
}) {
  const t = useTranslations("habitudes.horario");
  const router = useRouter();
  const [editando, setEditando] = useState<BloqueHorario | "nuevo" | null>(null);
  const [quitando, setQuitando] = useState<BloqueHorario | null>(null);
  const [pendiente, iniciar] = useTransition();

  if (liceos.length === 0 && bloques.length === 0) {
    return compacto ? (
      <p className="text-meta">{t("sinLiceoCorto")}</p>
    ) : (
      <EmptyState icon={School} title={t("sinLiceo")} description={t("sinLiceoDesc")} readOnly />
    );
  }

  const dias = DIAS_SEMANA.filter((d) => bloques.some((b) => b.dia_semana === d));

  return (
    <div className="space-y-3">
      {dias.length === 0 ? (
        <p className="text-meta">{t("horarioVacio")}</p>
      ) : (
        <ul className="divide-y divide-linea rounded-card border border-linea bg-card">
          {dias.map((d) => (
            <li key={d} className="space-y-2 p-4">
              <p className="text-label">{t(`dias.${d}`)}</p>
              <ul className="space-y-1">
                {bloques
                  .filter((b) => b.dia_semana === d)
                  .map((b) => (
                    <li key={b.id} className="flex items-center gap-2">
                      <span className="text-body w-24 shrink-0 tabular-nums">
                        {b.hora_inicio}–{b.hora_fin}
                      </span>
                      <span className="text-meta flex min-w-0 flex-1 items-center gap-1">
                        <MapPin aria-hidden className="size-4 shrink-0" />
                        <span className="truncate">{b.liceo_nombre}</span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("editarBloque")}
                        title={t("editarBloque")}
                        onClick={() => setEditando(b)}
                      >
                        <Pencil aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("quitarBloque")}
                        title={t("quitarBloque")}
                        onClick={() => setQuitando(b)}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </li>
                  ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {liceos.length > 0 && (
        <Button type="button" variant="secondary" onClick={() => setEditando("nuevo")}>
          <CalendarPlus aria-hidden />
          {t("agregarBloque")}
        </Button>
      )}

      {editando && (
        <PanelBloque
          key={editando === "nuevo" ? "nuevo" : editando.id}
          bloque={editando === "nuevo" ? null : editando}
          liceos={liceos}
          profesorId={profesorId}
          alCerrar={() => setEditando(null)}
        />
      )}

      <DialogoConfirmacion
        abierto={quitando !== null}
        alCambiar={(abierto) => !abierto && setQuitando(null)}
        titulo={t("quitarBloqueTitulo")}
        mensaje={quitando ? `${t(`dias.${quitando.dia_semana}`)} ${quitando.hora_inicio}–${quitando.hora_fin} · ${quitando.liceo_nombre}` : undefined}
        etiquetaConfirmar={t("quitarBloque")}
        destructivo
        cargando={pendiente}
        alConfirmar={() =>
          iniciar(async () => {
            if (quitando) await quitarBloqueHorarioAction(quitando.id);
            setQuitando(null);
            router.refresh();
          })
        }
      />
    </div>
  );
}

function PanelBloque({
  bloque,
  liceos,
  profesorId,
  alCerrar,
}: {
  bloque: BloqueHorario | null;
  liceos: { id: string; nombre: string }[];
  profesorId?: string;
  alCerrar: () => void;
}) {
  const t = useTranslations("habitudes.horario");
  const router = useRouter();
  const [estado, enviar, enviando] = useActionState<EstadoHorario, FormData>(async (previo, datos) => {
    const res = await guardarBloqueHorarioAction(previo, datos);

    if (res.estado === "ok") {
      alCerrar();
      router.refresh();
    }

    return res;
  }, { estado: "inicial" });

  return (
    <SidePanelForm
      open
      onOpenChange={(abierto) => !abierto && alCerrar()}
      title={bloque ? t("editarBloque") : t("agregarBloque")}
      submitLabel={t("guardar")}
      submitIcon={<Save />}
      pending={enviando}
      action={enviar}
    >
      {bloque && <input type="hidden" name="id" value={bloque.id} />}
      {profesorId && <input type="hidden" name="profesor_id" value={profesorId} />}
      <div className="space-y-1.5">
        <Label htmlFor="bloque-liceo">{t("liceo")}</Label>
        <select id="bloque-liceo" name="liceo_id" required defaultValue={bloque?.liceo_id ?? liceos[0]?.id} className={CLASE_SELECT}>
          {liceos.map((l) => (
            <option key={l.id} value={l.id}>
              {l.nombre}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="bloque-dia">{t("dia")}</Label>
        <select id="bloque-dia" name="dia_semana" required defaultValue={bloque?.dia_semana ?? 1} className={CLASE_SELECT}>
          {DIAS_SEMANA.map((d) => (
            <option key={d} value={d}>
              {t(`dias.${d}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="bloque-inicio">{t("desdeHora")}</Label>
          <Input id="bloque-inicio" name="hora_inicio" type="time" required defaultValue={bloque?.hora_inicio ?? "08:00"} className="h-11 text-base sm:text-sm" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bloque-fin">{t("hastaHora")}</Label>
          <Input id="bloque-fin" name="hora_fin" type="time" required defaultValue={bloque?.hora_fin ?? "10:00"} className="h-11 text-base sm:text-sm" />
        </div>
      </div>
      {estado.estado === "error" && (
        <p role="alert" className="text-label text-status-danger-fg">
          {t(`errores.${estado.codigo}`)}
        </p>
      )}
    </SidePanelForm>
  );
}

"use client";

import { useActionState, useState, useTransition } from "react";
import { CalendarOff, Save, Trash2, Users } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { CLASE_SELECT } from "@/components/habitudes/horario/mi-horario";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import type { PeriodoSinClases } from "@/lib/habitudes-horario";
import {
  guardarPeriodoSinClasesAction,
  quitarPeriodoSinClasesAction,
  type EstadoHorario,
} from "@/server/habitudes/horario-acciones";

import { Paginado } from "@/components/app/paginado";
type Periodo = PeriodoSinClases & { profesor_nombre: string | null };

/**
 * Períodos sin clases (entre cuatrimestres, feriados). El profesor agrega los suyos; la
 * dirección (`profesores`) además elige para quién, o «Todos». Los de todos solo los quita la
 * dirección; el servidor lo vuelve a comprobar.
 */
export function PeriodosSinClases({
  periodos,
  usuarioId,
  hoy,
  profesores,
  soloLectura = false,
}: {
  periodos: Periodo[];
  usuarioId: string;
  hoy: string;
  /** Solo para la dirección: a quién puede aplicar el período. */
  profesores?: { id: string; nombre: string }[];
  soloLectura?: boolean;
}) {
  const t = useTranslations("habitudes.horario");
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [quitando, setQuitando] = useState<Periodo | null>(null);
  const [pendiente, iniciar] = useTransition();
  const esDirector = Boolean(profesores);

  return (
    <div className="space-y-3">
      {periodos.length === 0 ? (
        <p className="text-meta">{t("periodosVacio")}</p>
      ) : (
        <ul className="divide-y divide-linea rounded-card border border-linea bg-card">
          <Paginado como="item">{periodos.map((p) => {
            const puedeQuitar = !soloLectura && (esDirector || p.profesor_id === usuarioId);

            return (
              <li key={p.id} className="flex items-center gap-3 p-4">
                <CalendarOff aria-hidden className="size-5 shrink-0 text-tinta-2" />
                <div className="min-w-0 flex-1">
                  <p className="text-body tabular-nums">{p.desde === p.hasta ? p.desde : `${p.desde} → ${p.hasta}`}</p>
                  <p className="text-meta flex flex-wrap items-center gap-x-2">
                    {p.motivo && <span>{p.motivo}</span>}
                    <span className="flex items-center gap-1">
                      {p.profesor_id === null && <Users aria-hidden className="size-4" />}
                      {p.profesor_id === null ? t("paraTodos") : p.profesor_nombre}
                    </span>
                  </p>
                </div>
                {puedeQuitar && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("quitarPeriodo")}
                    title={t("quitarPeriodo")}
                    onClick={() => setQuitando(p)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </li>
            );
          })}</Paginado>
        </ul>
      )}

      {!soloLectura && (
        <Button type="button" variant="secondary" onClick={() => setAbierto(true)}>
          <CalendarOff aria-hidden />
          {t("agregarPeriodo")}
        </Button>
      )}

      {abierto && <PanelPeriodo hoy={hoy} profesores={profesores} alCerrar={() => setAbierto(false)} />}

      <DialogoConfirmacion
        abierto={quitando !== null}
        alCambiar={(v) => !v && setQuitando(null)}
        titulo={t("quitarPeriodoTitulo")}
        mensaje={quitando ? `${quitando.desde} → ${quitando.hasta}` : undefined}
        etiquetaConfirmar={t("quitarPeriodo")}
        destructivo
        cargando={pendiente}
        alConfirmar={() =>
          iniciar(async () => {
            if (quitando) await quitarPeriodoSinClasesAction(quitando.id);
            setQuitando(null);
            router.refresh();
          })
        }
      />
    </div>
  );
}

function PanelPeriodo({
  hoy,
  profesores,
  alCerrar,
}: {
  hoy: string;
  profesores?: { id: string; nombre: string }[];
  alCerrar: () => void;
}) {
  const t = useTranslations("habitudes.horario");
  const router = useRouter();
  const [estado, enviar, enviando] = useActionState<EstadoHorario, FormData>(async (previo, datos) => {
    const res = await guardarPeriodoSinClasesAction(previo, datos);

    if (res.estado === "ok") {
      alCerrar();
      router.refresh();
    }

    return res;
  }, { estado: "inicial" });

  return (
    <SidePanelForm
      open
      onOpenChange={(v) => !v && alCerrar()}
      title={t("agregarPeriodo")}
      submitLabel={t("guardar")}
      submitIcon={<Save />}
      pending={enviando}
      action={enviar}
      moreDetails={
        <div className="space-y-1.5">
          <Label htmlFor="periodo-motivo">{t("motivo")}</Label>
          <Input id="periodo-motivo" name="motivo" maxLength={160} className="text-base sm:text-sm" />
        </div>
      }
    >
      {profesores && (
        <div className="space-y-1.5">
          <Label htmlFor="periodo-profesor">{t("paraQuien")}</Label>
          <select id="periodo-profesor" name="profesor_id" defaultValue="todos" className={CLASE_SELECT}>
            <option value="todos">{t("paraTodos")}</option>
            {profesores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="periodo-desde">{t("desde")}</Label>
          <Input id="periodo-desde" name="desde" type="date" required min={hoy} defaultValue={hoy} className="text-base sm:text-sm" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="periodo-hasta">{t("hasta")}</Label>
          <Input id="periodo-hasta" name="hasta" type="date" required min={hoy} defaultValue={hoy} className="text-base sm:text-sm" />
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

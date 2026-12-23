"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";

import { EntityLink } from "@/components/acciones/entity-link";
import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { Paginado } from "@/components/app/paginado";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { BookOpen, CircleCheck, FileText, HeartHandshake, Undo2 } from "@/components/ui/icon";
import { fechaCorta } from "@/lib/fechas";
import { clasesDeClave } from "@/lib/paleta-ampliada";
import { estadoSancion, type MotivoSancion, type Sancion } from "@/lib/sanciones";
import { cn } from "@/lib/utils";
import { anularSancion, marcarSancionLeida } from "@/server/sanciones/acciones";

const ICONO: Record<MotivoSancion, typeof BookOpen> = { calificaciones: BookOpen, servicio: HeartHandshake, contrato: FileText };
/** `StatusBadge` ya sabe pintar estos: leída = cumplió, sin leer = pendiente. */
const ESTADO = { anulada: "anulada", enterado: "cumplio", sin_leer: "pendiente", sin_cuenta: "sin_asignar" } as const;

/**
 * Las sanciones, iguales en los tres sitios donde se ven. `modo` decide qué se puede hacer: administración anula (con
 * motivo) y el estudiante confirma que la leyó.
 */
export function ListaSanciones({ sanciones, modo, conNombre = false }: { sanciones: readonly Sancion[]; modo: "lectura" | "administrar" | "estudiante"; conNombre?: boolean }) {
  const t = useTranslations("sanciones");
  const idioma = useLocale() === "en" ? "en" : "es";
  const avisar = useToast();
  const [anulando, setAnulando] = useState<Sancion | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, empezar] = useTransition();

  const leer = (id: string) =>
    empezar(async () => {
      const r = await marcarSancionLeida(id);

      if (r.estado !== "ok") avisar({ titulo: t("error.error") });
    });

  const confirmarAnulacion = () =>
    empezar(async () => {
      if (!anulando) return;
      const r = await anularSancion(anulando.id, motivo);

      setAnulando(null);
      setMotivo("");
      avisar({ titulo: r.estado === "ok" ? t("anulada") : t(`error.${r.estado === "inicial" ? "error" : r.estado}`) });
    });

  return (
    <>
      <ul className="space-y-3">
        <Paginado como="item">
          {sanciones.map((s) => {
            const Icono = ICONO[s.motivo];
            const color = clasesDeClave(s.motivo);
            const estado = estadoSancion(s);

            return (
              <li key={s.id} className="flex gap-3 rounded-card border border-linea bg-card p-4">
                <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-control", color.suave, color.texto)}>
                  <Icono className="size-5" />
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      {conNombre && (
                        <EntityLink tipo="estudiante" id={s.estudiante_id} className="font-semibold">
                          {s.estudiante}
                        </EntityLink>
                      )}
                      <p className={conNombre ? "text-meta" : "font-semibold text-tinta"}>{t(`motivo.${s.motivo}`)}</p>
                    </div>
                    <StatusBadge status={ESTADO[estado]} label={t(`estado.${estado}`)} />
                  </div>
                  <p className={cn("text-sm whitespace-pre-line text-tinta", s.anulada_en && "text-tinta-3 line-through")}>{s.nota}</p>
                  <p className="text-meta">
                    {fechaCorta(s.creada_en, idioma)}
                    {modo !== "estudiante" && s.creada_por ? ` · ${t("por", { nombre: s.creada_por })}` : ""}
                    {s.enterado_en ? ` · ${t("leidaEl", { fecha: fechaCorta(s.enterado_en, idioma) })}` : ""}
                  </p>
                  {s.anulada_motivo && <p className="text-meta">{t("anuladaPor", { motivo: s.anulada_motivo })}</p>}
                  {modo === "estudiante" && estado === "sin_leer" && (
                    <Button type="button" size="sm" disabled={ocupado} onClick={() => leer(s.id)}>
                      <CircleCheck aria-hidden />
                      {t("enterado")}
                    </Button>
                  )}
                  {modo === "administrar" && !s.anulada_en && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setAnulando(s)}>
                      <Undo2 aria-hidden />
                      {t("anular")}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </Paginado>
      </ul>
      <DialogoConfirmacion
        abierto={anulando !== null}
        alCambiar={(v) => !v && setAnulando(null)}
        titulo={t("anularTitulo")}
        mensaje={t("anularMensaje")}
        etiquetaConfirmar={t("anular")}
        conMotivo
        etiquetaMotivo={t("anularMotivo")}
        valorMotivo={motivo}
        alCambiarMotivo={setMotivo}
        cargando={ocupado}
        alConfirmar={confirmarAnulacion}
      />
    </>
  );
}

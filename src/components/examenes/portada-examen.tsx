"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CalendarClock, Eye, EyeOff, Layers, ListChecks, Lock, Play, RotateCcw, Timer, Trophy, Undo2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Dato } from "@/components/ui/dato";
import { TextoConFormato } from "@/components/ui/texto-con-formato";
import { Link, useRouter } from "@/i18n/navigation";
import { iniciarIntentoExamen, type ErrorExamen } from "@/server/examenes/acciones";
import type { ExamenEstudiante } from "@/server/examenes/consultas";

const fechaRD = (iso: string, idioma: string) =>
  new Intl.DateTimeFormat(idioma, { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santo_Domingo" }).format(new Date(iso));

/**
 * Antes de empezar: qué es, cuánto dura, cuántos intentos quedan, las reglas que puso el docente (volver atrás,
 * preguntas por pantalla, qué intento cuenta, cuándo se revisa) y las notas de los anteriores. Empezar
 * pide confirmación cuando hay tiempo, porque el reloj corre en el servidor desde ese clic.
 */
export function PortadaExamen({ examen, idioma }: { examen: ExamenEstudiante; idioma: string }) {
  const t = useTranslations("examenes.take");
  const te = useTranslations("examenes.errors");
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<ErrorExamen | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const quedan = examen.intentosMax - examen.intentos.length;

  function empezar() {
    setError(null);
    iniciar(async () => {
      const r = await iniciarIntentoExamen(examen.id);
      if (r.ok && r.id) router.push(`/portal/estudiante/examenes/intento/${r.id}`);
      else if (!r.ok) setError(r.error);
    });
  }

  return (
    <div className="max-w-2xl space-y-6">
      {examen.descripcion && <TextoConFormato texto={examen.descripcion} />}

      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <Dato icono={ListChecks}>{t("questions", { n: examen.totalPreguntas })}</Dato>
        <Dato icono={Timer}>{examen.duracionMin ? t("minutes", { n: examen.duracionMin }) : t("noLimit")}</Dato>
        <Dato icono={RotateCcw}>{t("attemptsLeft", { n: Math.max(0, quedan), total: examen.intentosMax })}</Dato>
        {examen.cierraEn && <Dato icono={CalendarClock}>{t("closesAt", { fecha: fechaRD(examen.cierraEn, idioma) })}</Dato>}
        {examen.intentosMax > 1 && <Dato icono={Trophy}>{t(`counts.${examen.cuentaIntento}`)}</Dato>}
        <Dato icono={Layers}>{t(`layout.${examen.presentacion}`, { n: examen.porPagina ?? 1 })}</Dato>
        {examen.navegacion === "secuencial" ? <Dato icono={Lock}>{t("forwardOnly")}</Dato> : <Dato icono={Undo2}>{t("canGoBack")}</Dato>}
        <Dato icono={examen.revision === "nunca" ? EyeOff : Eye}>{t(`reviewWhen.${examen.revision}`)}</Dato>
      </div>

      {examen.acceso === "no_listo" && <StatusBadge status="borrador" label={t("notReady")} />}
      {examen.acceso === "no_abierto" && examen.abreEn && <StatusBadge status="programado" label={t("opensAt", { fecha: fechaRD(examen.abreEn, idioma) })} />}
      {examen.acceso === "cerrado" && <StatusBadge status="cancelado" label={t("closed")} />}

      {examen.enCurso ? (
        <Button asChild size="lg">
          <Link href={`/portal/estudiante/examenes/intento/${examen.enCurso}`}>
            <Play aria-hidden />
            {t("continue")}
          </Link>
        </Button>
      ) : examen.puedeEmpezar ? (
        confirmando ? (
          <div className="space-y-3 rounded-card border border-linea p-4">
            <p className="text-body">{t("confirmTimed", { n: examen.duracionMin ?? 0 })}</p>
            <div className="flex gap-2">
              <Button size="lg" onClick={empezar} cargando={pendiente}>
                <Play aria-hidden />
                {t("startNow")}
              </Button>
              <Button size="lg" variant="outline" onClick={() => setConfirmando(false)}>
                {t("notYet")}
              </Button>
            </div>
          </div>
        ) : (
          <Button size="lg" onClick={() => (examen.duracionMin ? setConfirmando(true) : empezar())} cargando={pendiente}>
            <Play aria-hidden />
            {examen.intentos.length > 0 ? t("startAgain") : t("start")}
          </Button>
        )
      ) : null}

      {error && (
        <p role="alert" className="text-label flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
          <AlertCircle aria-hidden className="size-4 shrink-0" />
          {te(error)}
        </p>
      )}

      {examen.intentos.some((i) => i.estado !== "en_curso") && (
        <section className="space-y-2">
          <h2 className="text-section">{t("yourAttempts")}</h2>
          <ul className="divide-y divide-linea overflow-hidden rounded-card border border-linea bg-card">
            {examen.intentos
              .filter((i) => i.estado !== "en_curso")
              .map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="text-body flex-1 font-medium">{t("attemptN", { n: i.numero })}</span>
                  {i.pendientes > 0 ? (
                    <StatusBadge status="en_revision" label={t("partial")} />
                  ) : i.nota !== null ? (
                    <span className="text-body font-semibold tabular-nums">{t("score", { n: i.nota, max: examen.puntajeMaximo })}</span>
                  ) : (
                    <StatusBadge status="entregado" label={t("submitted")} />
                  )}
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/portal/estudiante/examenes/intento/${i.id}`}>{i.verRevision ? t("seeReview") : t("seeResult")}</Link>
                  </Button>
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}

"use client";

import { Hourglass, Info, Lightbulb, MessageSquare, RotateCcw } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { EstadoRespuesta, RespuestaVista } from "@/components/examenes/respuesta-vista";
import { Button } from "@/components/ui/button";
import { TextoConFormato } from "@/components/ui/texto-con-formato";
import { Link } from "@/i18n/navigation";
import type { RevisionEstudiante } from "@/server/examenes/consultas";

/**
 * Lo que el estudiante ve al entregar: la nota (si el docente la deja ver) y, si la revisión está abierta,
 * pregunta por pregunta. La clave y la explicación llegan solo si el docente activó «mostrar respuestas».
 */
export function RevisionEstudianteVista({ revision, puedeOtro }: { revision: RevisionEstudiante; /** Le quedan intentos y el examen sigue abierto. */ puedeOtro: boolean }) {
  const t = useTranslations("examenes");

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section className="space-y-2 rounded-card border border-linea bg-card p-6 text-center shadow-card">
        {revision.pendientes > 0 ? (
          <>
            <Hourglass aria-hidden className="mx-auto size-6 text-tinta-2" />
            <p className="text-section">{t("revision.partialTitle")}</p>
            <p className="text-label text-tinta-2">{t("revision.partialNote", { n: revision.pendientes })}</p>
          </>
        ) : revision.nota !== null ? (
          <>
            <p className="text-meta">{t("revision.yourScore")}</p>
            <p className="text-kpi tabular-nums">{t("take.score", { n: revision.nota, max: revision.puntajeMaximo })}</p>
          </>
        ) : (
          <p className="text-section">{t("revision.submitted")}</p>
        )}
        {puedeOtro && (
          <Button asChild variant="outline">
            <Link href={`/portal/estudiante/examenes/${revision.asignacionId}`}>
              <RotateCcw aria-hidden />
              {t("take.startAgain")}
            </Link>
          </Button>
        )}
      </section>

      {revision.preguntas === null ? (
        <p className="text-label flex items-start gap-2 rounded-card bg-marca-50 px-4 py-3 text-marca-700">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t("revision.notYet")}
        </p>
      ) : (
        <ol className="space-y-3">
          {revision.preguntas.map((p, i) => (
            <li key={p.id} className="space-y-3 rounded-card border border-linea bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-label font-semibold tabular-nums">{i + 1}.</span>
                <span className="ml-auto flex items-center gap-2">
                  {p.resultado.puntos !== null && (
                    <span className="text-label tabular-nums">{t("results.score", { n: p.resultado.puntos, max: p.puntos })}</span>
                  )}
                  <EstadoRespuesta estado={p.resultado.estado} />
                </span>
              </div>
              <TextoConFormato texto={p.enunciado} />
              <RespuestaVista tipo={p.tipo} datos={p.datos} respuesta={p.resultado.respuesta} archivo={{ nombre: p.resultado.archivoNombre }} clave={p.clave} />
              {p.explicacion && (
                <p className="text-label flex items-start gap-2 text-tinta-2">
                  <Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {p.explicacion}
                </p>
              )}
              {p.resultado.comentario && (
                <p className="text-label flex items-start gap-2 text-tinta-2">
                  <MessageSquare aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {p.resultado.comentario}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Save } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { EstadoRespuesta, ICONO_TIPO, RespuestaVista } from "@/components/examenes/respuesta-vista";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TextoConFormato } from "@/components/ui/texto-con-formato";
import { useRouter } from "@/i18n/navigation";
import { esManual, estadoDeRespuesta } from "@/lib/examenes";
import { calificarRespuestaExamen, type ErrorExamen } from "@/server/examenes/acciones";
import type { IntentoParaDocente } from "@/server/examenes/consultas";

type PreguntaDelIntento = IntentoParaDocente["preguntas"][number];

/** Nota y comentario de una pregunta. Va abierto en las que esperan al docente y plegado en las demás. */
function NotaAMano({ intentoId, p }: { intentoId: string; p: PreguntaDelIntento }) {
  const t = useTranslations("examenes");
  const router = useRouter();
  const avisar = useToast();
  const [pendiente, iniciar] = useTransition();
  const [abierto, setAbierto] = useState(p.resultado.puntos === null);
  const [puntos, setPuntos] = useState(p.resultado.puntos === null ? "" : String(p.resultado.puntos));
  const [comentario, setComentario] = useState(p.resultado.comentario ?? "");
  const [error, setError] = useState<ErrorExamen | null>(null);

  if (!abierto) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setAbierto(true)}>
        {t("review.adjust")}
      </Button>
    );
  }

  return (
    <form
      className="space-y-2 border-t border-linea pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        iniciar(async () => {
          const r = await calificarRespuestaExamen(intentoId, p.id, Number(puntos.replace(",", ".")), comentario);
          if (!r.ok) return setError(r.error);
          avisar({ titulo: t("review.saved") });
          router.refresh();
        });
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Input inputMode="decimal" className="w-24" value={puntos} onChange={(e) => setPuntos(e.target.value)} aria-label={t("review.pointsOf", { max: p.puntos })} required />
        <span className="text-label text-tinta-2">{t("review.pointsOf", { max: p.puntos })}</span>
      </div>
      <Textarea rows={2} maxLength={2000} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder={t("review.comment")} aria-label={t("review.comment")} />
      {error && (
        <p role="alert" className="text-label flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
          <AlertCircle aria-hidden className="size-4 shrink-0" />
          {t(`errors.${error}`)}
        </p>
      )}
      <Button type="submit" size="sm" cargando={pendiente}>
        <Save aria-hidden />
        {t("review.save")}
      </Button>
    </form>
  );
}

export function RevisionDocente({ intento }: { intento: IntentoParaDocente }) {
  const t = useTranslations("examenes");

  return (
    <ol className="space-y-3">
      {intento.preguntas.map((p, i) => {
        const Icono = ICONO_TIPO[p.tipo];
        return (
          <li key={p.id} className="space-y-3 rounded-card border border-linea bg-card p-4 shadow-card">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-label font-semibold tabular-nums">{i + 1}.</span>
              <span className="text-meta inline-flex items-center gap-1.5">
                <Icono aria-hidden className="size-4" />
                {t(`types.${p.tipo}`)}
              </span>
              <span className="ml-auto flex items-center gap-2">
                {p.resultado.puntos !== null && (
                  <span className="text-label tabular-nums">{t("results.score", { n: p.resultado.puntos, max: p.puntos })}</span>
                )}
                <EstadoRespuesta estado={estadoDeRespuesta(p.resultado.puntos, p.puntos, p.resultado.correcta)} />
              </span>
            </div>
            <TextoConFormato texto={p.enunciado} />
            <RespuestaVista
              tipo={p.tipo}
              datos={p.datos}
              respuesta={p.resultado.respuesta}
              archivo={{ nombre: p.resultado.archivoNombre, enlace: p.resultado.archivoEnlace }}
              clave={p.clave}
            />
            {p.resultado.comentario && !esManual(p) && <p className="text-label text-tinta-2">{p.resultado.comentario}</p>}
            <NotaAMano intentoId={intento.id} p={p} />
          </li>
        );
      })}
    </ol>
  );
}

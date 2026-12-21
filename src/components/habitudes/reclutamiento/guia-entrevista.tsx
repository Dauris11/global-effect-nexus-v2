"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Circle, Lock, Sparkles } from "@/components/ui/icon";
import { GUIA_ENTREVISTA, MAXIMO_RESPUESTA, PREGUNTAS_GUIA, preguntasDetectadas } from "@/lib/guia-entrevista";
import { cn } from "@/lib/utils";

export type ResponderGuia = (fragmento: string, preguntas: string[]) => Promise<{ estado: string; respuestas?: Record<string, string> }>;

/** Lo que se pregunta en voz alta: las observaciones del facilitador y el aviso no tienen respuesta que oír. */
const CON_RESPUESTA_HABLADA = new Set(PREGUNTAS_GUIA.filter((q) => q.claves.length > 0 && q.id !== "aviso_lectura").map((q) => q.id));

/** Cada cuánto, como mínimo, se le pide a Elly que escriba respuestas, y cuánto texto nuevo hace falta. */
const ESPERA_MS = 15_000;
const TEXTO_NUEVO = 250;

/**
 * Estado de la guía durante la entrevista (pedido del 20 dic 2026). Una pregunta está HECHA si sus palabras clave
 * aparecen en lo transcrito o si el reclutador la marcó; él también puede desmarcarla (una clave oída de pasada no
 * es una pregunta hecha). Las respuestas en vivo las propone Elly con el tramo reciente; las que el reclutador
 * escribió o corrigió no se vuelven a tocar.
 */
export function useGuiaEntrevista(texto: string, responder: ResponderGuia | undefined) {
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({});
  const [respuestas, setRespuestas] = useState<Record<string, string>>({});
  const [sinClave, setSinClave] = useState(false);
  const editadas = useRef(new Set<string>());
  const ultima = useRef({ en: 0, largo: 0, enCurso: false });

  const detectadas = useMemo(() => preguntasDetectadas(texto), [texto]);
  const hecha = (id: string) => marcadas[id] ?? detectadas.has(id);
  const hechas = PREGUNTAS_GUIA.filter((q) => hecha(q.id)).map((q) => q.id);
  const pendientes = hechas.filter((id) => CON_RESPUESTA_HABLADA.has(id) && !respuestas[id]);
  const clavePendientes = pendientes.join(",");

  // Sin `forzado` espera texto nuevo y tiempo; forzado (al pausar) no, para que las últimas preguntas no se queden en blanco.
  const pedir = (forzado: boolean) => {
    const u = ultima.current;

    if (!responder || sinClave || u.enCurso || !clavePendientes) return;
    if (!forzado && (texto.length - u.largo < TEXTO_NUEVO || Date.now() - u.en < ESPERA_MS)) return;
    u.enCurso = true;
    u.en = Date.now();
    u.largo = texto.length;
    responder(texto, clavePendientes.split(","))
      .then((r) => {
        if (r.estado === "sin_clave") setSinClave(true);
        if (r.estado !== "ok" || !r.respuestas) return;
        setRespuestas((antes) => {
          const nuevas = { ...antes };

          for (const [id, v] of Object.entries(r.respuestas ?? {})) if (!editadas.current.has(id) && !nuevas[id]) nuevas[id] = v;

          return nuevas;
        });
      })
      .catch(() => undefined)
      .finally(() => {
        u.enCurso = false;
      });
  };
  const pedirRef = useRef(pedir);

  useEffect(() => {
    pedirRef.current = pedir;
  });
  useEffect(() => pedirRef.current(false), [texto, clavePendientes]);

  return {
    hecha,
    hechas,
    respuestas,
    sinClave,
    forzar: () => pedir(true),
    alternar: (id: string) => setMarcadas((m) => ({ ...m, [id]: !(m[id] ?? detectadas.has(id)) })),
    escribir: (id: string, valor: string) => {
      editadas.current.add(id);
      setRespuestas((r) => ({ ...r, [id]: valor.slice(0, MAXIMO_RESPUESTA) }));
    },
  };
}

export type GuiaEntrevista = ReturnType<typeof useGuiaEntrevista>;

/** La lista de preguntas a la vista mientras Elly escucha: verde lo hecho, con la respuesta que va oyendo. */
export function PanelGuia({ guia }: { guia: GuiaEntrevista }) {
  const t = useTranslations("guiaEntrevista");

  return (
    <aside aria-label={t("titulo")} className="flex min-h-0 flex-col rounded-card border border-linea bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-linea px-4 py-3">
        <p className="text-label font-semibold text-tinta">{t("titulo")}</p>
        <p className="text-meta text-tinta-2" aria-live="polite">
          {t("progreso", { hechas: guia.hechas.length, total: PREGUNTAS_GUIA.length })}
        </p>
      </div>
      {guia.sinClave && <p className="text-meta border-b border-linea bg-marca-50 px-4 py-2 text-marca-700">{t("sinClave")}</p>}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {GUIA_ENTREVISTA.map((s) => (
          <section key={s.clave}>
            <h3 className="text-meta mb-1.5 px-1 font-semibold tracking-wide text-tinta-2 uppercase">{t(`secciones.${s.clave}`)}</h3>
            <ul className="space-y-1.5">
              {s.preguntas.map((q) => {
                const hecha = guia.hecha(q.id);
                const respuesta = guia.respuestas[q.id];
                const confidencial = s.clave === "facilitador";

                return (
                  <li key={q.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={hecha}
                      onClick={() => guia.alternar(q.id)}
                      className={cn(
                        "flex min-h-11 w-full items-start gap-2.5 rounded-control border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        hecha ? "border-status-success/40 bg-status-success/10" : "border-transparent hover:bg-muted",
                      )}
                    >
                      {hecha ? (
                        <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-status-success" />
                      ) : confidencial ? (
                        <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-tinta-3" />
                      ) : (
                        <Circle aria-hidden className="mt-0.5 size-4 shrink-0 text-tinta-3" />
                      )}
                      <span className="min-w-0">
                        <span className={cn("text-body block", hecha ? "text-tinta" : "text-tinta-2")}>{t(`preguntas.${q.id}`)}</span>
                        {hecha && respuesta && (
                          <span className="text-meta mt-0.5 flex items-start gap-1 text-tinta-2">
                            <Sparkles aria-hidden className="size-4 shrink-0 text-marca-500" />
                            {respuesta}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </aside>
  );
}

/**
 * Corroborar al final (todo se corrobora antes de llenar la ficha): cada pregunta hecha con su respuesta editable, las
 * observaciones del facilitador para escribirlas, y las que no se hicieron plegadas por si se respondieron igual.
 */
export function RevisionGuia({ guia }: { guia: GuiaEntrevista }) {
  const t = useTranslations("guiaEntrevista");
  const campo = (id: string) => (
    <div key={id} className="space-y-1.5">
      <label htmlFor={`guia-${id}`} className="text-label block font-medium text-tinta">
        {t(`preguntas.${id}`)}
      </label>
      <Textarea id={`guia-${id}`} rows={2} value={guia.respuestas[id] ?? ""} onChange={(e) => guia.escribir(id, e.target.value)} />
    </div>
  );
  const hechas = PREGUNTAS_GUIA.filter((q) => guia.hecha(q.id) && q.id !== "aviso_lectura" && !q.id.startsWith("obs_"));
  const observaciones = PREGUNTAS_GUIA.filter((q) => q.id.startsWith("obs_"));
  const sinHacer = PREGUNTAS_GUIA.filter((q) => !guia.hecha(q.id) && q.id !== "aviso_lectura" && !q.id.startsWith("obs_"));

  return (
    <div className="w-full space-y-6">
      <div className="space-y-1">
        <h3 className="text-section font-semibold text-tinta">{t("revisarTitulo")}</h3>
        <p className="text-body text-tinta-2">{t("revisarAyuda")}</p>
      </div>
      {hechas.length > 0 && <div className="space-y-4">{hechas.map((q) => campo(q.id))}</div>}
      <div className="space-y-4 rounded-card border border-linea p-4">
        <p className="text-label flex items-center gap-2 font-semibold text-tinta">
          <Lock aria-hidden className="size-4" />
          {t("secciones.facilitador")}
        </p>
        {observaciones.map((q) => campo(q.id))}
      </div>
      {sinHacer.length > 0 && (
        <details className="rounded-card border border-linea p-4">
          <summary className="text-label cursor-pointer font-semibold text-tinta">{t("sinHacer", { n: sinHacer.length })}</summary>
          <div className="mt-4 space-y-4">{sinHacer.map((q) => campo(q.id))}</div>
        </details>
      )}
    </div>
  );
}

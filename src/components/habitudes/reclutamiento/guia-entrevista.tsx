"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Circle, Lock, Sparkles } from "@/components/ui/icon";
import { GUIA_ENTREVISTA, MAXIMO_RESPUESTA, PREGUNTAS_GUIA, posicionesPreguntas, type TramoRespuesta } from "@/lib/guia-entrevista";
import { cn } from "@/lib/utils";

export type ResponderGuia = (tramos: TramoRespuesta[]) => Promise<{ estado: string; respuestas?: Record<string, string> }>;

/** Lo que se pregunta en voz alta: las observaciones del facilitador y el aviso no tienen respuesta que oír. */
const CON_RESPUESTA_HABLADA = new Set(PREGUNTAS_GUIA.filter((q) => q.claves.length > 0 && q.id !== "aviso_lectura").map((q) => q.id));

/** Cada cuánto, como mínimo, se le pide a Elly que escriba respuestas, y cuánto tiene que haber crecido una respuesta. */
const ESPERA_MS = 10_000;
const CRECIMIENTO = 60;
/** Menos que esto después de la pregunta es la pregunta misma: aún no hay respuesta que leer. */
const MINIMO_TRAMO = 25;

type Envio = { largo: number; cerrada: boolean };

/**
 * Estado de la guía durante la entrevista (pedido del 20 dic 2026). Una pregunta está HECHA si sus palabras clave
 * aparecen en lo transcrito o si el reclutador la marcó; él también puede desmarcarla (una clave oída de pasada no
 * es una pregunta hecha).
 *
 * La respuesta se ESCUCHA entera (21 dic 2026): es lo que se dice desde la pregunta hasta la siguiente. Mientras no
 * llega la siguiente, la pregunta está «escuchando» y Elly va completando su respuesta a medida que el joven habla;
 * al hacerse la siguiente (o al pausar) se le pide una última vez y queda cerrada. Lo que el reclutador escribió o
 * corrigió no se vuelve a tocar.
 */
export function useGuiaEntrevista(texto: string, responder: ResponderGuia | undefined) {
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({});
  // Al marcar a mano, la pregunta se hizo «ahora»: su respuesta es lo que se diga desde este punto.
  const [manuales, setManuales] = useState<Record<string, number>>({});
  const [respuestas, setRespuestas] = useState<Record<string, string>>({});
  const [sinClave, setSinClave] = useState(false);
  const editadas = useRef(new Set<string>());
  const enviados = useRef(new Map<string, Envio>());
  const ultima = useRef({ en: 0, enCurso: false });

  const posiciones = useMemo(() => posicionesPreguntas(texto), [texto]);
  const hecha = (id: string) => marcadas[id] ?? posiciones.has(id);
  const hechas = PREGUNTAS_GUIA.filter((q) => hecha(q.id)).map((q) => q.id);

  // Dónde empieza y dónde acaba lo dicho tras cada pregunta hecha.
  const inicios = hechas
    .map((id) => ({ id, en: manuales[id] ?? posiciones.get(id) ?? -1 }))
    .filter((x) => x.en >= 0)
    .sort((a, b) => a.en - b.en);
  const tramos = inicios.map((x, i) => ({
    id: x.id,
    texto: texto.slice(x.en, inicios[i + 1]?.en ?? texto.length),
    cerrada: i < inicios.length - 1,
  }));
  const abierta = tramos.at(-1)?.id ?? null;

  // Qué falta por pedir: una respuesta que creció lo bastante, o una pregunta recién cerrada que no se pidió cerrada.
  const porPedir = (forzado: boolean) =>
    tramos.filter((tr) => {
      if (!CON_RESPUESTA_HABLADA.has(tr.id) || editadas.current.has(tr.id)) return false;
      if (tr.texto.trim().length < MINIMO_TRAMO) return false;
      const antes = enviados.current.get(tr.id);

      if (!antes) return true;
      if (antes.cerrada) return false;
      if (tr.cerrada || forzado) return tr.texto.length !== antes.largo;

      return tr.texto.length - antes.largo >= CRECIMIENTO;
    });
  // Cambia cuando una pregunta se cierra o su respuesta crece un escalón: entonces se revisa si toca pedir.
  const firma = tramos.map((tr) => `${tr.id}:${tr.cerrada ? "c" : Math.floor(tr.texto.length / CRECIMIENTO)}`).join(",");

  // Sin `forzado` espera tiempo entre llamadas; forzado (al pausar) no, para que lo último no se quede en blanco.
  const pedir = (forzado: boolean) => {
    const u = ultima.current;

    if (!responder || sinClave || u.enCurso) return;
    // Primero las que se acaban de cerrar: su respuesta ya no va a crecer.
    const lote = porPedir(forzado)
      .sort((a, b) => Number(b.cerrada) - Number(a.cerrada))
      .slice(0, 12);

    if (lote.length === 0) return;
    if (!forzado && Date.now() - u.en < ESPERA_MS && lote.every((tr) => !tr.cerrada)) return;
    u.enCurso = true;
    u.en = Date.now();
    for (const tr of lote) enviados.current.set(tr.id, { largo: tr.texto.length, cerrada: tr.cerrada });
    responder(lote.map((tr) => ({ id: tr.id, texto: tr.texto })))
      .then((r) => {
        if (r.estado === "sin_clave") setSinClave(true);
        if (r.estado !== "ok" || !r.respuestas) return;
        setRespuestas((antes) => {
          const nuevas = { ...antes };

          for (const [id, v] of Object.entries(r.respuestas ?? {})) if (!editadas.current.has(id) && v) nuevas[id] = v;

          return nuevas;
        });
      })
      .catch(() => {
        // Si la llamada falla, se vuelve a pedir en la próxima vuelta.
        for (const tr of lote) enviados.current.delete(tr.id);
      })
      .finally(() => {
        u.enCurso = false;
      });
  };
  const pedirRef = useRef(pedir);

  useEffect(() => {
    pedirRef.current = pedir;
  });
  useEffect(() => pedirRef.current(false), [firma]);
  // La espera mínima entre llamadas puede dejar una respuesta a medias si el joven calla: se revisa cada tanto.
  useEffect(() => {
    const vuelta = setInterval(() => pedirRef.current(false), ESPERA_MS);

    return () => clearInterval(vuelta);
  }, []);

  return {
    hecha,
    hechas,
    respuestas,
    sinClave,
    /** La pregunta cuya respuesta se está oyendo: la última hecha, mientras no se haga otra. */
    escuchando: (id: string) => id === abierta && CON_RESPUESTA_HABLADA.has(id),
    forzar: () => pedir(true),
    alternar: (id: string) => {
      const ahora = !(marcadas[id] ?? posiciones.has(id));

      setMarcadas((m) => ({ ...m, [id]: ahora }));
      if (ahora && !posiciones.has(id)) setManuales((m) => ({ ...m, [id]: texto.length }));
    },
    escribir: (id: string, valor: string) => {
      editadas.current.add(id);
      setRespuestas((r) => ({ ...r, [id]: valor.slice(0, MAXIMO_RESPUESTA) }));
    },
  };
}

export type GuiaEntrevista = ReturnType<typeof useGuiaEntrevista>;

/** La lista de preguntas a la vista mientras Elly escucha: verde lo hecho, con la respuesta que va oyendo. */
export function PanelGuia({ guia, escuchando = true }: { guia: GuiaEntrevista; /** El micrófono está abierto. */ escuchando?: boolean }) {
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
                        {hecha && escuchando && guia.escuchando(q.id) && (
                          <span className="text-meta mt-1 flex items-center gap-1.5 font-medium text-marca-700">
                            <span aria-hidden className="size-2 shrink-0 rounded-full bg-marca-500 motion-safe:animate-pulse" />
                            {t("escuchandoRespuesta")}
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

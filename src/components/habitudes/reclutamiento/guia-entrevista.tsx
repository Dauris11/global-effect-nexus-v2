"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Circle, Lock, Sparkles } from "@/components/ui/icon";
import { GUIA_ENTREVISTA, MAXIMO_RESPUESTA, PREGUNTAS_GUIA, PREGUNTAS_OBLIGATORIAS, RESPUESTA_BORRADA, esPregunta, pesoDe, posicionesPreguntas, yaEnFicha, type TramoRespuesta } from "@/lib/guia-entrevista";
import { cn } from "@/lib/utils";

export type ResponderGuia = (tramos: TramoRespuesta[]) => Promise<{ estado: string; respuestas?: Record<string, string> }>;

/** Lo que se pregunta en voz alta: las observaciones del facilitador y el aviso no tienen respuesta que oír. */
const CON_RESPUESTA_HABLADA = new Set(PREGUNTAS_GUIA.filter((q) => q.claves.length > 0 && q.id !== "aviso_lectura").map((q) => q.id));

/** Cada cuánto, como mínimo, se le pide a Elly que escriba respuestas, y cuánto tiene que haber crecido una respuesta. */
const ESPERA_MS = 3_000;
const CRECIMIENTO = 40;
/** Si Elly falla (p. ej. por límite de uso), cada intento espera el doble que el anterior, hasta esto. */
const ESPERA_MAXIMA_MS = 30_000;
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
 *
 * `parcial` es lo que se está oyendo y aún puede cambiar: marca la pregunta al momento, pero la respuesta se pide solo
 * con texto definitivo (un parcial mal oído cerraría una pregunta antes de tiempo).
 */
export function useGuiaEntrevista(texto: string, parcial: string, responder: ResponderGuia | undefined) {
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({});
  // Al marcar a mano, la pregunta se hizo «ahora»: su respuesta es lo que se diga desde este punto.
  const [manuales, setManuales] = useState<Record<string, number>>({});
  const [respuestas, setRespuestas] = useState<Record<string, string>>({});
  const [sinClave, setSinClave] = useState(false);
  const editadas = useRef(new Set<string>());
  const enviados = useRef(new Map<string, Envio>());
  const ultima = useRef({ en: 0, enCurso: false, espera: ESPERA_MS });
  // Se terminó de escuchar: se pide todo lo que falte, también lo que se transcriba después de parar.
  const cerrando = useRef(false);
  const [escribiendo, setEscribiendo] = useState(false);

  const posiciones = useMemo(() => posicionesPreguntas(texto), [texto]);
  const oidas = useMemo(() => (parcial ? posicionesPreguntas(`${texto} ${parcial}`) : posiciones), [texto, parcial, posiciones]);
  const hecha = (id: string) => marcadas[id] ?? oidas.has(id);
  const hechas = PREGUNTAS_GUIA.filter((q) => hecha(q.id)).map((q) => q.id);

  // Dónde empieza y dónde acaba lo dicho tras cada pregunta hecha.
  const inicios = hechas
    .map((id) => {
      const en = manuales[id] ?? posiciones.get(id) ?? -1;

      return { id, en, corta: id in manuales || esPregunta(texto, en) };
    })
    .filter((x) => x.en >= 0)
    .sort((a, b) => a.en - b.en);
  // Un tema mencionado al responder tiene su propio tramo, pero no corta la respuesta que se está dando.
  const tramos = inicios.map((x) => {
    const siguiente = inicios.find((y) => y.corta && y.en > x.en);

    return { id: x.id, texto: texto.slice(x.en, siguiente?.en ?? texto.length), cerrada: siguiente !== undefined };
  });
  // La última que se oyó, aunque su pregunta todavía no sea texto definitivo.
  const abierta =
    hechas
      .map((id) => ({ id, en: manuales[id] ?? oidas.get(id) ?? -1 }))
      .sort((a, b) => a.en - b.en)
      .at(-1)?.id ?? null;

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

  const pedir = () => {
    const u = ultima.current;
    const forzado = cerrando.current;

    if (!responder || sinClave || u.enCurso) return;
    // Primero las que se acaban de cerrar: su respuesta ya no va a crecer.
    const lote = porPedir(forzado)
      .sort((a, b) => Number(b.cerrada) - Number(a.cerrada))
      .slice(0, 12);

    if (lote.length === 0) return;
    const fallando = u.espera > ESPERA_MS;

    // Una pregunta recién cerrada no espera; el texto que sigue creciendo, sí. Tras un fallo esperan todas.
    if (Date.now() - u.en < u.espera && (fallando || lote.every((tr) => !tr.cerrada))) return;
    u.enCurso = true;
    setEscribiendo(true);
    u.en = Date.now();
    for (const tr of lote) enviados.current.set(tr.id, { largo: tr.texto.length, cerrada: tr.cerrada });
    // Sin esto, un fallo al cerrar una pregunta la dejaba en blanco para siempre.
    const repetir = () => {
      for (const tr of lote) enviados.current.delete(tr.id);
      u.espera = Math.min(ESPERA_MAXIMA_MS, u.espera * 2);
    };

    responder(lote.map((tr) => ({ id: tr.id, texto: tr.texto })))
      .then((r) => {
        if (r.estado === "sin_clave") return setSinClave(true);
        if (r.estado === "vacia") return;
        if (r.estado !== "ok" || !r.respuestas) return repetir();
        u.espera = ESPERA_MS;
        setRespuestas((antes) => {
          const nuevas = { ...antes };

          for (const [id, v] of Object.entries(r.respuestas ?? {})) if (!editadas.current.has(id) && v) nuevas[id] = v;

          return nuevas;
        });
      })
      .catch(repetir)
      .finally(() => {
        u.enCurso = false;
        setEscribiendo(false);
      });
  };
  const pedirRef = useRef(pedir);

  useEffect(() => {
    pedirRef.current = pedir;
  });
  useEffect(() => pedirRef.current(), [firma]);
  // La espera mínima entre llamadas puede dejar una respuesta a medias si el joven calla: se revisa cada tanto.
  useEffect(() => {
    const vuelta = setInterval(() => pedirRef.current(), 1_000);

    return () => clearInterval(vuelta);
  }, []);

  return {
    hecha,
    hechas,
    respuestas,
    sinClave,
    /** La pregunta cuya respuesta se está oyendo: la última hecha, mientras no se haga otra. */
    escuchando: (id: string) => id === abierta && CON_RESPUESTA_HABLADA.has(id),
    /** Elly está anotando respuestas ahora mismo. */
    escribiendo,
    forzar: () => {
      cerrando.current = true;
      pedir();
    },
    seguir: () => {
      cerrando.current = false;
    },
    /** Las respuestas para llenar la ficha, con las que el entrevistador vació dichas como vacías. */
    paraCerrar: () => ({ ...respuestas, ...Object.fromEntries([...editadas.current].filter((id) => !respuestas[id]?.trim()).map((id) => [id, RESPUESTA_BORRADA])) }),
    alternar: (id: string) => {
      const ahora = !hecha(id);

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

/** Solo se rotulan los extremos: con una etiqueta en cada pregunta, lo obligatorio no saltaría a la vista. */
function Peso({ id }: { id: string }) {
  const t = useTranslations("guiaEntrevista");
  const peso = pesoDe(id);

  if (peso === "importante") return null;

  return (
    <span className={cn("text-meta inline-block whitespace-nowrap", peso === "obligatoria" ? "rounded-full bg-marca-50 px-2 font-medium text-marca-700" : "font-normal text-tinta-2")}>
      {t(`peso.${peso}`)}
    </span>
  );
}

/** La lista de preguntas a la vista mientras Elly escucha: verde lo hecho, con la respuesta que va oyendo. */
export function PanelGuia({ guia, escuchando = true }: { guia: GuiaEntrevista; /** El micrófono está abierto. */ escuchando?: boolean }) {
  const t = useTranslations("guiaEntrevista");

  return (
    <aside aria-label={t("titulo")} className="flex min-h-0 flex-col rounded-card border border-linea bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-linea px-4 py-3">
        <p className="text-label font-semibold text-tinta">{t("titulo")}</p>
        <p className="text-meta text-tinta-2" aria-live="polite">
          {t("progreso", {
            obligatorias: PREGUNTAS_OBLIGATORIAS.filter((q) => guia.hecha(q.id)).length,
            totalObligatorias: PREGUNTAS_OBLIGATORIAS.length,
            hechas: guia.hechas.length,
            total: PREGUNTAS_GUIA.length,
          })}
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
                        <span className={cn("text-body block", hecha ? "text-tinta" : "text-tinta-2")}>
                          {t(`preguntas.${q.id}`)}
                          {" "}
                          <Peso id={q.id} />
                        </span>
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
 * Corroborar al final (todo se corrobora antes de llenar la ficha): primero las obligatorias, se hayan hecho o no; luego
 * lo demás que se preguntó, las observaciones del facilitador, y lo que no se hizo plegado y separado por su peso.
 */
export function RevisionGuia({ guia, ficha }: { guia: GuiaEntrevista; ficha: Record<string, string> }) {
  const t = useTranslations("guiaEntrevista");
  const campo = (id: string) => (
    <div key={id} className="space-y-1.5">
      <label htmlFor={`guia-${id}`} className="text-label block font-medium text-tinta">
        {t(`preguntas.${id}`)}
        {" "}
        <Peso id={id} />
      </label>
      <Textarea id={`guia-${id}`} rows={2} value={guia.respuestas[id] ?? ""} onChange={(e) => guia.escribir(id, e.target.value)} />
    </div>
  );
  const respondibles = PREGUNTAS_GUIA.filter((q) => q.id !== "aviso_lectura" && !q.id.startsWith("obs_"));
  const obligatorias = respondibles.filter((q) => pesoDe(q.id) === "obligatoria");
  const demas = respondibles.filter((q) => pesoDe(q.id) !== "obligatoria");
  const hechas = demas.filter((q) => guia.hecha(q.id));
  const observaciones = PREGUNTAS_GUIA.filter((q) => q.id.startsWith("obs_"));
  const plegadas = (["importante", "opcional"] as const).map((peso) => ({ peso, preguntas: demas.filter((q) => !guia.hecha(q.id) && pesoDe(q.id) === peso) }));
  const leido = guia.hecha("aviso_lectura");

  return (
    <div className="w-full space-y-6">
      <div className="space-y-1">
        <h3 className="text-section font-semibold text-tinta">{t("revisarTitulo")}</h3>
        <p className="text-body text-tinta-2">{t("revisarAyuda")}</p>
        <p aria-live="polite" className="text-meta flex min-h-5 items-center gap-1.5 text-marca-700">
          {guia.escribiendo && (
            <>
              <Sparkles aria-hidden className="size-4" />
              {t("escribiendo")}
            </>
          )}
        </p>
      </div>
      <div className="space-y-4">
        <button
          type="button"
          role="checkbox"
          aria-checked={leido}
          onClick={() => guia.alternar("aviso_lectura")}
          className="text-label flex min-h-11 w-full items-start gap-2 rounded-control text-left font-medium text-tinta focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {leido ? <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-status-success" /> : <Circle aria-hidden className="mt-0.5 size-4 shrink-0 text-tinta-3" />}
          <span>
            {t("preguntas.aviso_lectura")}
            {" "}
            <Peso id="aviso_lectura" />
          </span>
        </button>
        {obligatorias.map((q) => (
          <div key={q.id} className="space-y-1">
            {campo(q.id)}
            {!guia.respuestas[q.id]?.trim() && yaEnFicha(q, ficha) && <p className="text-meta text-tinta-2">{t("yaEnFicha")}</p>}
          </div>
        ))}
        {hechas.map((q) => campo(q.id))}
      </div>
      <div className="space-y-4 rounded-card border border-linea p-4">
        <p className="text-label flex items-center gap-2 font-semibold text-tinta">
          <Lock aria-hidden className="size-4" />
          {t("secciones.facilitador")}
        </p>
        {observaciones.map((q) => campo(q.id))}
      </div>
      {plegadas.map(
        ({ peso, preguntas }) =>
          preguntas.length > 0 && (
            <details key={peso} className="rounded-card border border-linea p-4">
              <summary className="text-label cursor-pointer font-semibold text-tinta">{t(`sinHacer.${peso}`, { n: preguntas.length })}</summary>
              <div className="mt-4 space-y-4">{preguntas.map((q) => campo(q.id))}</div>
            </details>
          ),
      )}
    </div>
  );
}

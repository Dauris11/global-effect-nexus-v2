"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Eye, Send, Timer, X } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { CampoPregunta } from "@/components/examenes/campo-pregunta";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { TextoConFormato } from "@/components/ui/texto-con-formato";
import { useRouter } from "@/i18n/navigation";
import { inicioDePagina, tamanoDePagina, type PreguntaEstudiante, type Respuesta } from "@/lib/examenes";
import { cn } from "@/lib/utils";
import { entregarIntentoExamen, guardarRespuestaExamen, type ErrorExamen } from "@/server/examenes/acciones";
import type { IntentoEnCurso } from "@/server/examenes/consultas";

/** Los tipos que se escriben: se guardan al dejar de teclear, no con cada letra. */
const ESCRITAS = new Set<string>(["completar", "llenar_frase", "ejercicio", "respuesta_escrita"]);

/** Lo que tarda en guardarse lo escrito después de la última tecla. Lo de un toque se guarda al instante. */
const ESPERA_ESCRITURA_MS = 1200;

const respondida = (r: Respuesta | null | undefined, archivo: string | null | undefined) =>
  !!archivo || (!!r && (r.valor !== undefined || !!r.elegidas?.length || !!r.texto?.trim() || !!r.huecos?.some((h) => h.trim())));

function reloj(segundos: number): string {
  const s = Math.max(0, segundos);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/**
 * El examen, con una, varias o todas las preguntas por pantalla, según lo elija el docente; siempre se ve cuántas son y por cuál va. Cada respuesta se guarda sola (al tocar, al dejar de escribir y al
 * cambiar de pregunta), así un corte de luz o de datos no borra nada. El reloj es el del servidor: aquí solo
 * se muestra, y al llegar a cero se entrega lo que haya, salvo que el docente haya alargado el plazo mientras tanto.
 *
 * Con `alSalir` es la vista previa del docente: la misma pantalla, sin guardar ni entregar nada.
 */
export function TomarExamen({ intento, alSalir }: { intento: IntentoEnCurso; alSalir?: () => void }) {
  const t = useTranslations("examenes");
  const router = useRouter();
  const [enviando, iniciar] = useTransition();
  /** La primera pregunta de la pantalla actual. */
  const [indice, setIndice] = useState(intento.posicionMinima);
  const [respuestas, setRespuestas] = useState<Record<string, Respuesta | null>>(
    Object.fromEntries(Object.entries(intento.respuestas).map(([id, r]) => [id, r.respuesta])),
  );
  const [archivos, setArchivos] = useState<Record<string, string | null>>(
    Object.fromEntries(Object.entries(intento.respuestas).map(([id, r]) => [id, r.archivoNombre])),
  );
  const [minimo, setMinimo] = useState(intento.posicionMinima);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<ErrorExamen | null>(null);
  const [restante, setRestante] = useState<number | null>(null);
  const sucias = useRef(new Set<string>());
  /** Lo que se aparta el reloj del teléfono del del servidor, medido cada vez que llega su hora. */
  const desfase = useRef<{ ahora: string; ms: number } | null>(null);
  // Un temporizador por pregunta: con todas a la vista, pasar a otra no puede cancelar el guardado de la anterior.
  const temporizadores = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // Lo último escrito, para que un guardado diferido mande el texto completo y no el de hace 1,2 s.
  const respuestasRef = useRef(respuestas);

  const total = intento.preguntas.length;
  const tamano = tamanoDePagina(intento.presentacion, intento.porPagina, total);
  const fin = Math.min(indice + tamano, total);
  const secuencial = intento.navegacion === "secuencial";
  const todas = intento.presentacion === "todas" || (tamano > 1 && tamano >= total);
  const avance = tamano > 1 ? t("take.progressRange", { desde: indice + 1, hasta: fin, total }) : t("take.progress", { n: indice + 1, total });
  const enBlanco = intento.preguntas.flatMap((p, i) => (respondida(respuestas[p.id], archivos[p.id]) ? [] : [i]));
  const contestadas = total - enBlanco.length;

  /** Guarda lo pendiente de una pregunta. Si el intento ya cerró (tiempo), la página pasa al resultado. */
  const guardar = useCallback(async (preguntaId: string, forzar = false, destino?: string) => {
    if (alSalir) return true;
    if (!forzar && !sucias.current.has(preguntaId)) return true;
    sucias.current.delete(preguntaId);
    const r = await guardarRespuestaExamen(intento.id, preguntaId, respuestasRef.current[preguntaId] ?? null, destino);
    if (r.ok) return true;
    if (r.error === "vencido" || r.error === "cerrado") router.refresh();
    else setError(r.error);
    return false;
  }, [alSalir, intento.id, router]);

  function cambiar(id: string, r: Respuesta | null, escribiendo: boolean) {
    respuestasRef.current = { ...respuestasRef.current, [id]: r };
    setRespuestas(respuestasRef.current);
    sucias.current.add(id);
    clearTimeout(temporizadores.current.get(id));
    temporizadores.current.set(id, setTimeout(() => void guardar(id), escribiendo ? ESPERA_ESCRITURA_MS : 0));
  }

  function detenerTemporizadores() {
    for (const id of temporizadores.current.values()) clearTimeout(id);
    temporizadores.current.clear();
  }

  const tarjeta = (p: PreguntaEstudiante, n: number) => (
    <section key={p.id} id={`pregunta-${n}`} aria-label={t("take.progress", { n, total })} className="scroll-mt-36 space-y-4 rounded-card border border-linea bg-card p-4 shadow-card sm:p-6">
      {tamano > 1 && <p className="text-label font-semibold tabular-nums text-tinta-2">{t("take.progress", { n, total })}</p>}
      <div className="flex items-start justify-between gap-3">
        <TextoConFormato texto={p.enunciado} className="text-base" />
        <span className="text-meta shrink-0 tabular-nums">{t("builder.points", { n: p.puntos })}</span>
      </div>
      <CampoPregunta
        pregunta={p}
        respuesta={respuestas[p.id] ?? null}
        onCambio={(r) => cambiar(p.id, r, ESCRITAS.has(p.tipo))}
        intentoId={intento.id}
        archivoNombre={archivos[p.id] ?? null}
        formatosPorDefecto={intento.formatosArchivo}
        soloVista={!!alSalir}
        onArchivo={(nombre) => setArchivos((a) => ({ ...a, [p.id]: nombre }))}
      />
    </section>
  );

  const mostrar = (i: number) => document.getElementById(`pregunta-${i + 1}`)?.scrollIntoView({ block: "start" });

  /** Pasa a la pantalla donde está la pregunta `objetivo`. */
  function ir(objetivo: number) {
    if (objetivo < 0 || objetivo >= total || (secuencial && objetivo < minimo)) return;
    const destino = inicioDePagina(objetivo, tamano);
    if (destino === indice) return mostrar(objetivo);
    detenerTemporizadores();
    const visibles = intento.preguntas.slice(indice, fin).map((p) => p.id);
    setError(null);
    iniciar(async () => {
      // En «solo hacia adelante» se guarda aunque esté en blanco: esa marca es la que impide volver.
      // y se marca la de destino: recargar no devuelve a la anterior.
      const avanza = secuencial && destino > indice;
      // Primero todo lo escrito en esta pantalla; la marca va al final, porque desde ella ya no se puede volver.
      const guardadas = await Promise.all(visibles.map((id) => guardar(id)));
      if (guardadas.includes(false)) return;
      if (avanza && !(await guardar(visibles[0], true, intento.preguntas[destino].id))) return;
      if (secuencial) setMinimo((m) => Math.max(m, destino));
      setIndice(destino);
      if (objetivo === destino) window.scrollTo({ top: 0 });
      // La pregunta todavía no está pintada: se busca en el siguiente cuadro.
      else requestAnimationFrame(() => requestAnimationFrame(() => mostrar(objetivo)));
    });
  }

  function irAEnBlanco(i: number) {
    setConfirmando(false);
    ir(i);
  }

  const entregar = useCallback((porTiempo = false) => {
    for (const id of temporizadores.current.values()) clearTimeout(id);
    temporizadores.current.clear();
    if (alSalir) return alSalir();
    iniciar(async () => {
      await Promise.all([...sucias.current].map((id) => guardar(id)));
      const r = await entregarIntentoExamen(intento.id, porTiempo);
      // Con `sigue`, la recarga trae el plazo nuevo y el reloj continúa.
      if (!r.ok && r.error !== "cerrado") return setError(r.error);
      router.refresh();
    });
  }, [alSalir, guardar, intento.id, router]);

  useEffect(() => {
    if (!intento.venceEn) return;
    const fin = new Date(intento.venceEn).getTime();
    // El reloj del teléfono puede ir adelantado: se corrige con la hora del servidor al cargar, para no
    // entregar antes de tiempo.
    if (desfase.current?.ahora !== intento.ahora) desfase.current = { ahora: intento.ahora, ms: new Date(intento.ahora).getTime() - Date.now() };
    const { ms } = desfase.current;
    let id: ReturnType<typeof setInterval> | undefined;
    const tic = () => {
      const s = Math.round((fin - (Date.now() + ms)) / 1000);
      setRestante(s);
      if (s <= 0) {
        if (id) clearInterval(id);
        entregar(true);
        return true;
      }
      return false;
    };
    if (!tic()) id = setInterval(tic, 1000);
    return () => {
      if (id) clearInterval(id);
    };
  }, [intento.venceEn, intento.ahora, entregar]);

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-28">
      {alSalir && (
        <div className="flex flex-wrap items-center gap-3 rounded-card bg-marca-50 px-4 py-3 text-marca-700">
          <Eye aria-hidden className="size-4 shrink-0" />
          <p className="text-label min-w-0 flex-1">{t("take.preview")}</p>
          <Button type="button" size="sm" variant="outline" onClick={alSalir}>
            <X aria-hidden />
            {t("take.exitPreview")}
          </Button>
        </div>
      )}
      <div className="sticky top-[60px] z-20 -mx-4 space-y-2 border-b border-linea bg-background/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <span className="text-label font-medium tabular-nums">
            {todas ? t("take.answered", { n: contestadas, total }) : avance}
          </span>
          {intento.venceEn && restante !== null && (
            <span role="timer" aria-live={restante <= 60 ? "assertive" : "off"}
              className={cn("text-label inline-flex items-center gap-1.5 font-semibold tabular-nums", restante <= 60 ? "text-tinta" : "text-tinta-2")}>
              <Timer aria-hidden className="size-4" />
              {reloj(restante)}
            </span>
          )}
        </div>
        <Progress
          value={((todas ? contestadas : fin) / total) * 100}
          aria-label={todas ? t("take.answered", { n: contestadas, total }) : avance}
        />
      </div>

      {!secuencial && !todas && total > 1 && (
        <nav aria-label={t("take.jump")} className="flex flex-wrap gap-2">
          {intento.preguntas.map((p, i) => (
            <button key={p.id} type="button" onClick={() => ir(i)} aria-current={i >= indice && i < fin ? "step" : undefined}
              aria-label={t("take.goTo", { n: i + 1 })}
              className={cn(
                "text-label size-11 rounded-full border font-medium tabular-nums",
                i >= indice && i < fin ? "border-(--btn-primary-bg) bg-(--btn-primary-bg) text-(--btn-primary-fg)" : respondida(respuestas[p.id], archivos[p.id]) ? "border-marca-300 bg-marca-50 text-marca-700" : "border-linea-fuerte",
              )}>
              {i + 1}
            </button>
          ))}
        </nav>
      )}

      {intento.preguntas.slice(indice, fin).map((p, i) => tarjeta(p, indice + i + 1))}

      {error && (
        <p role="alert" className="text-label flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
          <AlertCircle aria-hidden className="size-4 shrink-0" />
          {t(`errors.${error}`)}
        </p>
      )}

      {confirmando && (
        <div className="space-y-3 rounded-card border border-linea p-4">
          <p className="text-body">{contestadas < total ? t("take.confirmBlank", { n: total - contestadas }) : t("take.confirmAll")}</p>
          {/* Saltar a lo que falta; en «solo hacia adelante» no hay a dónde volver. */}
          {!secuencial && enBlanco.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {enBlanco.map((i) => (
                <button key={i} type="button" aria-label={t("take.goTo", { n: i + 1 })} onClick={() => irAEnBlanco(i)}
                  className="text-label size-11 rounded-full border border-linea-fuerte font-medium tabular-nums hover:bg-muted">
                  {i + 1}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={() => entregar()} cargando={enviando}>
              <Send aria-hidden />
              {t("take.submitNow")}
            </Button>
            <Button size="lg" variant="outline" onClick={() => setConfirmando(false)}>
              {t("take.keepGoing")}
            </Button>
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
        <div className="mx-auto flex max-w-2xl items-center gap-2">
          {!todas && (
            <Button size="lg" variant="outline" onClick={() => ir(indice - tamano)} disabled={indice === 0 || (secuencial && indice <= minimo) || enviando}>
              <ChevronLeft aria-hidden />
              {t("take.prev")}
            </Button>
          )}
          <span className="flex-1" />
          {fin < total ? (
            <Button size="lg" onClick={() => ir(fin)} cargando={enviando}>
              {t("take.next")}
              <ChevronRight aria-hidden />
            </Button>
          ) : (
            <Button size="lg" onClick={() => setConfirmando(true)} disabled={enviando}>
              <Send aria-hidden />
              {t("take.submit")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

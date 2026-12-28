"use client";

/**
 * Formulario GUIADO del reclutamiento de Habitudes.
 *
 * EXCEPCIÓN documentada a docs/ux-rules.md («sin modo guiado»): la Fundación lo pidió así
 * explícitamente (dic 2026). La ficha ES el futuro expediente y el profesor la llena en la
 * casa del estudiante, desde el celular: seis pasos con las secciones del expediente evitan
 * que se salte la familia o la salud, y un borrador local evita perderlo todo si se cae la
 * señal. No extender este patrón a otras pantallas sin una petición igual.
 */

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Info, Save, Sparkles, Trash2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { EntrevistaElly } from "@/components/expedientes/entrevista-elly";
import { CamposPaso } from "@/components/habitudes/reclutamiento/campos-paso";
import { ProgresoPasos } from "@/components/habitudes/reclutamiento/progreso-pasos";
import { ResumenFicha } from "@/components/habitudes/reclutamiento/resumen-ficha";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import {
  camposObligatorios,
  claveBorrador,
  ETIQUETA_CAMPO,
  faltantes,
  fichaDesdeEntrevista,
  pasoDeCampo,
  PASOS_RECLUTAMIENTO,
  type FichaReclutado,
} from "@/lib/reclutamiento";
import { entrevistaReclutadoAction, guardarReclutadoHabitudesAction, responderGuiaAction } from "@/server/habitudes/reclutamiento-acciones";
import type { LiceoParaReclutar } from "@/server/habitudes/reclutamiento";

const ULTIMO = PASOS_RECLUTAMIENTO.length - 1;
const RETARDO_BORRADOR_MS = 600;

type Borrador = { ficha: FichaReclutado; paso: number };

export function AsistenteReclutamiento({
  usuarioId,
  id,
  fichaInicial,
  liceos,
  precalificacion,
  idioma,
  conElly = false,
  abrirElly = false,
}: {
  usuarioId: string;
  idioma: "es" | "en";
  /** Quien tiene `ia.usar` puede hacer la entrevista con Elly desde aquí. */
  conElly?: boolean;
  /** Llegó desde «Entrevista con Elly» de la ficha: la ventana se abre sola. */
  abrirElly?: boolean;
  /** `null` al reclutar; el id del estudiante al editar. */
  id: string | null;
  fichaInicial: FichaReclutado;
  liceos: readonly LiceoParaReclutar[];
  /** De dónde sale una ficha nueva (0246): fija el liceo y trae su récord. `null` al editar. */
  precalificacion: { id: string; liceo_id: string; liceo: string } | null;
}) {
  const t = useTranslations("habitudes.recruitment");
  const router = useRouter();
  const avisar = useToast();
  const esNuevo = id === null;
  const clave = claveBorrador(usuarioId, id, precalificacion?.id ?? null);
  const obligatorios = camposObligatorios(esNuevo);

  const [ficha, setFicha] = useState<FichaReclutado>(fichaInicial);
  const [paso, setPaso] = useState(0);
  // Hasta dónde llegó: se puede volver a cualquier paso ya visto sin pasar por «Siguiente».
  const [alcanzado, setAlcanzado] = useState(esNuevo ? 0 : ULTIMO);
  const [errores, setErrores] = useState<string[]>([]);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [recuperado, setRecuperado] = useState(false);
  const [listo, setListo] = useState(false);
  // Lo que llenó Elly, para enseñarlo; y la transcripción de una ficha nueva, que se guarda al guardar la ficha.
  const [deElly, setDeElly] = useState<string[]>([]);
  const [transcripcion, setTranscripcion] = useState("");
  const [enviando, iniciar] = useTransition();
  const arriba = useRef<HTMLDivElement>(null);
  // Tras guardar no se vuelve a escribir el borrador: un temporizador pendiente lo resucitaría
  // y el siguiente «Reclutar» abriría con los datos del estudiante anterior.
  const guardadaRef = useRef(false);

  // El borrador se lee al montar y no al pintar: en el servidor no hay localStorage y el
  // primer render tiene que coincidir.
  useEffect(() => {
    try {
      const guardado = window.localStorage.getItem(clave);

      if (guardado) {
        const b = JSON.parse(guardado) as Borrador;

        // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee del navegador al montar
        setFicha({ ...fichaInicial, ...b.ficha, ...(precalificacion ? { liceo_id: precalificacion.liceo_id } : {}) });
        setPaso(Math.min(Math.max(0, b.paso), ULTIMO));
        setAlcanzado((a) => Math.max(a, Math.min(b.paso, ULTIMO)));
        setRecuperado(true);
      }
    } catch {
      // Sin almacenamiento (modo privado) el formulario funciona igual, solo sin borrador.
    }
    setListo(true);
    // Solo al montar: la clave y la ficha inicial no cambian mientras la pantalla vive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cambio = useMemo(() => JSON.stringify(ficha) !== JSON.stringify(fichaInicial), [ficha, fichaInicial]);

  useEffect(() => {
    if (!listo || !cambio) return;
    const espera = setTimeout(() => {
      if (guardadaRef.current) return;
      try {
        window.localStorage.setItem(clave, JSON.stringify({ ficha, paso } satisfies Borrador));
      } catch {
        // Almacenamiento lleno o bloqueado: no hay borrador, pero no se interrumpe al profesor.
      }
    }, RETARDO_BORRADOR_MS);

    return () => clearTimeout(espera);
  }, [ficha, paso, listo, cambio, clave]);

  const borrarBorrador = () => {
    try {
      window.localStorage.removeItem(clave);
    } catch {
      // Nada que borrar si no hay almacenamiento.
    }
  };

  const descartar = () => {
    borrarBorrador();
    setFicha(fichaInicial);
    setPaso(0);
    setAlcanzado(esNuevo ? 0 : ULTIMO);
    setErrores([]);
    setRecuperado(false);
  };

  const cambiar = (campo: string, valor: string) => {
    setFicha((f) => ({ ...f, [campo]: valor }));
    if (errores.includes(campo)) setErrores((e) => e.filter((c) => c !== campo));
  };

  const irA = (n: number) => {
    setPaso(n);
    setAlcanzado((a) => Math.max(a, n));
    arriba.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const marcar = (faltan: string[]) => {
    setErrores(faltan);
    const destino = pasoDeCampo(faltan[0]);

    irA(destino);
    // Después del render del paso: el foco va al primer campo que falta.
    requestAnimationFrame(() => document.getElementById(`rec-${faltan[0]}`)?.focus());
  };

  const siguiente = () => {
    const faltan = faltantes(ficha, esNuevo, PASOS_RECLUTAMIENTO[paso].campos);

    if (faltan.length > 0) return marcar(faltan);
    setErrores([]);
    irA(paso + 1);
  };

  const guardar = () => {
    const faltan = faltantes(ficha, esNuevo);

    if (faltan.length > 0) return marcar(faltan);
    setErrorGeneral(null);

    const datos = new FormData();

    for (const [campo, valor] of Object.entries(ficha)) datos.set(campo, valor);
    if (id) datos.set("id", id);
    if (precalificacion) datos.set("precalificacion_id", precalificacion.id);
    if (esNuevo && transcripcion) datos.set("entrevista", transcripcion);

    iniciar(async () => {
      const r = await guardarReclutadoHabitudesAction({ estado: "inicial" }, datos);

      if (r.estado === "ok" && r.id) {
        guardadaRef.current = true;
        borrarBorrador();
        avisar({ titulo: t("savedOk") });
        // Nueva: «atrás» no puede volver a un formulario cuya precalificación ya no existe.
        router[esNuevo ? "replace" : "push"](`/habitudes/visitas/reclutamiento/${r.id}`);
        // Las listas visitadas hace menos de 30 s siguen en la caché del navegador, y la acción no las revalida.
        if (esNuevo) router.refresh();
      } else if (r.estado === "invalido" && r.faltan?.length) {
        marcar(r.faltan);
      } else {
        setErrorGeneral(t(`errors.${r.estado === "inicial" ? "error" : r.estado}`));
      }
    });
  };

  const leerEntrevista = (leido: Parameters<typeof fichaDesdeEntrevista>[1], texto: string) => {
    const r = fichaDesdeEntrevista(ficha, leido);

    setFicha(r.ficha);
    setDeElly(r.llenados);
    setErrores((e) => e.filter((c) => !r.llenados.includes(c)));
    if (esNuevo) setTranscripcion((t) => (t ? `${t}\n\n${texto}` : texto));
  };

  // Los familiares se nombran juntos («Familia»): enumerar madre_nombre, madre_edad… no le dice nada a nadie.
  const etiquetasElly = [...new Set(deElly.map((c) => (ETIQUETA_CAMPO[c] ? t(`fields.${ETIQUETA_CAMPO[c]}` as never) : t("keyFamily"))))];

  const liceoNombre = precalificacion?.liceo ?? liceos.find((l) => l.id === ficha.liceo_id)?.nombre ?? null;
  const actual = PASOS_RECLUTAMIENTO[paso];

  return (
    <div ref={arriba} className="scroll-mt-24 space-y-6 pb-6 md:pb-0">
      <ProgresoPasos paso={paso} alcanzado={alcanzado} alIr={(n) => n <= alcanzado && irA(n)} />

      {conElly && (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-linea bg-card p-3 sm:p-4">
          <Sparkles aria-hidden className="size-5 shrink-0 text-marca-500" />
          <p className="text-body min-w-0 flex-1 text-tinta-2">{t("elly.intro")}</p>
          <EntrevistaElly
            idioma={idioma}
            abrirAlInicio={abrirElly}
            cerrar={(texto) => entrevistaReclutadoAction(id, texto, precalificacion?.id)}
            alLeer={leerEntrevista}
            ficha={ficha}
            responder={(tramos) => responderGuiaAction(id, tramos, precalificacion?.id)}
          />
        </div>
      )}

      {deElly.length > 0 && (
        <div role="status" className="flex items-start gap-3 rounded-card bg-marca-50 p-3 text-marca-700">
          <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0">
            <p className="text-label font-semibold">{t("elly.filled", { count: deElly.length })}</p>
            <p className="text-meta mt-1">{etiquetasElly.join(" · ")}</p>
          </div>
        </div>
      )}

      {recuperado && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-card bg-marca-50 p-3 text-marca-700">
          <Info aria-hidden className="size-4 shrink-0" />
          <p className="text-body min-w-0 flex-1">{t("draftRestored")}</p>
          <Button type="button" variant="ghost" size="sm" onClick={descartar} className="min-h-11 sm:min-h-0">
            <Trash2 aria-hidden />
            {t("discardDraft")}
          </Button>
        </div>
      )}

      <section aria-labelledby="paso-titulo" className="rounded-card border border-linea bg-card p-4 shadow-card sm:p-6">
        <h2 id="paso-titulo" className="text-section mb-1 font-semibold">
          {t(`steps.${actual.clave}`)}
        </h2>
        <p className="text-meta mb-5 text-tinta-2">{t(`stepHints.${actual.clave}`)}</p>

        {actual.clave === "review" ? (
          <ResumenFicha ficha={ficha} liceoNombre={liceoNombre} alEditar={irA} />
        ) : (
          <CamposPaso
            paso={paso}
            ficha={ficha}
            cambiar={cambiar}
            errores={errores}
            obligatorios={obligatorios}
            liceos={liceos}
            liceoFijo={precalificacion?.liceo ?? null}
          />
        )}
      </section>

      {(errorGeneral || errores.length > 0) && (
        <p role="alert" className="text-body flex items-start gap-2 rounded-control bg-tinta p-3 text-background">
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {errorGeneral ?? t("fixRequired")}
        </p>
      )}

      {/* En el celular la barra queda fija sobre las pestañas de abajo (h-16) y respeta la muesca. */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-linea bg-background/95 p-3 backdrop-blur-md md:static md:rounded-card md:border md:bg-card md:p-4 md:backdrop-blur-none">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <Button type="button" variant="outline" size="lg" onClick={() => irA(paso - 1)} disabled={paso === 0 || enviando} className="flex-1 sm:flex-none">
            <ArrowLeft aria-hidden />
            {t("back")}
          </Button>
          <span className="text-meta hidden flex-1 text-center tabular-nums sm:block">
            {t("stepOf", { n: paso + 1, total: PASOS_RECLUTAMIENTO.length })}
          </span>
          {paso < ULTIMO ? (
            <Button type="button" size="lg" onClick={siguiente} className="flex-1 sm:flex-none">
              {t("next")}
              <ArrowRight aria-hidden />
            </Button>
          ) : (
            <Button type="button" size="lg" onClick={guardar} cargando={enviando} className="flex-1 sm:flex-none">
              <Save aria-hidden />
              {t("saveBtn")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

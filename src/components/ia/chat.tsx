"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { AlertCircle, Info, Send, Sparkles } from "@/components/ui/icon";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { BotonLeer, BotonMicrofono, InterruptorModoVoz, type TextosVoz } from "@/components/ia/controles-voz";
import { PasosYTarjetas, type PasoVisible } from "@/components/ia/mensaje-ia";
import { TextoElly } from "@/components/ia/texto-elly";
import { useConversacion } from "@/components/ia/use-conversacion";
import { useDictado, useHabla, useModoVoz } from "@/components/ia/use-voz";
import { BotonConversar, VentanaConversacion } from "@/components/ia/ventana-conversacion";
import { AiOrb } from "@/components/ui/ai-orb";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { usePathname, useRouter } from "@/i18n/navigation";
import { errorDeRuta, type ErrorChat } from "@/lib/ia";
import { leerFlujo } from "@/lib/ia-eventos";
import { cn } from "@/lib/utils";

export type MensajeVisible = {
  id: string;
  /** `user` o `assistant`; el ámbito `system` no llega hasta aquí. */
  rol: string;
  contenido: string;
  /** Ya formateada en el servidor, para no cargar date-fns en el navegador. */
  hora: string;
};

/** La pregunta en curso y su respuesta a medio escribir. */
type EnVivo = {
  /** Último mensaje guardado cuando salió: si la lista ya trae otro, esto ya está en ella y sobra. */
  base: string | undefined;
  pregunta: string;
  texto: string;
  pasos: PasoVisible[];
  /** Se está leyendo en voz alta: al guardarse, su botón pasa al mensaje de la lista. */
  leida: boolean;
};

/**
 * Chat con el asistente en página completa, el mismo para el estudiante y para el equipo.
 *
 * Habla con `/api/ia/chat`, la ruta de la ventanita: el agente, los permisos y los límites los decide el servidor con la
 * sesión, y la respuesta aparece mientras se escribe. Aquí solo se consulta (`modo: "consultas"`); las acciones con su
 * tarjeta de aprobación siguen en la ventanita.
 *
 * El historial es el que devuelve el servidor. La pregunta se pinta mientras Elly contesta y, si falla antes de guardarse
 * (evento `guardada`), vuelve al campo: dejarla en la lista haría creer que sí.
 */
export function ChatIA({
  mensajes,
  maximo,
  conversacionId = null,
  nuevaConversacion = false,
  sugerencias = [],
  textos,
  idioma = "es",
  voz,
}: {
  mensajes: readonly MensajeVisible[];
  /** Tope de caracteres, calculado en el servidor. */
  maximo: number;
  conversacionId?: string | null;
  nuevaConversacion?: boolean;
  /**
   * Preguntas de ejemplo. Rellenan el campo, no envían.
   *
   * Enviar al pulsar habría sido un clic menos y una pregunta a la API por cada
   * roce accidental. Además, casi ninguna sugerencia se manda tal cual: se usa
   * de arranque y se remata a mano.
   */
  sugerencias?: readonly string[];
  /** Idioma de la persona: el de la voz que habla y el del dictado. */
  idioma?: "es" | "en";
  /** Textos de los controles de voz; sin ellos, el chat no ofrece voz. */
  voz?: TextosVoz;
  textos: {
    placeholder: string;
    enviar: string;
    pensando: string;
    vacio: string;
    errorVacia: string;
    errorLarga: string;
    errorLimite: string;
    errorCuota: string;
    errorSinFicha: string;
    errorSinPermiso: string;
    errorSinClave: string;
    errorRechazada: string;
    errorEntrada: string;
    error: string;
  };
}) {
  const router = useRouter();
  const ruta = usePathname();
  const [respondiendo, setRespondiendo] = useState(false);
  const [actualizando, actualizar] = useTransition();
  const [error, setError] = useState<ErrorChat | null>(null);
  const [vivo, setVivo] = useState<EnVivo | null>(null);
  // Hasta que la lista llega no se admite otra pregunta: en un chat nuevo aún no se sabría a cuál pertenece.
  const enviando = respondiendo || actualizando;
  const ocupadoRef = useRef(false);
  const ultimoId = mensajes.at(-1)?.id;

  const reducido = useReducedMotion() ?? false;
  const formulario = useRef<HTMLFormElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const abierta = useRef({ montado: true, conversacionId, ultimoId });
  const finalDeLista = useRef<HTMLDivElement>(null);
  const campoId = useId();

  // Voz: dictar (navegador) y hablar (la de Elly o la del navegador; ver `use-voz.ts`).
  const habla = useHabla(idioma);
  const [modoVoz, setModoVoz] = useModoVoz();
  const [idLeyendo, setIdLeyendo] = useState<string | null>(null);
  const modoVozRef = useRef(modoVoz);
  const dictado = useDictado({
    idioma,
    alParcial: (texto) => {
      if (campo.current) campo.current.value = texto;
    },
    alFinal: (texto) => {
      // Lo dictado queda en el campo para revisarlo antes de enviar.
      if (campo.current) campo.current.value = texto;
    },
  });

  /** Manda la pregunta y pinta la respuesta según llega. */
  const preguntar = async (escrito: string) => {
    const pregunta = escrito.trim();

    if (ocupadoRef.current || enviando) return;
    if (!pregunta) return setError("vacia");

    ocupadoRef.current = true;
    dictado.detener();
    setError(null);
    setRespondiendo(true);
    if (campo.current) campo.current.value = "";

    const enCurso: EnVivo = { base: ultimoId, pregunta, texto: "", pasos: [], leida: false };
    const pintar = () => setVivo({ ...enCurso, pasos: [...enCurso.pasos] });
    // Con la voz activa, Elly empieza a hablar con la primera frase y no al final.
    let lectura: ReturnType<typeof habla.hablarEnFlujo> | null = null;
    let fallo: ErrorChat | null = null;
    let terminada = false;
    let nueva: string | null = null;
    // La pregunta se guarda antes de contestar: si falla después, está en la lista y no vuelve al campo.
    let enHistorial = false;

    pintar();

    try {
      const respuesta = await fetch("/api/ia/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contenido: pregunta, ruta: window.location.pathname, modo: "consultas", conversacionId, nuevaConversacion }),
      });

      if (!respuesta.ok) {
        fallo = errorDeRuta(((await respuesta.json().catch(() => null)) as { error?: string } | null)?.error);
      } else {
        if (modoVozRef.current || conversacion.activaRef.current) {
          lectura = habla.hablarEnFlujo();
          enCurso.leida = true;
          setIdLeyendo(null);
        }

        await leerFlujo(respuesta, (evento) => {
          if (evento.t === "delta") {
            enCurso.texto += evento.texto;
            lectura?.agregar(enCurso.texto);
          } else if (evento.t === "paso") {
            const paso = { id: evento.id, herramienta: evento.herramienta, estado: evento.estado, resumen: evento.resumen };
            const i = enCurso.pasos.findIndex((x) => x.id === evento.id);

            if (i >= 0) enCurso.pasos[i] = paso;
            else enCurso.pasos.push(paso);
          } else if (evento.t === "fin") {
            terminada = true;
            enCurso.texto = evento.texto || enCurso.texto;
            nueva = evento.conversacionId ?? nueva;
          } else if (evento.t === "guardada") {
            nueva = evento.conversacionId;
            enHistorial = true;
          } else if (evento.t === "error") {
            fallo = errorDeRuta(evento.codigo);
          } else return;

          pintar();
        });

        // Un flujo que se corta sin su «fin» no llegó entero, aunque haya texto.
        if (!terminada) fallo ??= "error";
      }
    } catch {
      fallo = "error";
    }

    if (fallo) {
      if (enCurso.leida) habla.parar();
      setError(fallo);
      if (!enHistorial) {
        setVivo(null);
        if (campo.current && !campo.current.value) campo.current.value = pregunta;
      }
    } else {
      lectura?.cerrar(enCurso.texto);
    }

    if (!fallo || enHistorial) {
      // Quien se fue de la pantalla o abrió otro chat mientras tanto no se mueve de donde está.
      const aqui = abierta.current;

      if (aqui.montado) {
        const seguia = aqui.conversacionId === conversacionId && aqui.ultimoId === enCurso.base;

        actualizar(() => (nueva && seguia && nueva !== conversacionId ? router.replace(`${ruta}?chat=${nueva}`) : router.refresh()));
      }
    }

    ocupadoRef.current = false;
    setRespondiendo(false);
  };

  // Conversación por voz: la pregunta dicha sale por el MISMO camino (con su conversación) que la escrita.
  const conversacion = useConversacion({
    idioma,
    habla,
    ocupado: enviando,
    enviar: (texto) => void preguntar(texto),
  });

  useEffect(() => {
    modoVozRef.current = modoVoz;
    abierta.current = { montado: true, conversacionId, ultimoId };
  });

  useEffect(
    () => () => {
      abierta.current.montado = false;
    },
    [],
  );

  // La lista ya trae la respuesta: la copia en vivo sobra, y el botón de lectura pasa al mensaje guardado.
  if (vivo && !respondiendo && vivo.base !== ultimoId) {
    if (vivo.leida && ultimoId) setIdLeyendo(ultimoId);
    setVivo(null);
  }

  const vivoVisible = vivo && vivo.base === ultimoId ? vivo : null;

  const alternarLectura = (item: MensajeVisible) => {
    if (habla.hablando && idLeyendo === item.id) {
      habla.parar();
      setIdLeyendo(null);

      return;
    }

    dictado.detener();
    habla.hablar(item.contenido);
    setIdLeyendo(item.id);
  };

  const alternarMicrofono = () => {
    if (dictado.escuchando) {
      dictado.detener();

      return;
    }

    // Se calla la lectura: si no, el micrófono oiría a Elly.
    habla.parar();
    setIdLeyendo(null);
    dictado.iniciar();
  };

  // La conversación crece hacia abajo: tras cada cambio se baja al último
  // mensaje, que es lo que la persona acaba de pedir leer.
  useEffect(() => {
    finalDeLista.current?.scrollIntoView({ block: "end" });
  }, [mensajes.length, respondiendo]);

  // Mientras se escribe se acompaña el texto, salvo que la persona haya subido a releer algo.
  const largoVivo = vivoVisible?.texto.length ?? 0;

  useEffect(() => {
    const final = finalDeLista.current;

    if (largoVivo > 0 && final && final.getBoundingClientRect().top < window.innerHeight + 160) final.scrollIntoView({ block: "end" });
  }, [largoVivo]);

  const mensaje = error && {
    vacia: textos.errorVacia,
    larga: textos.errorLarga,
    limite: textos.errorLimite,
    cuota: textos.errorCuota,
    sin_expediente: textos.errorSinFicha,
    sin_permiso: textos.errorSinPermiso,
    sin_clave: textos.errorSinClave,
    rechazada: textos.errorRechazada,
    entrada_invalida: textos.errorEntrada,
    error: textos.error,
  }[error];

  const esLimite = error === "limite" || error === "cuota";

  return (
    <div className="flex flex-col gap-4">
      <div className="min-h-70 space-y-3">
        {mensajes.length === 0 && !vivoVisible && (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <AiOrb estado="idle" tamano="lg" continuo />
            <p className="texto-titulo-tarjeta text-tinta mt-4">{textos.vacio}</p>
          </div>
        )}

        {mensajes.map((item) => {
          const mio = item.rol === "user";

          return (
            <motion.div
              key={item.id}
              initial={reducido ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className={cn("flex", mio ? "justify-end" : "justify-start")}
            >
              {/* Lo mío en tinta y lo del asistente en gris, como en
                  cualquier mensajería: el acento se queda para el botón. */}
              <div
                className={cn(
                  "max-w-[80%] min-w-0 rounded-card px-4 py-2.5",
                  mio ? "bg-primary text-primary-foreground" : "bg-muted text-tinta",
                )}
              >
                {mio ? (
                  <p className="text-[15px] break-words whitespace-pre-wrap">{item.contenido}</p>
                ) : (
                  <div className="text-[15px] break-words">
                    <TextoElly texto={item.contenido} />
                  </div>
                )}
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className={cn("text-xs", mio ? "text-primary-foreground" : "text-tinta-3")}>
                    {item.hora}
                  </p>
                  {!mio && voz && habla.soporta && item.contenido && (
                    <BotonLeer
                      hablando={habla.hablando && idLeyendo === item.id}
                      alPulsar={() => alternarLectura(item)}
                      textos={voz}
                    />
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}

        {vivoVisible && (
          <>
            <div className="flex justify-end">
              <p className="max-w-[80%] min-w-0 rounded-card bg-primary px-4 py-2.5 text-[15px] break-words whitespace-pre-wrap text-primary-foreground">
                {vivoVisible.pregunta}
              </p>
            </div>
            {(vivoVisible.texto || vivoVisible.pasos.length > 0) && (
              // `aria-busy`: el lector de pantalla espera al final en vez de leer cada trozo.
              <div aria-live="polite" aria-busy={respondiendo} className="flex justify-start">
                <div className="max-w-[80%] min-w-0 rounded-card bg-muted px-4 py-2.5 text-[15px] break-words text-tinta">
                  {vivoVisible.texto && <TextoElly texto={vivoVisible.texto} />}
                  <PasosYTarjetas pasos={vivoVisible.pasos} />
                </div>
              </div>
            )}
          </>
        )}

        <AnimatePresence>
          {respondiendo && !vivoVisible?.texto && (
            <motion.div
              key="pensando"
              initial={reducido ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-3"
            >
              <AiOrb estado="thinking" tamano="md" continuo />
              <p role="status" className="text-tinta-2 text-sm">
                {textos.pensando}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={finalDeLista} />
      </div>

      {/* El límite por hora es un aviso, no un fallo: azul claro con `Info`.
          Lo demás es un error y va en tinta con `AlertCircle` — nunca rojo
          (docs/09-sistema-visual.md §5). */}
      {mensaje && (
        <p
          role="alert"
          className={cn(
            "flex items-start gap-2 rounded-control px-4 py-3 text-sm font-medium",
            esLimite
              ? "bg-marca-50 text-marca-700"
              : "bg-tinta text-background",
          )}
        >
          {esLimite ? (
            <Info className="mt-0.5 size-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
          )}
          {mensaje}
        </p>
      )}

      <form
        ref={formulario}
        onSubmit={(e) => {
          e.preventDefault();
          void preguntar(campo.current?.value ?? "");
        }}
        className="space-y-2"
      >
        {sugerencias.length > 0 && mensajes.length === 0 && !vivoVisible && (
          <div className="flex flex-wrap gap-2">
            {sugerencias.map((sugerencia) => (
              <button
                key={sugerencia}
                type="button"
                onClick={() => {
                  if (!campo.current) return;

                  campo.current.value = sugerencia;
                  campo.current.focus();
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-linea-fuerte px-4 text-left text-sm text-tinta-2 outline-none transition-all duration-150 hover:border-tinta hover:text-tinta focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
              >
                <Sparkles className="size-4 shrink-0" />
                {sugerencia}
              </button>
            ))}
          </div>
        )}

        <label htmlFor={campoId} className="sr-only">
          {textos.placeholder}
        </label>
        <Textarea
          id={campoId}
          ref={campo}
          name="pregunta"
          rows={2}
          maxLength={maximo}
          required
          placeholder={textos.placeholder}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              e.preventDefault();
              formulario.current?.requestSubmit();
            }
          }}
          className="max-h-40 min-h-20"
        />

        {voz && dictado.error && (
          <p role="status" className="text-sm font-medium">
            {dictado.error === "permiso" ? voz.permiso : dictado.error === "sin_voz" ? voz.sinVoz : voz.noSoportada}
          </p>
        )}

        <div className="flex items-center justify-end gap-1">
          {voz && (
            <>
              <BotonMicrofono
                escuchando={dictado.escuchando}
                soporta={dictado.soporta}
                alPulsar={alternarMicrofono}
                textos={voz}
              />
              {habla.soporta && <InterruptorModoVoz activo={modoVoz} alCambiar={setModoVoz} textos={voz} />}
              {conversacion.soporta && <BotonConversar alPulsar={conversacion.empezar} />}
            </>
          )}
          <Button
            type="submit"
            cargando={enviando}
            className="w-full sm:w-auto"
          >
            {!enviando && <Send />}
            {enviando ? textos.pensando : textos.enviar}
          </Button>
        </div>
      </form>

      {voz && (
        <VentanaConversacion
          abierta={conversacion.activa}
          fase={conversacion.fase}
          oido={conversacion.oido}
          respuesta={vivoVisible ? vivoVisible.texto : mensajes.findLast((m) => m.rol === "assistant")?.contenido ?? ""}
          aviso={mensaje ? mensaje : conversacion.error === "permiso" ? voz.permiso : conversacion.error === "sin_voz" ? voz.sinVoz : null}
          alMicrofono={conversacion.microfono}
          alTerminar={conversacion.terminar}
        />
      )}
    </div>
  );
}

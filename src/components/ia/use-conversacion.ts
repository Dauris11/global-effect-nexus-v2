"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useDictado, type useHabla } from "@/components/ia/use-voz";

export type FaseConversacion = "escuchando" | "pensando" | "hablando" | "espera";

/**
 * El ciclo de la conversación por voz con Elly, el mismo en el widget y en el chat de pantalla completa:
 * escuchar → al callar, enviar → Elly contesta en voz alta (quien usa el hook lee la respuesta si `activaRef`
 * está encendida) → al terminar de hablar, volver a escuchar. Lleva su PROPIO dictado: el del campo de texto
 * deja lo dictado para revisarlo, este lo envía solo.
 */
export function useConversacion({
  idioma,
  habla,
  ocupado,
  enviar,
}: {
  idioma: "es" | "en";
  habla: ReturnType<typeof useHabla>;
  /** Elly está respondiendo (la pregunta salió y aún no llega la respuesta). */
  ocupado: boolean;
  enviar: (texto: string) => void;
}) {
  const [activa, setActiva] = useState(false);
  // Por referencia: quien lee la respuesta en voz alta lo consulta cuando ella llega, no cuando se pidió.
  const activaRef = useRef(false);
  const [oido, setOido] = useState("");
  const enviarRef = useRef(enviar);

  useEffect(() => {
    enviarRef.current = enviar;
  });

  const dictado = useDictado({
    idioma,
    alParcial: setOido,
    alFinal: (texto) => {
      setOido(texto);
      enviarRef.current(texto);
    },
  });

  // Cuando Elly termina de hablar, el micrófono se vuelve a abrir solo (manos libres).
  const hablabaRef = useRef(false);
  const { iniciar, detener, escuchando } = dictado;

  // Con la lectura en flujo Elly puede terminar de hablar mientras la respuesta aún se cierra
  // (`ocupado`): el «terminó» queda pendiente y el micrófono se abre cuando todo acaba.
  const pendienteRef = useRef(false);

  useEffect(() => {
    if (hablabaRef.current && !habla.hablando) pendienteRef.current = true;
    // Escuchando de nuevo (p. ej. tras interrumpir a Elly), no queda nada pendiente.
    if (escuchando) pendienteRef.current = false;

    hablabaRef.current = habla.hablando;
    if (pendienteRef.current && !habla.hablando && activaRef.current && !ocupado && !escuchando) {
      pendienteRef.current = false;
      // La frase anterior se borra al reabrir el micrófono.
      setOido("");
      iniciar();
    }
  }, [habla.hablando, ocupado, escuchando, iniciar]);

  const empezar = useCallback(() => {
    activaRef.current = true;
    pendienteRef.current = false;
    setActiva(true);
    setOido("");
    habla.parar();
    iniciar();
  }, [habla, iniciar]);

  const terminar = useCallback(() => {
    activaRef.current = false;
    pendienteRef.current = false;
    setActiva(false);
    detener();
    habla.parar();
  }, [habla, detener]);

  /** El botón grande: interrumpe a Elly, da por terminada la frase o vuelve a escuchar. */
  const microfono = useCallback(() => {
    if (habla.hablando) {
      // Se interrumpe a mano y el micrófono se abre aquí mismo: no queda un «terminó» pendiente.
      pendienteRef.current = false;
      habla.parar();
      setOido("");
      iniciar();
    } else if (escuchando) {
      detener();
    } else if (!ocupado) {
      setOido("");
      iniciar();
    }
  }, [habla, escuchando, ocupado, iniciar, detener]);

  // Hablando va antes que pensando: con la lectura en flujo Elly habla mientras la respuesta sigue llegando.
  const fase: FaseConversacion = escuchando ? "escuchando" : habla.hablando ? "hablando" : ocupado ? "pensando" : "espera";

  return {
    activa,
    activaRef,
    oido,
    fase,
    error: dictado.error,
    soporta: dictado.soporta && habla.soporta,
    empezar,
    terminar,
    microfono,
  };
}

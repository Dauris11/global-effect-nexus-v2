"use client";

import { useEffect, useRef } from "react";

import { useTranscripcion } from "@/components/ia/use-voz";

/**
 * Elly toma notas: este navegador transcribe SOLO el micrófono de esta persona, y manda cada frase al servidor. Así se
 * sabe quién dijo qué. Con el micrófono silenciado se deja de escuchar: el reconocimiento del navegador no respeta el
 * silencio de la llamada por su cuenta.
 */
export function useNotas({ reunionId, idioma, activas, micro, pista, alDecir }: { reunionId: string; idioma: "es" | "en"; activas: boolean; micro: boolean; pista: () => MediaStreamTrack | null; alDecir: (frase: string) => void }) {
  const { soporta, escuchando, texto, parcial, error, iniciar, pausar } = useTranscripcion(idioma, pista);
  const oye = activas && micro;
  const enviado = useRef(0);
  const cola = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    if (!oye) return;
    // Fuera del efecto: `iniciar` cambia estado, y así también espera a que la pista nueva esté lista.
    const arranque = setTimeout(iniciar, 0);

    return () => {
      clearTimeout(arranque);
      pausar();
    };
  }, [oye, iniciar, pausar]);

  // El texto solo crece: lo nuevo desde el último envío es la frase que se acaba de decir. En orden, una tras otra.
  useEffect(() => {
    const frase = texto.slice(enviado.current).trim();

    enviado.current = texto.length;
    if (!frase) return;
    alDecir(frase);
    const mandar = async () => {
      for (let intento = 0; intento < 3; intento++) {
        const r = await fetch(`/api/reuniones/${reunionId}/frases`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: frase }) }).catch(() => null);

        // Un 4xx no se arregla repitiendo (notas apagadas); un corte de red sí.
        if (r && r.status < 500) return;
        await new Promise((listo) => setTimeout(listo, 1500 * (intento + 1)));
      }
    };

    cola.current = cola.current.then(mandar);
  }, [texto, alDecir, reunionId]);

  return { soporta, escuchando, parcial, error };
}

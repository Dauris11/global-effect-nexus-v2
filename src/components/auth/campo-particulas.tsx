"use client";

import { useEffect, useRef } from "react";

/**
 * Fondo del acceso: un campo de trazos cortos que flotan y, cerca del puntero, se apartan, crecen y
 * giran hacia él (la idea del sitio de Antigravity, con los colores de la marca).
 *
 * Es un `<canvas>` y no cientos de nodos del DOM: con 300-500 trazos animados a 60 fps, mover elementos
 * con CSS obligaría al navegador a recalcular estilos en cada cuadro.
 *
 * Reglas:
 *  - Colores desde los tokens (`--color-marca-500`, `--color-marca-300`, `--color-tinta-3`), leídos al
 *    montar: si la persona eligió el acento negro, el campo también lo es.
 *  - «Reducir movimiento»: se pinta una sola vez, quieto, y el puntero no lo mueve.
 *  - Se detiene con la pestaña oculta. Es decorativo (`aria-hidden`) y no recibe clics: el formulario
 *    de encima sigue siendo lo único interactivo.
 */

type Trazo = {
  /** Posición de reposo. */
  bx: number;
  by: number;
  /** Posición y giro actuales (se acercan al objetivo con un muelle). */
  x: number;
  y: number;
  angulo: number;
  escala: number;
  largo: number;
  color: number;
  fase: number;
  velocidad: number;
};

const RADIO = 230;
const EMPUJE = 34;
const DENSIDAD = 3400; // px² por trazo

function colorDe(variable: string, respaldo: string): string {
  const valor = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();

  return valor || respaldo;
}

export function CampoParticulas({ className }: { className?: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = lienzo.current;
    const ctx = canvas?.getContext("2d");

    if (!canvas || !ctx) return;

    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const colores = [
      colorDe("--color-marca-500", "rgb(32 150 186)"),
      colorDe("--color-marca-300", "rgb(95 184 212)"),
      colorDe("--color-tinta-3", "rgb(140 145 150)"),
    ];
    let trazos: Trazo[] = [];
    let ancho = 0;
    let alto = 0;
    let puntero: { x: number; y: number } | null = null;
    let cuadro = 0;

    const sembrar = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      ancho = rect.width;
      alto = rect.height;
      canvas.width = Math.round(ancho * dpr);
      canvas.height = Math.round(alto * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cantidad = Math.min(520, Math.round((ancho * alto) / DENSIDAD));

      // Rejilla con desorden: cubre parejo sin verse como cuadrícula.
      const columnas = Math.max(1, Math.round(Math.sqrt((cantidad * ancho) / Math.max(alto, 1))));
      const filas = Math.max(1, Math.ceil(cantidad / columnas));
      const paso = { x: ancho / columnas, y: alto / filas };

      trazos = Array.from({ length: columnas * filas }, (_, i) => {
        const bx = ((i % columnas) + 0.5 + (Math.random() - 0.5) * 0.9) * paso.x;
        const by = (Math.floor(i / columnas) + 0.5 + (Math.random() - 0.5) * 0.9) * paso.y;
        // Mayoría gris y turquesa claro; el turquesa fuerte, de acento.
        const r = Math.random();

        return {
          bx,
          by,
          x: bx,
          y: by,
          angulo: Math.random() * Math.PI,
          escala: 1,
          largo: 3 + Math.random() * 5,
          color: r < 0.18 ? 0 : r < 0.55 ? 1 : 2,
          fase: Math.random() * Math.PI * 2,
          velocidad: 0.4 + Math.random() * 0.6,
        };
      });
    };

    const pintar = (tiempo: number) => {
      ctx.clearRect(0, 0, ancho, alto);
      ctx.lineCap = "round";

      const t = tiempo / 1000;

      for (const p of trazos) {
        // Deriva lenta en reposo, cada trazo con su ritmo.
        let ox = quieto ? 0 : Math.sin(t * p.velocidad + p.fase) * 4;
        let oy = quieto ? 0 : Math.cos(t * p.velocidad * 0.8 + p.fase) * 4;
        let anguloObjetivo = p.angulo;
        let escalaObjetivo = 1;
        // Claro alrededor del centro, donde está el formulario: en reposo los trazos se apagan ahí para
        // no competir con el texto; el puntero los vuelve a encender.
        const cercania = Math.hypot(p.bx - ancho / 2, p.by - alto / 2) / (Math.min(ancho, alto) * 0.42);
        let alfa = 0.32 * Math.min(1, Math.max(0.12, cercania * cercania));

        if (puntero && !quieto) {
          const dx = p.bx - puntero.x;
          const dy = p.by - puntero.y;
          const d = Math.hypot(dx, dy);

          if (d < RADIO) {
            const fuerza = (1 - d / RADIO) ** 2;

            ox += (dx / (d || 1)) * EMPUJE * fuerza;
            oy += (dy / (d || 1)) * EMPUJE * fuerza;
            // Apuntan al cursor, como limaduras hacia un imán.
            anguloObjetivo = Math.atan2(dy, dx);
            escalaObjetivo = 1 + fuerza * 2.6;
            alfa = Math.max(alfa, 0.25 + fuerza * 0.7);
          }
        }

        p.x += (p.bx + ox - p.x) * 0.12;
        p.y += (p.by + oy - p.y) * 0.12;
        p.escala += (escalaObjetivo - p.escala) * 0.12;

        // El giro toma el camino corto (un trazo vale lo mismo girado 180°).
        let delta = anguloObjetivo - p.angulo;

        delta = Math.atan2(Math.sin(delta * 2), Math.cos(delta * 2)) / 2;
        p.angulo += delta * 0.12;

        const medio = (p.largo * p.escala) / 2;
        const cx = Math.cos(p.angulo) * medio;
        const cy = Math.sin(p.angulo) * medio;

        ctx.globalAlpha = alfa;
        ctx.strokeStyle = colores[p.color];
        ctx.lineWidth = 1.6 + (p.escala - 1) * 0.6;
        ctx.beginPath();
        ctx.moveTo(p.x - cx, p.y - cy);
        ctx.lineTo(p.x + cx, p.y + cy);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
    };

    const bucle = (tiempo: number) => {
      pintar(tiempo);
      cuadro = requestAnimationFrame(bucle);
    };

    const alMover = (evento: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = evento.clientX - rect.left;
      const y = evento.clientY - rect.top;

      puntero = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height ? { x, y } : null;
    };
    const alSalir = () => {
      puntero = null;
    };
    const alCambiarPestana = () => {
      cancelAnimationFrame(cuadro);
      if (!document.hidden && !quieto) cuadro = requestAnimationFrame(bucle);
    };

    sembrar();

    const observador = new ResizeObserver(() => {
      sembrar();
      if (quieto) pintar(0);
    });

    observador.observe(canvas);

    if (quieto) {
      pintar(0);
    } else {
      cuadro = requestAnimationFrame(bucle);
      window.addEventListener("pointermove", alMover, { passive: true });
      document.documentElement.addEventListener("pointerleave", alSalir);
      document.addEventListener("visibilitychange", alCambiarPestana);
    }

    return () => {
      cancelAnimationFrame(cuadro);
      observador.disconnect();
      window.removeEventListener("pointermove", alMover);
      document.documentElement.removeEventListener("pointerleave", alSalir);
      document.removeEventListener("visibilitychange", alCambiarPestana);
    };
  }, []);

  return <canvas ref={lienzo} aria-hidden className={className ?? "pointer-events-none absolute inset-0 size-full"} />;
}

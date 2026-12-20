"use client";

import { Suspense, use, type ReactNode } from "react";

/** Números de los distintivos del menú: lo vencido de Inicio y las solicitudes que me tocan. */
export type Insignias = { vencidos?: number; solicitudes?: number };

/**
 * Pinta un dato que el servidor manda como promesa, sin frenar lo que lo rodea.
 *
 * El armazón (menú, barra, página) no espera a los contadores ni a la campana: el layout los manda sin
 * `await` y cada distintivo los lee aquí, dentro de su propio `Suspense`, justo donde se dibuja. Mientras
 * llegan se ve `fallback` (por defecto nada: el distintivo simplemente aún no está, sin mover el resto).
 *
 * La promesa debe venir tal cual del servidor y no derivarse en el cliente (`promesa.then(...)` en un render
 * crea una promesa nueva cada vez y `use` volvería a suspender sin fin): por eso se pasa entera y `children`
 * escoge lo que necesita.
 */
export function Diferido<T>({
  promesa,
  fallback = null,
  children,
}: {
  promesa: Promise<T>;
  fallback?: ReactNode;
  children: (valor: T) => ReactNode;
}) {
  return (
    <Suspense fallback={fallback}>
      <Leer promesa={promesa}>{children}</Leer>
    </Suspense>
  );
}

function Leer<T>({ promesa, children }: { promesa: Promise<T>; children: (valor: T) => ReactNode }) {
  return children(use(promesa));
}

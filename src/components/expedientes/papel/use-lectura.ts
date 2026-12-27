"use client";

import { useEffect, useRef, useState } from "react";

const LECTURAS_A_LA_VEZ = 2;

/**
 * Lee con la IA, de dos en dos, los expedientes en papel pendientes mientras haya una pantalla del papel abierta: la cola
 * o la revisión de otro. Si se cierran, siguen en la cola y se retoman al volver.
 * `base` es la ruta de otra cola que se lea igual (la precalificación de Habitudes).
 */
export function useLectura(pendientes: readonly string[], alTerminar?: () => void, base = "/api/expedientes/papel") {
  const [leyendo, setLeyendo] = useState<ReadonlySet<string>>(new Set());
  const [fallidos, setFallidos] = useState<ReadonlySet<string>>(new Set());
  // Lo ya pedido en esta visita: un fallo no se reintenta en bucle (cada intento cuesta).
  const pedidos = useRef(new Set<string>());

  const leer = async (id: string) => {
    pedidos.current.add(id);
    setLeyendo((s) => new Set(s).add(id));
    setFallidos((s) => new Set([...s].filter((x) => x !== id)));
    const bien = await fetch(`${base}/${id}/leer`, { method: "POST" })
      .then((r) => r.ok)
      .catch(() => false);

    if (!bien) setFallidos((s) => new Set(s).add(id));
    setLeyendo((s) => new Set([...s].filter((x) => x !== id)));
    alTerminar?.();
  };

  useEffect(() => {
    const espera = window.setTimeout(
      () =>
        pendientes
          .filter((id) => !pedidos.current.has(id))
          .slice(0, Math.max(0, LECTURAS_A_LA_VEZ - leyendo.size))
          .forEach((id) => void leer(id)),
      0,
    );

    return () => window.clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `leer` no cambia lo que hace; solo mandan la cola y los huecos
  }, [pendientes, leyendo]);

  return { leyendo, fallidos, leer };
}

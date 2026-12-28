"use client";

import { useCallback, useEffect, useState } from "react";

export type Ubicacion = { estado: "buscando" } | { estado: "lista"; lat: number; lng: number } | { estado: "sin_permiso" };

/** Pide la posición sola al abrir la pantalla (el profesor no tiene que acordarse) y deja volver a pedirla. */
export function useUbicacion(activa = true) {
  const [ubicacion, setUbicacion] = useState<Ubicacion>({ estado: "buscando" });

  const pedir = useCallback(() => {
    if (!("geolocation" in navigator)) return queueMicrotask(() => setUbicacion({ estado: "sin_permiso" }));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setUbicacion({ estado: "lista", lat: coords.latitude, lng: coords.longitude }),
      () => setUbicacion({ estado: "sin_permiso" }),
      // Sin caché: una posición de hace un rato es justo lo que no sirve para decir dónde está ahora.
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }, []);

  useEffect(() => {
    if (activa) pedir();
  }, [activa, pedir]);

  const reintentar = () => {
    setUbicacion({ estado: "buscando" });
    pedir();
  };

  return { ubicacion, reintentar };
}

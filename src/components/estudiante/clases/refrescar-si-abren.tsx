"use client";

import { useEffect } from "react";

import { useRouter } from "@/i18n/navigation";

/** El día de la clase, quien espera con la pantalla abierta ve la entrada en cuanto el docente la abre, sin recargar. */
export function RefrescarSiAbren({ activo }: { activo: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!activo) return;
    const reloj = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 45_000);

    return () => clearInterval(reloj);
  }, [activo, router]);

  return null;
}

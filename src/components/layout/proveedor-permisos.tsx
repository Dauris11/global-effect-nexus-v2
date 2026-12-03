"use client";

import { createContext, useContext, useMemo } from "react";

import type { Permiso, Rol } from "@/lib/rbac";

/**
 * Lo que la persona puede hacer, ya resuelto (rol + habilitaciones personales).
 *
 * El servidor lo lee una vez en el layout del portal y lo reparte por contexto:
 * la barra lateral, las pestañas del móvil, el buscador de comandos y la barra
 * superior derivan el menú del mismo conjunto, para que lo que no se puede abrir
 * desaparezca de todos los sitios a la vez y no de la mitad.
 */
const ContextoPermisos = createContext<ReadonlySet<Permiso> | undefined>(undefined);
const ContextoRol = createContext<Rol | undefined>(undefined);
const ContextoOcultas = createContext<ReadonlySet<string> | undefined>(undefined);

export function ProveedorPermisos({
  permisos,
  rol,
  ocultas = [],
  children,
}: {
  permisos: readonly Permiso[];
  /** Rutas del menú que hoy no aplican (ver `Contexto` en `nav-modulos.ts`). */
  ocultas?: readonly string[];
  /** Rol efectivo (el de «Ver como» si lo hay): las pestañas de cada módulo dependen de él. */
  rol: Rol;
  children: React.ReactNode;
}) {
  // Un `Set` nuevo en cada render haría repintar a todos los consumidores.
  const conjunto = useMemo(() => new Set(permisos), [permisos]);
  const claveOcultas = ocultas.join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- la lista llega nueva en cada render; manda su contenido
  const rutasOcultas = useMemo(() => new Set(ocultas), [claveOcultas]);

  return (
    <ContextoRol.Provider value={rol}>
      <ContextoOcultas.Provider value={rutasOcultas}>
        <ContextoPermisos.Provider value={conjunto}>{children}</ContextoPermisos.Provider>
      </ContextoOcultas.Provider>
    </ContextoRol.Provider>
  );
}

export function usePermisos(): ReadonlySet<Permiso> | undefined {
  return useContext(ContextoPermisos);
}

export function useRol(): Rol | undefined {
  return useContext(ContextoRol);
}

export function useRutasOcultas(): ReadonlySet<string> | undefined {
  return useContext(ContextoOcultas);
}

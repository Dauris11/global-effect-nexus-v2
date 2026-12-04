"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { FormularioAccion } from "@/components/acciones/formulario-accion";
import { useVistaRapida } from "@/components/acciones/vista-rapida";
import { usePermisos, useRol } from "@/components/layout/proveedor-permisos";
import { Button } from "@/components/ui/button";
import { ICONOS_DE_ACCION } from "@/lib/acciones/iconos-de-accion";
import { ACCIONES, accionesDe, type AccionEntidad } from "@/lib/acciones/registro";
import type { PrioridadItem } from "@/lib/prioridades/types";
import { tienePermiso, type Permiso } from "@/lib/rbac";
import type { VistaRapida } from "@/server/vista-rapida/acciones";
import { refrescarMisPrioridades } from "@/server/prioridades/acciones";

/**
 * El botón de un ítem de Inicio que se resuelve con una acción del registro (ronda 4): abre el MISMO panel que
 * la vista rápida y el detalle de la entidad, sin salir de Inicio. Si al cargar la entidad resulta que la
 * persona no puede hacerla (permiso o estado), abre la vista rápida para que vea por qué.
 */
export function AccionRegistroPrioridad({ item, etiqueta, alTerminar }: { item: PrioridadItem; etiqueta: string; alTerminar: (mensaje: string) => void }) {
  const contexto = useVistaRapida();
  const permisos = usePermisos();
  const rol = useRol();
  const router = useRouter();
  const [abierta, setAbierta] = useState<{ accion: AccionEntidad; vista: VistaRapida } | null>(null);
  const [cargando, setCargando] = useState(false);
  const entidad = item.entidad;

  if (!entidad || !item.accionRegistro) return null;

  const Icono = ICONOS_DE_ACCION[ACCIONES.find((a) => a.id === item.accionRegistro)?.icono ?? "abrirCompleto"];

  const abrir = async () => {
    if (!contexto) return;
    setCargando(true);
    const vista = await contexto.cargar(entidad.tipo, entidad.id);
    setCargando(false);

    const puede = (permiso: Permiso) => (permisos ? permisos.has(permiso) : rol ? tienePermiso(rol, permiso) : false);
    const accion = vista ? accionesDe(entidad.tipo, puede, vista.contexto).find((a) => a.id === item.accionRegistro) : undefined;

    if (vista && accion) setAbierta({ accion, vista });
    else contexto.abrir(entidad.tipo, entidad.id);
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => void abrir()} disabled={cargando}>
        <Icono aria-hidden />
        {etiqueta}
      </Button>

      {abierta && (
        <FormularioAccion
          accion={abierta.accion}
          vista={abierta.vista}
          onOpenChange={(abiertoPanel) => !abiertoPanel && setAbierta(null)}
          alTerminar={() => {
            setAbierta(null);
            contexto?.invalidar(entidad.tipo, entidad.id);
            alTerminar(item.titulo);
            void refrescarMisPrioridades().then(() => router.refresh());
          }}
        />
      )}
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { FormularioAccion } from "@/components/acciones/formulario-accion";
import { useVistaRapida } from "@/components/acciones/vista-rapida";
import { useToast } from "@/components/app/toaster";
import { usePermisos, useRol } from "@/components/layout/proveedor-permisos";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { TipoEntidad } from "@/lib/acciones/entidades";
import { ICONOS_DE_ACCION } from "@/lib/acciones/iconos-de-accion";
import { accionesDe, accionPrimaria, type AccionEntidad } from "@/lib/acciones/registro";
import { tienePermiso, type Permiso } from "@/lib/rbac";
import type { VistaRapida } from "@/server/vista-rapida/acciones";

/**
 * La barra de acciones del DETALLE de una entidad (ronda 4): una primaria según el estado (la que falta) y el
 * resto en ⋯. Sale del mismo registro que la vista rápida, así que una acción nueva aparece en los dos sitios.
 * Todo se hace en un panel lateral, sin cambiar de URL.
 */
export function BarraAccionesEntidad({ tipo, id }: { tipo: TipoEntidad; id: string }) {
  const t = useTranslations("entidades");
  const contexto = useVistaRapida();
  const permisos = usePermisos();
  const rol = useRol();
  const router = useRouter();
  const avisar = useToast();
  const [vista, setVista] = useState<VistaRapida | null>(null);
  const [accion, setAccion] = useState<AccionEntidad | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let vivo = true;

    void contexto?.cargar(tipo, id).then((v) => vivo && setVista(v));

    return () => {
      vivo = false;
    };
  }, [contexto, tipo, id, version]);

  if (!vista) return null;

  const puede = (permiso: Permiso) => (permisos ? permisos.has(permiso) : rol ? tienePermiso(rol, permiso) : false);
  const acciones = accionesDe(tipo, puede, vista.contexto);
  const primaria = accionPrimaria(acciones, vista.contexto);
  const resto = acciones.filter((a) => a.id !== primaria?.id);

  if (acciones.length === 0) return null;

  const IconoPrimaria = primaria ? ICONOS_DE_ACCION[primaria.icono] : null;

  return (
    <>
      <div className="flex items-center gap-2">
        {primaria && IconoPrimaria && (
          <Button type="button" onClick={() => setAccion(primaria)}>
            <IconoPrimaria aria-hidden />
            {t(`accion.${primaria.id}` as never)}
          </Button>
        )}
        {resto.length > 0 && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="secondary" size={primaria ? "icon" : "md"} aria-label={t("acciones")} title={t("acciones")}>
                <ICONOS_DE_ACCION.mas aria-hidden />
                {!primaria && t("acciones")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {resto.map((a) => {
                const Icono = ICONOS_DE_ACCION[a.icono];

                return (
                  <DropdownMenuItem key={a.id} onSelect={() => setAccion(a)} className={a.peligro ? "text-(--btn-danger-fg)" : undefined}>
                    <Icono aria-hidden />
                    {t(`accion.${a.id}` as never)}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {accion && (
        <FormularioAccion
          accion={accion}
          vista={vista}
          onOpenChange={(abierto) => !abierto && setAccion(null)}
          alTerminar={() => {
            setAccion(null);
            avisar({ titulo: t("resultado.ok") });
            contexto?.invalidar(tipo, id);
            setVista(null);
            setVersion((v) => v + 1);
            router.refresh();
          }}
        />
      )}
    </>
  );
}

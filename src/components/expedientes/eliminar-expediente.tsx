"use client";

import { useActionState, useState } from "react";
import { AlertTriangle, Loader2, MoreHorizontal, Trash2 } from "@/components/ui/icon";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  eliminarExpediente,
  type DepClave,
  type EstadoEliminarExpediente,
} from "@/server/expedientes/acciones";

import { Paginado } from "@/components/app/paginado";
/**
 * Borrado del expediente, con doble confirmación.
 *
 * Un solo clic no basta para borrar seis tablas de datos de un menor de edad:
 * el primer clic solo ARMA el botón (cambia el texto al de confirmación
 * final); hace falta un segundo clic sobre ESE botón para enviar la Server
 * Action. Cerrar el diálogo o volver a abrirlo desarma otra vez.
 *
 * Antes de borrar nada, el servidor cuenta lo que otros módulos tienen sobre
 * este estudiante. Si hay algo, este mismo diálogo cambia de pantalla y avisa
 * qué hay, en vez de dejar cualquier cosa a medias.
 */

export function EliminarExpediente({
  id,
  textos,
}: {
  id: string;
  textos: {
    delete: string;
    more: string;
    confirmDelete: string;
    deleting: string;
    cancel: string;
    confirmTitle: string;
    inUseTitle: string;
    understood: string;
    error: string;
    deps: Record<DepClave, string>;
  };
}) {
  const [estado, enviar, enviando] = useActionState<
    EstadoEliminarExpediente,
    FormData
  >(eliminarExpediente, { estado: "inicial" });

  const [abierto, setAbierto] = useState(false);
  const [armado, setArmado] = useState(false);

  const enUso = estado.estado === "en_uso";
  const conError = (
    ["error", "no_permitido", "no_encontrado", "invalido"] as const
  ).includes(
    estado.estado as "error" | "no_permitido" | "no_encontrado" | "invalido",
  );

  return (
    <Dialog
      open={abierto}
      onOpenChange={(valor) => {
        setAbierto(valor);
        if (!valor) setArmado(false);
      }}
    >
      {/* Lo destructivo vive dentro de ⋯ (ronda 4), no como botón rojo en el encabezado. */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="secondary" size="icon" aria-label={textos.more} title={textos.more}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem className="text-(--btn-danger-fg)" onSelect={() => setAbierto(true)}>
            <Trash2 aria-hidden />
            {textos.delete}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DialogContent className="sm:max-w-md">
        {enUso ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="size-5 shrink-0 text-tinta dark:text-white" />
                {textos.inUseTitle}
              </DialogTitle>
            </DialogHeader>

            <ul className="space-y-1.5 text-sm">
              <Paginado como="item">{estado.deps &&
                Object.entries(estado.deps).map(([clave, cantidad]) => (
                  <li
                    key={clave}
                    className="bg-muted flex items-center justify-between rounded-control px-3 py-1.5"
                  >
                    <span>{textos.deps[clave as DepClave]}</span>
                    <span className="font-semibold">{cantidad}</span>
                  </li>
                ))}</Paginado>
            </ul>

            <DialogFooter>
              <Button type="button" onClick={() => setAbierto(false)}>
                {textos.understood}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form action={enviar}>
            <input type="hidden" name="id" value={id} />

            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="size-5 shrink-0 text-tinta dark:text-white" />
                {textos.confirmTitle}
              </DialogTitle>
            </DialogHeader>

            {conError && (
              <p className="mt-2 rounded-control bg-surface-2 p-2.5 text-xs font-medium text-tinta">
                {textos.error}
              </p>
            )}

            <DialogFooter className="mt-4 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAbierto(false)}
              >
                {textos.cancel}
              </Button>

              {armado ? (
                <Button
                  type="submit"
                  variant="destructive"
                  cargando={enviando}
                  className="animate-in fade-in zoom-in-95 duration-150"
                >
                  {enviando ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Trash2 className="size-4" />
                  )}
                  {enviando ? textos.deleting : textos.confirmDelete}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setArmado(true)}
                >
                  <Trash2 className="size-4" />
                  {textos.delete}
                </Button>
              )}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

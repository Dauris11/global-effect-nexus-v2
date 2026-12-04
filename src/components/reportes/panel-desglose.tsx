"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { EntityLink } from "@/components/acciones/entity-link";
import { StatusBadge } from "@/components/app/status-badge";
import { Loader2 } from "@/components/ui/icon";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  desglose,
  type ClaveDesglose,
  type FilaDesglose,
} from "@/server/reportes/desglose";

export type PedidoDesglose = {
  clave: ClaveDesglose;
  valor?: string;
  titulo: string;
};

/**
 * Drill-down de Reportes (ronda 4): lo que cuenta una cifra, barra o porción, en un panel lateral. Cada nombre es
 * un `EntityLink`: abre su vista rápida, con las acciones del registro (p. ej. «Becados en riesgo: 1» → la lista →
 * requisitos del mes o una tarea), sin salir del reporte.
 */
export function PanelDesglose({
  pedido,
  onClose,
}: {
  pedido: PedidoDesglose | null;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={pedido !== null}
      onOpenChange={(abierto) => !abierto && onClose()}
    >
      <SheetContent className="sm:w-[460px]">
        {/* `key` por pedido: cada lista nueva arranca en «cargando» sin reiniciar el estado a mano. */}
        {pedido && (
          <ListaDesglose
            key={`${pedido.clave}:${pedido.valor ?? ""}`}
            pedido={pedido}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function ListaDesglose({ pedido }: { pedido: PedidoDesglose }) {
  const t = useTranslations("entidades.desglose");
  const [filas, setFilas] = useState<FilaDesglose[] | null | undefined>(
    undefined,
  );

  useEffect(() => {
    let vivo = true;

    void desglose(pedido.clave, pedido.valor ?? "")
      .catch(() => null)
      .then((r) => vivo && setFilas(r));

    return () => {
      vivo = false;
    };
  }, [pedido]);

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="border-b border-linea px-6 pt-6 pr-16 pb-4">
          <SheetTitle className="text-section">{pedido.titulo}</SheetTitle>
          <SheetDescription className="text-meta mt-1">
            {filas ? t("count", { count: filas.length }) : t("loading")}
          </SheetDescription>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {filas === undefined && (
            <p className="text-meta flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {t("loading")}
            </p>
          )}
          {filas === null && (
            <p className="text-sm text-tinta-2">{t("forbidden")}</p>
          )}
          {filas && filas.length === 0 && (
            <p className="text-sm text-tinta-2">{t("empty")}</p>
          )}
          {filas && filas.length > 0 && (
            <ul className="divide-y divide-linea">
              {filas.map((f) => (
                <li
                  key={f.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    {f.tipo ? (
                      <EntityLink tipo={f.tipo} id={f.id}>
                        {f.nombre}
                      </EntityLink>
                    ) : (
                      <span className="block truncate text-sm font-medium text-tinta">
                        {f.nombre}
                      </span>
                    )}
                    {f.detalle && (
                      <p className="text-meta truncate">{f.detalle}</p>
                    )}
                  </div>
                  {f.estado && (
                    <StatusBadge status={f.estado} className="shrink-0" />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

"use client";

import { useState } from "react";

import { PanelDesglose, type PedidoDesglose } from "@/components/reportes/panel-desglose";
import type { ClaveDesglose } from "@/server/reportes/desglose";

/**
 * La cifra de una celda que se puede tocar (ronda 4, dic 2026): abre en un panel lateral la lista de lo que cuenta.
 * Antes eran tarjetas y barras pulsables; ahora el reporte es solo tablas y el desglose vive en la celda. Un server
 * component no puede pasar `onClick`, así que pasa la CLAVE del desglose y este botón abre el panel.
 */
export function BotonDesglose({ clave, valor, titulo, children }: { clave: ClaveDesglose; valor?: string; titulo: string; children: React.ReactNode }) {
  const [pedido, setPedido] = useState<PedidoDesglose | null>(null);

  return (
    <>
      <button
        type="button"
        onClick={() => setPedido({ clave, valor, titulo })}
        className="rounded-control font-semibold text-marca-700 underline decoration-marca-300 underline-offset-4 hover:decoration-marca-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {children}
      </button>
      <PanelDesglose pedido={pedido} onClose={() => setPedido(null)} />
    </>
  );
}

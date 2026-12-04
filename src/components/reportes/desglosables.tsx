"use client";

import { useState } from "react";

import { PanelDesglose, type PedidoDesglose } from "@/components/reportes/panel-desglose";
import { GraficoBarras } from "@/components/ui/grafico";
import { AlertTriangle, FolderKanban, GraduationCap, HandCoins, HeartHandshake, Landmark, ShieldAlert, Users } from "@/components/ui/icon";
import { StatCard } from "@/components/ui/stat-card";
import type { ClaveDesglose } from "@/server/reportes/desglose";

/** Los iconos van por nombre: un server component no puede pasar el componente del icono a uno de cliente. */
const ICONOS = { becado: GraduationCap, alerta: AlertTriangle, escudo: ShieldAlert, personas: Users, fundacion: Landmark, patrocinio: HandCoins, patrocinador: HeartHandshake, proyecto: FolderKanban } as const;

/**
 * Piezas de reporte que se pueden tocar (ronda 4). Un server component no puede pasar `onClick`, así que pasa la
 * CLAVE del desglose y estas piezas abren el panel con la lista.
 */
export function CifraDesglosable({
  valor,
  etiqueta,
  icono,
  acento,
  clave,
}: {
  valor: number;
  etiqueta: string;
  icono: keyof typeof ICONOS;
  acento?: boolean;
  clave: ClaveDesglose;
}) {
  const [pedido, setPedido] = useState<PedidoDesglose | null>(null);

  return (
    <>
      <button
        type="button"
        onClick={() => setPedido({ clave, titulo: etiqueta })}
        disabled={valor === 0}
        className="block w-full rounded-card text-left transition-shadow hover:shadow-elevada focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none"
      >
        <StatCard valor={valor} etiqueta={etiqueta} icono={ICONOS[icono]} acento={acento} />
      </button>
      <PanelDesglose pedido={pedido} onClose={() => setPedido(null)} />
    </>
  );
}

type PropsBarras = React.ComponentProps<typeof GraficoBarras>;

/**
 * Barras cuyo clic abre la lista. `campo` dice qué columna de la fila es el valor del filtro (nombre o id); el
 * título del panel es «prefijo · nombre de la barra».
 */
export function BarrasDesglosables({
  clave,
  campo = "nombre",
  prefijo,
  ...props
}: Omit<PropsBarras, "alPulsar" | "formato" | "formatoX" | "colorFila"> & { clave: ClaveDesglose; campo?: string; prefijo: string }) {
  const [pedido, setPedido] = useState<PedidoDesglose | null>(null);

  return (
    <>
      <GraficoBarras {...props} alPulsar={(fila) => setPedido({ clave, valor: String(fila[campo] ?? ""), titulo: `${prefijo} · ${String(fila[props.claveX] ?? "")}` })} />
      <PanelDesglose pedido={pedido} onClose={() => setPedido(null)} />
    </>
  );
}

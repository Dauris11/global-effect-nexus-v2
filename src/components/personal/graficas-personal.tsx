"use client";

import { BloqueDatos } from "@/components/reportes/paneles-reportes";
import { TONO } from "@/components/ui/grafico";

export type SeriePersonalItem = {
  nombre: string;
  valor: number;
};

export function GraficasPersonal({
  cuentas,
  roles,
  etiquetas,
}: {
  cuentas: {
    conAcceso: number;
    sinAcceso: number;
    inactivas: number;
    total: number;
  };
  roles: readonly SeriePersonalItem[];
  etiquetas: {
    tituloCuentas: string;
    tituloRoles: string;
    conAcceso: string;
    sinAcceso: string;
    inactivas: string;
    vacio: string;
    columnaCuenta: string;
    columnaRol: string;
    columnaPersonas: string;
  };
}) {
  const serieCuentas = [
    { nombre: etiquetas.conAcceso, valor: cuentas.conAcceso, color: TONO.base },
    { nombre: etiquetas.sinAcceso, valor: cuentas.sinAcceso, color: TONO.suave },
    { nombre: etiquetas.inactivas, valor: cuentas.inactivas, color: TONO.neutro },
  ];

  const serieRoles = roles
    .filter((r) => r.valor > 0)
    .sort((a, b) => b.valor - a.valor)
    .map((r, idx) => ({
      nombre: r.nombre,
      valor: r.valor,
      color: idx === 0 ? TONO.oscuro : TONO.base,
    }));

  // Reportes (dic 2026): tabla exportable primero y barras horizontales debajo, como en todo Reportes.
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <BloqueDatos
        titulo={etiquetas.tituloCuentas}
        columnaNombre={etiquetas.columnaCuenta}
        columnaValor={etiquetas.columnaPersonas}
        datos={serieCuentas}
        total={cuentas.total}
      />
      <BloqueDatos
        titulo={etiquetas.tituloRoles}
        columnaNombre={etiquetas.columnaRol}
        columnaValor={etiquetas.columnaPersonas}
        datos={serieRoles}
        total={serieRoles.reduce((n, r) => n + r.valor, 0)}
      />
    </div>
  );
}

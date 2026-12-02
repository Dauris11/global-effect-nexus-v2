"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GraficoAnillo, GraficoBarras, LeyendaGrafico, TONO } from "@/components/ui/grafico";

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

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">{etiquetas.tituloCuentas}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid items-center gap-3 sm:grid-cols-2">
            <GraficoAnillo
              datos={serieCuentas}
              etiqueta={etiquetas.tituloCuentas}
              vacio={etiquetas.vacio}
              centro={{ valor: cuentas.total }}
            />
            <LeyendaGrafico enLista items={serieCuentas} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">{etiquetas.tituloRoles}</CardTitle>
        </CardHeader>
        <CardContent>
          <GraficoBarras
            datos={serieRoles}
            claveX="nombre"
            series={[{ clave: "valor", nombre: etiquetas.tituloRoles, color: TONO.base }]}
            etiqueta={etiquetas.tituloRoles}
            vacio={etiquetas.vacio}
            orientacion="filas"
            colorFila={(_f, i) => serieRoles[i]?.color ?? ""}
          />
        </CardContent>
      </Card>
    </div>
  );
}

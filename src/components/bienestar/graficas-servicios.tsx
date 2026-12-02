"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GraficoAnillo, GraficoBarras, LeyendaGrafico, TONO } from "@/components/ui/grafico";

export function GraficasServicios({
  alDia,
  conPendientes,
  porcentajes,
  etiquetas,
}: {
  alDia: number;
  conPendientes: number;
  porcentajes: {
    servicio: number;
    reunion: number;
    carta: number;
  };
  etiquetas: {
    tituloBalance: string;
    tituloRequisitos: string;
    alDia: string;
    conPendientes: string;
    servicio: string;
    reunion: string;
    carta: string;
    vacio: string;
  };
}) {
  const total = alDia + conPendientes;
  if (total === 0) return null;

  const serieBalance = [
    { nombre: etiquetas.alDia, valor: alDia, color: TONO.base },
    { nombre: etiquetas.conPendientes, valor: conPendientes, color: TONO.oscuro },
  ];

  const serieRequisitos = [
    { nombre: etiquetas.servicio, valor: porcentajes.servicio, color: TONO.base },
    { nombre: etiquetas.reunion, valor: porcentajes.reunion, color: TONO.oscuro },
    { nombre: etiquetas.carta, valor: porcentajes.carta, color: TONO.suave },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2 print:hidden">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">{etiquetas.tituloBalance}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid items-center gap-3 sm:grid-cols-2">
            <GraficoAnillo
              datos={serieBalance}
              etiqueta={etiquetas.tituloBalance}
              vacio={etiquetas.vacio}
              centro={{ valor: total }}
            />
            <LeyendaGrafico enLista items={serieBalance} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">{etiquetas.tituloRequisitos}</CardTitle>
        </CardHeader>
        <CardContent>
          <GraficoBarras
            datos={serieRequisitos}
            claveX="nombre"
            series={[{ clave: "valor", nombre: etiquetas.tituloRequisitos }]}
            etiqueta={etiquetas.tituloRequisitos}
            vacio={etiquetas.vacio}
            orientacion="filas"
            dominio={[0, 100]}
            formato={(n) => `${n}%`}
            colorFila={(_f, i) => serieRequisitos[i]?.color ?? ""}
          />
        </CardContent>
      </Card>
    </div>
  );
}

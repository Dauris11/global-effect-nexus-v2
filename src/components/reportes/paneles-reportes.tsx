"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GraficoAnillo,
  GraficoBarras,
  GraficoLinea,
  LeyendaGrafico,
  TONO,
} from "@/components/ui/grafico";
import { PanelDesglose, type PedidoDesglose } from "@/components/reportes/panel-desglose";
import { cn } from "@/lib/utils";
import type { ClaveDesglose } from "@/server/reportes/desglose";

/** `clave`: el valor crudo (p. ej. el estado) con el que se pide el desglose al tocar la porción o la barra. */
type DatoSimple = { nombre: string; valor: number; color?: string; clave?: string };

function TarjetaAnilloConLeyenda({
  titulo,
  subtitulo,
  datos,
  total,
  etiquetaTotal,
  vacio,
  desglose,
}: {
  titulo: string;
  subtitulo: string;
  datos: readonly DatoSimple[];
  total: number;
  etiquetaTotal: string;
  vacio: string;
  desglose?: ClaveDesglose;
}) {
  const [activo, setActivo] = useState<number | null>(null);
  const [pedido, setPedido] = useState<PedidoDesglose | null>(null);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{titulo}</CardTitle>
        <p className="text-meta">{subtitulo}</p>
      </CardHeader>
      <CardContent>
        <div className="grid items-center gap-4 sm:grid-cols-2">
          <GraficoAnillo
            datos={datos}
            etiqueta={titulo}
            vacio={vacio}
            centro={{ valor: total, etiqueta: etiquetaTotal }}
            activo={activo}
            alPasar={setActivo}
            alPulsar={
              desglose
                ? (porcion) => {
                    const dato = datos.find((d) => d.nombre === porcion.nombre);
                    if (dato?.clave) setPedido({ clave: desglose, valor: dato.clave, titulo: `${titulo} · ${dato.nombre}` });
                  }
                : undefined
            }
          />
          <LeyendaGrafico
            enLista
            items={datos.map((d) => ({
              nombre: d.nombre,
              valor: d.valor,
              color: d.color,
            }))}
          />
        </div>
        {desglose && <PanelDesglose pedido={pedido} onClose={() => setPedido(null)} />}
      </CardContent>
    </Card>
  );
}

/** Gráficos ejecutivos de Operaciones en `/reportes?vista=operaciones`. */
export function PanelOperacionesReportes({
  porEstado,
  tareas,
  avanceProyectos,
}: {
  porEstado: readonly DatoSimple[];
  tareas: readonly DatoSimple[];
  avanceProyectos: readonly DatoSimple[];
}) {
  const t = useTranslations("reports");
  const totalProyectos = porEstado.reduce((s, f) => s + f.valor, 0);
  const [pedido, setPedido] = useState<PedidoDesglose | null>(null);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <TarjetaAnilloConLeyenda
          titulo={t("ops.byState")}
          subtitulo={t("ops.byStateHint")}
          datos={porEstado}
          total={totalProyectos}
          etiquetaTotal={t("ops.stats.projects")}
          vacio={t("empty")}
          desglose="proyectos.estado"
        />

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t("ops.tasks")}</CardTitle>
            <p className="text-meta">{t("ops.tasksHint")}</p>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={tareas}
              claveX="nombre"
              series={[
                { clave: "valor", nombre: t("tasksCount"), color: TONO.base },
              ]}
              etiqueta={t("ops.tasks")}
              vacio={t("empty")}
              altura={230}
              // En filas, de más a menos (la consulta ya ordena): en columnas los nombres de estado chocaban.
              orientacion="filas"
              radioEje={110}
              colorFila={(_f, i) => tareas[i]?.color ?? ""}
              alPulsar={(_f, i) => {
                const dato = tareas[i];
                if (dato?.clave) setPedido({ clave: "tareas.estado", valor: dato.clave, titulo: `${t("ops.tasks")} · ${dato.nombre}` });
              }}
            />
            <PanelDesglose pedido={pedido} onClose={() => setPedido(null)} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t("ops.progress")}</CardTitle>
          <p className="text-meta">{t("ops.progressHint")}</p>
        </CardHeader>
        <CardContent>
          <GraficoBarras
            datos={avanceProyectos}
            claveX="nombre"
            series={[
              {
                clave: "valor",
                nombre: t("progressLabel"),
                color: TONO.oscuro,
              },
            ]}
            etiqueta={t("ops.progress")}
            vacio={t("empty")}
            orientacion="filas"
            // Ancho para el nombre completo en dos líneas, con el desambiguador «· inicia …» de los repetidos.
            radioEje={260}
            dominio={[0, 100]}
            formato={(n) => `${n}%`}
          />
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Gráficos de Académico: la distribución de notas (Reportes › Académico) y el promedio por materia de 360
 * (Reportes › Global Effect 360). Cada página pasa solo lo suyo.
 */
export function PanelAcademicoReportes({
  bandas,
  porMateria,
}: {
  bandas?: readonly DatoSimple[];
  porMateria?: readonly DatoSimple[];
}) {
  const t = useTranslations("reports");

  return (
    <div
      className={
        bandas && porMateria ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"
      }
    >
      {bandas && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t("academic.distribution")}</CardTitle>
            <p className="text-meta">{t("academic.distributionHint")}</p>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={bandas}
              claveX="nombre"
              series={[{ clave: "valor", nombre: t("gradesCount") }]}
              etiqueta={t("academic.distribution")}
              vacio={t("empty")}
              altura={250}
              colorFila={(_f, i) => bandas[i]?.color ?? ""}
            />
          </CardContent>
        </Card>
      )}

      {porMateria && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t("academic.bySubject360")}</CardTitle>
            <p className="text-meta">{t("academic.bySubject360Hint")}</p>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={porMateria}
              claveX="nombre"
              series={[
                { clave: "valor", nombre: t("avgLabel"), color: TONO.base },
              ]}
              etiqueta={t("academic.bySubject360")}
              vacio={t("empty")}
              orientacion="filas"
              dominio={[0, 100]}
              formato={(n) => n.toFixed(1)}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

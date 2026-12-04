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
import { cn } from "@/lib/utils";

type DatoSimple = { nombre: string; valor: number; color?: string };

function TarjetaAnilloConLeyenda({
  titulo,
  subtitulo,
  datos,
  total,
  etiquetaTotal,
  vacio,
}: {
  titulo: string;
  subtitulo: string;
  datos: readonly DatoSimple[];
  total: number;
  etiquetaTotal: string;
  vacio: string;
}) {
  const [activo, setActivo] = useState<number | null>(null);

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
              colorFila={(_f, i) => tareas[i]?.color ?? ""}
            />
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

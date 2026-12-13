"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { PanelDesglose, type PedidoDesglose } from "@/components/reportes/panel-desglose";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { GraficoBarras, TONO } from "@/components/ui/grafico";
import type { ClaveDesglose } from "@/server/reportes/desglose";

/** `clave`: el valor crudo (p. ej. el estado) con el que se pide el desglose al tocar la fila o la barra. */
export type DatoSimple = { nombre: string; valor: number; color?: string; clave?: string };

/**
 * El bloque de todo reporte (dic 2026): PRIMERO la tabla, exportable, que es el dato que se lee y se manda; DEBAJO,
 * de apoyo, UN solo tipo de gráfico en todo Reportes: barras horizontales (ECharts vía `ui/grafico`). Antes se
 * mezclaban anillos, barras verticales y horizontales según la pantalla.
 *
 * Con `total`, la tabla añade la columna de porcentaje. Con `desglose`, tocar una barra abre el detalle.
 */
export function BloqueDatos({
  titulo,
  columnaNombre,
  columnaValor,
  datos,
  total,
  formato = (n) => String(n),
  dominio,
  color = TONO.base,
  desglose,
}: {
  titulo: string;
  columnaNombre: string;
  columnaValor: string;
  datos: readonly DatoSimple[];
  total?: number;
  formato?: (n: number) => string;
  dominio?: [number, number];
  color?: string;
  desglose?: ClaveDesglose;
}) {
  const t = useTranslations("reports");
  const [pedido, setPedido] = useState<PedidoDesglose | null>(null);
  const pct = (n: number) => (total ? `${Math.round((100 * n) / total)} %` : "—");

  return (
    <div className="space-y-3">
      <TablaReporte
        titulo={titulo}
        columnas={[
          { etiqueta: columnaNombre },
          { etiqueta: columnaValor, numero: true },
          ...(total !== undefined ? [{ etiqueta: "%", numero: true }] : []),
        ]}
        filas={datos.map((d) => [d.nombre, formato(d.valor), ...(total !== undefined ? [pct(d.valor)] : [])])}
        exportar={datos.map((d) => [d.nombre, d.valor, ...(total !== undefined ? [pct(d.valor)] : [])])}
        vacio={t("empty")}
      />
      {datos.length > 0 && (
        <div className="rounded-card border-linea bg-card border p-4">
          <GraficoBarras
            datos={datos}
            claveX="nombre"
            series={[{ clave: "valor", nombre: columnaValor, color }]}
            etiqueta={titulo}
            vacio={t("empty")}
            orientacion="filas"
            radioEje={200}
            altura={Math.max(160, datos.length * 36 + 40)}
            dominio={dominio}
            formato={formato}
            colorFila={(_f, i) => datos[i]?.color ?? ""}
            alPulsar={
              desglose
                ? (_f, i) => {
                    const dato = datos[i];
                    if (dato?.clave) setPedido({ clave: desglose, valor: dato.clave, titulo: `${titulo} · ${dato.nombre}` });
                  }
                : undefined
            }
          />
          {desglose && <PanelDesglose pedido={pedido} onClose={() => setPedido(null)} />}
        </div>
      )}
    </div>
  );
}

/** Reportes › Operaciones: proyectos por estado, tareas por estado y avance de cada proyecto. */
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

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <BloqueDatos
          titulo={t("ops.byState")}
          columnaNombre={t("col.estado")}
          columnaValor={t("ops.stats.projects")}
          datos={porEstado}
          total={porEstado.reduce((s, f) => s + f.valor, 0)}
          desglose="proyectos.estado"
        />
        <BloqueDatos
          titulo={t("ops.tasks")}
          columnaNombre={t("col.estado")}
          columnaValor={t("tasksCount")}
          datos={tareas}
          total={tareas.reduce((s, f) => s + f.valor, 0)}
          desglose="tareas.estado"
        />
      </div>
      <BloqueDatos
        titulo={t("ops.progress")}
        columnaNombre={t("col.proyecto")}
        columnaValor={t("progressLabel")}
        datos={avanceProyectos}
        dominio={[0, 100]}
        formato={(n) => `${n}%`}
        color={TONO.oscuro}
      />
    </div>
  );
}

/**
 * Reportes › Académico (distribución de notas por banda) y Reportes › Global Effect 360 (promedio por materia).
 * Cada página pasa solo lo suyo.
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
    <div className={bandas && porMateria ? "grid items-start gap-6 lg:grid-cols-2" : "grid gap-6"}>
      {bandas && (
        <BloqueDatos
          titulo={t("academic.distribution")}
          columnaNombre={t("col.banda")}
          columnaValor={t("gradesCount")}
          datos={bandas}
          total={bandas.reduce((s, f) => s + f.valor, 0)}
        />
      )}
      {porMateria && (
        <BloqueDatos
          titulo={t("academic.bySubject360")}
          columnaNombre={t("col.materia")}
          columnaValor={t("avgLabel")}
          datos={porMateria}
          dominio={[0, 100]}
          formato={(n) => n.toFixed(1)}
        />
      )}
    </div>
  );
}

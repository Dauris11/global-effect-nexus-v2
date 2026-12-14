"use client";

import { useTranslations } from "next-intl";

import { TablaReporte } from "@/components/reportes/tabla-reporte";
import type { ClaveDesglose } from "@/server/reportes/desglose";

/** `clave`: el valor crudo (p. ej. el estado) con el que se pide el desglose al tocar la fila o la barra. */
export type DatoSimple = { nombre: string; valor: number; color?: string; clave?: string };

/**
 * El bloque de todo reporte: una tabla (dic 2026, el reporte como documento: sin gráficas). Antes llevaba debajo
 * unas barras de apoyo; el usuario pidió ver el reporte y no un tablero.
 *
 * Con `total`, la tabla añade la columna de porcentaje. Con `desglose`, tocar la cifra abre el detalle.
 */
export function BloqueDatos({
  titulo,
  columnaNombre,
  columnaValor,
  datos,
  total,
  formato = (n) => String(n),
  desglose,
}: {
  titulo: string;
  columnaNombre: string;
  columnaValor: string;
  datos: readonly DatoSimple[];
  total?: number;
  formato?: (n: number) => string;
  desglose?: ClaveDesglose;
}) {
  const t = useTranslations("reports");
  const pct = (n: number) => (total ? `${Math.round((100 * n) / total)} %` : "—");

  return (
    <TablaReporte
      titulo={titulo}
      columnas={[
        { etiqueta: columnaNombre },
        { etiqueta: columnaValor, numero: true },
        ...(total !== undefined ? [{ etiqueta: "%", numero: true }] : []),
      ]}
      filas={datos.map((d) => [d.nombre, formato(d.valor), ...(total !== undefined ? [pct(d.valor)] : [])])}
      exportar={datos.map((d) => [d.nombre, d.valor, ...(total !== undefined ? [pct(d.valor)] : [])])}
      desgloses={desglose ? datos.map((d) => (d.clave && d.valor > 0 ? { clave: desglose, valor: d.clave, titulo: `${titulo} · ${d.nombre}` } : null)) : undefined}
      vacio={t("empty")}
    />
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
        formato={(n) => `${n}%`}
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
          formato={(n) => n.toFixed(1)}
        />
      )}
    </div>
  );
}

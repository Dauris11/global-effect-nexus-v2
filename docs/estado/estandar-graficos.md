# Estándar de gráficos

Todo gráfico sale de `src/components/ui/grafico/` (Apache ECharts por dentro, renderizado Canvas vía `LienzoEcharts`). Recibe datos y textos ya traducidos. ECharts es la ÚNICA librería de gráficos (recharts se retiró el 1 dic 2026).

**Reportes (decisión del usuario, 12 dic 2026):** lo principal son los DATOS EN TABLAS EXPORTABLES (`TablaReporte`, que trae su botón Exportar: Excel, PDF, Word, CSV vía `/api/exportar-tabla`). Los gráficos son de apoyo, van DEBAJO de la tabla y son de UN solo tipo: barras horizontales (`orientacion="filas"`). Nada de anillos ni de mezclar tipos dentro de Reportes. Si una celda es un enlace o una pastilla, la página pasa `exportar` con los valores en plano.

1. `ContenedorGrafico`: altura, `role="img"` + `aria-label`, tabla `sr-only` equivalente, leyenda y estado vacío (`EstadoVacio`) cuando `hayDatos` es falso.
2. `GraficoBarras`: columnas o filas horizontales redondeadas (`orientacion="filas"` para nombres largos), varias series, `colorFila` para tono por barra, `dominio` y `formato`.
3. `GraficoLinea`: spline cúbico suave (`smooth: 0.42`), línea o área con desvanecido vertical en Canvas (`area`), una o varias series (`series` + `alternarSeries`), puntero vertical en cruz y `referencia` a rayas.
4. `GraficoAnillo`: reparto en anillo con separación entre porciones y esquinas redondeadas, total/porcentaje en el centro (`centro`); `activo`/`alPasar` sincronizan el anillo con una lista vecina.
5. `LeyendaGrafico`: punto + nombre + cifra; `enLista` para el desglose junto a un anillo.
6. `Medidor` y `ui/progress` (`tono="tinta"` para lo que requiere atención): toda barra de avance. Prohibido `div` con `style={{ width }}`.
7. `tema.ts`: `TONO` (marca-300/500/700, tinta, tinta-3, ingreso, gasto, presupuesto como variables CSS que se resuelven en vivo con `MutationObserver` para seguir el acento y el modo oscuro), `SERIE_GRAFICO`, `estiloTooltipBase`, `formatoCompactoEje`, `resolverColor`.
8. Animación de entrada de 600 ms (`cubicOut`) que se apaga con `prefers-reduced-motion` (`useMovimientoReducido`).
9. Máximo cinco tonos por serie; no importar `echarts` fuera de `ui/grafico/`.
10. `components/dashboard/graficas.tsx` y `auditoria/graficas-actividad.tsx` son adaptadores finos (firma antigua) sobre el kit; en código nuevo usa el kit directo.

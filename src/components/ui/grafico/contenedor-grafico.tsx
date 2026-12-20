"use client";

import { BarChart3 } from "@/components/ui/icon";

import { EmptyState } from "@/components/app/empty-state";
import { cn } from "@/lib/utils";

import { LeyendaGrafico, type ItemLeyenda } from "./leyenda-grafico";

/** Tabla equivalente del gráfico, solo para lectores de pantalla. */
export type TablaAlternativa = {
  columnas: readonly string[];
  filas: readonly (readonly (string | number)[])[];
};

/**
 * Envoltorio común de todos los gráficos: altura, estado vacío, nombre
 * accesible, leyenda y alternativa en tabla `sr-only`.
 */
export function ContenedorGrafico({
  etiqueta,
  vacio,
  hayDatos,
  altura = 220,
  tabla,
  leyenda,
  className,
  children,
}: {
  /** Qué muestra el gráfico, para `aria-label`. */
  etiqueta: string;
  /** Texto del estado vacío, ya traducido. */
  vacio: string;
  hayDatos: boolean;
  altura?: number;
  tabla?: TablaAlternativa;
  leyenda?: readonly ItemLeyenda[];
  className?: string;
  children: React.ReactElement;
}) {
  if (!hayDatos) {
    return (
      <div
        className={cn("flex items-center justify-center", className)}
        style={{ minHeight: altura }}
      >
        <EmptyState icon={BarChart3} title={vacio} className="py-6" readOnly />
      </div>
    );
  }

  return (
    <div className={className}>
      <div role="img" aria-label={etiqueta} style={{ height: altura }} className="w-full min-w-0">
        {children}
      </div>

      {leyenda && leyenda.length > 0 && <LeyendaGrafico items={leyenda} className="mt-3" />}

      {/* La tabla para lectores de pantalla va DENTRO de un div `sr-only`: una tabla no se encoge a 1 px como
          pide `sr-only` (su ancho mínimo es el de su contenido) y en el teléfono ensanchaba la página. */}
      {tabla && (
        <div className="sr-only">
        <table>
          <caption>{etiqueta}</caption>
          <thead>
            <tr>
              {tabla.columnas.map((columna, i) => (
                <th key={`${i}-${columna}`} scope="col">
                  {columna}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tabla.filas.map((fila, i) => (
              <tr key={i}>
                {fila.map((celda, j) => (
                  <td key={j}>{celda}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </div>
  );
}

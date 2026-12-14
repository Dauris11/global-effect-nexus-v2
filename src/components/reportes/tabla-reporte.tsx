import type { ValorExportable } from "@/components/reportes/barra-exportar-reporte";
import { BotonDesglose } from "@/components/reportes/desglosables";
import { cn } from "@/lib/utils";
import type { ClaveDesglose } from "@/server/reportes/desglose";

/** Lo que abre una celda al tocarla: la lista de registros que cuenta (ronda 4). */
export type DesgloseFila = { clave: ClaveDesglose; valor?: string; titulo: string } | null | undefined;

/**
 * Una tabla del reporte (dic 2026: el reporte ES sus tablas; sin tarjetas de cifras ni gráficas). Sin botón propio:
 * el reporte entero se exporta desde la barra del encabezado, que recoge cada tabla por `data-tabla-reporte` con sus
 * valores en plano. En el teléfono se desplaza de lado en vez de apretar las columnas; los números van a la derecha.
 *
 * `desgloses` (uno por fila) convierte la celda de `columnaDesglose` en un botón que abre la lista de lo que cuenta,
 * como antes hacían la cifra o la barra.
 */
export function TablaReporte({
  titulo,
  columnas,
  filas,
  vacio,
  exportar,
  desgloses,
  columnaDesglose = 1,
}: {
  titulo: string;
  columnas: readonly { etiqueta: string; numero?: boolean }[];
  filas: readonly (readonly React.ReactNode[])[];
  vacio: string;
  /** Las filas en texto plano, cuando las celdas visibles llevan enlaces o pastillas. */
  exportar?: readonly (readonly ValorExportable[])[];
  desgloses?: readonly DesgloseFila[];
  columnaDesglose?: number;
  /** Ya no se usa: el período va en la barra de exportar del reporte. Se acepta para no tocar cada llamada. */
  subtitulo?: string;
}) {
  const plano =
    exportar ??
    filas.map((f) => f.map((c) => (typeof c === "string" || typeof c === "number" ? c : c === null || c === undefined ? null : "")));
  const datos = JSON.stringify({ titulo, columnas: columnas.map((c) => c.etiqueta), numericas: columnas.map((c) => Boolean(c.numero)), filas: plano });

  return (
    <section aria-label={titulo} data-tabla-reporte={datos} className="break-inside-avoid-page rounded-card border border-linea bg-card">
      <h2 className="px-4 pt-4 pb-3 text-[15px] font-bold text-tinta">{titulo}</h2>
      {filas.length === 0 ? (
        <p className="text-label px-4 pb-4 text-tinta-2">{vacio}</p>
      ) : (
        <div className="overflow-x-auto px-2 pb-2">
          <table className="w-full text-body">
            <thead>
              <tr>
                {columnas.map((c) => (
                  <th key={c.etiqueta} scope="col" className={cn("px-3 py-2 whitespace-nowrap", c.numero ? "text-right" : "text-left")}>
                    {c.etiqueta}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((fila, i) => (
                <tr key={i} className="border-b border-linea last:border-0">
                  {fila.map((celda, j) => {
                    const desglose = j === columnaDesglose ? desgloses?.[i] : null;

                    return (
                      <td key={j} className={cn("px-3 py-2.5 text-tinta", j === 0 && "whitespace-nowrap", columnas[j]?.numero ? "text-right tabular-nums whitespace-nowrap" : "text-left")}>
                        {desglose ? <BotonDesglose clave={desglose.clave} valor={desglose.valor} titulo={desglose.titulo}>{celda}</BotonDesglose> : celda}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

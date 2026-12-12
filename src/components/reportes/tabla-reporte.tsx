import { ExportarTabla, type ValorExportable } from "@/components/reportes/exportar-tabla";
import { cn } from "@/lib/utils";

/**
 * Tabla de los reportes, que es lo principal de cada reporte (dic 2026): los gráficos van después y son de apoyo.
 * En el teléfono se desplaza de lado en vez de apretar las columnas. Las columnas numéricas van a la derecha.
 *
 * Siempre exportable: si las celdas son texto o número se exportan tal cual; si alguna es un enlace o una pastilla,
 * la página pasa `exportar` con los mismos valores en plano.
 */
export function TablaReporte({
  titulo,
  columnas,
  filas,
  vacio,
  exportar,
  subtitulo,
}: {
  titulo: string;
  columnas: readonly { etiqueta: string; numero?: boolean }[];
  filas: readonly (readonly React.ReactNode[])[];
  vacio: string;
  /** Las filas en texto plano, cuando las celdas visibles llevan enlaces o pastillas. */
  exportar?: readonly (readonly ValorExportable[])[];
  /** Una línea bajo el título del archivo exportado (p. ej. el período filtrado). */
  subtitulo?: string;
}) {
  const plano =
    exportar ??
    filas.map((f) => f.map((c) => (typeof c === "string" || typeof c === "number" ? c : c === null || c === undefined ? null : "")));

  return (
    <section aria-label={titulo} className="rounded-card border border-linea bg-card shadow-card">
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
        <h2 className="text-section text-tinta">{titulo}</h2>
        <ExportarTabla
          titulo={titulo}
          subtitulo={subtitulo}
          columnas={columnas.map((c) => c.etiqueta)}
          numericas={columnas.map((c) => Boolean(c.numero))}
          filas={plano}
        />
      </div>
      {filas.length === 0 ? (
        <p className="text-label px-4 pb-4 text-tinta-2">{vacio}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-body">
            <thead>
              <tr className="border-b border-linea">
                {columnas.map((c) => (
                  <th key={c.etiqueta} scope="col" className={cn("text-label px-4 py-2 font-medium whitespace-nowrap text-tinta-2", c.numero ? "text-right" : "text-left")}>
                    {c.etiqueta}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((fila, i) => (
                <tr key={i} className="border-b border-linea last:border-0">
                  {fila.map((celda, j) => (
                    <td key={j} className={cn("px-4 py-2.5 text-tinta", j === 0 && "whitespace-nowrap", columnas[j]?.numero ? "text-right tabular-nums whitespace-nowrap" : "text-left")}>
                      {celda}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

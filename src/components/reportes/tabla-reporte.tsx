import { cn } from "@/lib/utils";

/**
 * Tabla sencilla de los reportes. En el teléfono se desplaza de lado en vez de apretar las
 * columnas: son datos para comparar fila con fila. Las columnas numéricas van a la derecha.
 */
export function TablaReporte({
  titulo,
  columnas,
  filas,
  vacio,
}: {
  titulo: string;
  columnas: readonly { etiqueta: string; numero?: boolean }[];
  filas: readonly (readonly React.ReactNode[])[];
  vacio: string;
}) {
  return (
    <section aria-label={titulo} className="rounded-card border border-linea bg-card shadow-card">
      <h2 className="text-section px-4 pt-4 pb-2 text-tinta">{titulo}</h2>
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

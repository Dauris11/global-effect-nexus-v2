"use client";

import { useSearchParams } from "next/navigation";

import { usePathname, useRouter } from "@/i18n/navigation";

/**
 * Filtro de un reporte que vive en la URL y se aplica al elegir (sin botón «Aplicar», `ux-rules`): período,
 * universidad, liceo… La opción vacía («Todos») quita el parámetro.
 */
export function SelectorFiltro({
  parametro,
  etiqueta,
  todos,
  opciones,
  valor,
}: {
  parametro: string;
  etiqueta: string;
  todos?: string;
  opciones: readonly { valor: string; nombre: string }[];
  valor: string;
}) {
  const router = useRouter();
  const ruta = usePathname();
  const parametros = useSearchParams();

  return (
    <label className="text-label flex items-center gap-2">
      <span className="text-tinta-2">{etiqueta}</span>
      <select
        value={valor}
        onChange={(e) => {
          const nuevos = new URLSearchParams(parametros.toString());

          if (e.target.value) nuevos.set(parametro, e.target.value);
          else nuevos.delete(parametro);
          const consulta = nuevos.toString();
          router.replace(consulta ? `${ruta}?${consulta}` : ruta, { scroll: false });
        }}
        className="h-9 max-w-64 rounded-control border border-linea-fuerte bg-background px-3 text-sm text-tinta focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {todos !== undefined && <option value="">{todos}</option>}
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.nombre}
          </option>
        ))}
      </select>
    </label>
  );
}

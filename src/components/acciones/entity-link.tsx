"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { useVistaRapida } from "@/components/acciones/vista-rapida";
import { AvatarPersona } from "@/components/app/avatar-persona";
import { StatusBadge } from "@/components/app/status-badge";
import { Link } from "@/i18n/navigation";
import { rutaDeEntidad, type TipoEntidad } from "@/lib/acciones/entidades";
import { cn } from "@/lib/utils";
import type { VistaRapida } from "@/server/vista-rapida/acciones";

/**
 * Nombre de una entidad que se puede tocar (ronda 4). Es un enlace de verdad a su página (Cmd/Ctrl-clic y clic
 * central abren pestaña nueva), pero el clic normal abre la VISTA RÁPIDA en el panel lateral, sin salir de la
 * pantalla. Al pasar el ratón 300 ms aparece una tarjeta con lo esencial (la misma consulta, cacheada).
 * Fuera del armazón (sin proveedor) se comporta como un enlace normal.
 */
export function EntityLink({ tipo, id, children, className }: { tipo: TipoEntidad; id: string; children: React.ReactNode; className?: string }) {
  const vistaRapida = useVistaRapida();
  const t = useTranslations("entidades");
  const [tarjeta, setTarjeta] = useState<VistaRapida | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  const entrar = () => {
    if (!vistaRapida || espera.current) return;
    espera.current = setTimeout(() => {
      void vistaRapida.cargar(tipo, id).then((v) => espera.current && setTarjeta(v));
    }, 300);
  };
  const salir = () => {
    if (espera.current) clearTimeout(espera.current);
    espera.current = null;
    setTarjeta(null);
  };

  return (
    <span className="relative inline-flex max-w-full" onMouseEnter={entrar} onMouseLeave={salir}>
      <Link
        href={rutaDeEntidad(tipo, id)}
        data-entidad={tipo}
        className={cn("truncate font-medium text-marca-700 underline-offset-4 hover:underline focus-visible:rounded-[4px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", className)}
        // En pantallas táctiles no hay «pasar el ratón»: la consulta arranca al apoyar el dedo, unos 100–200 ms
        // antes del clic, y la vista rápida suele abrir ya con los datos (la caché la comparte con el panel).
        onPointerDown={(e) => {
          if (vistaRapida && e.pointerType !== "mouse") void vistaRapida.cargar(tipo, id);
        }}
        onClick={(e) => {
          if (!vistaRapida || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          salir();
          vistaRapida.abrir(tipo, id);
        }}
      >
        {children}
      </Link>

      {tarjeta && (
        <span
          role="tooltip"
          className="absolute top-full left-0 z-40 mt-1.5 w-72 rounded-card border border-linea bg-popover p-3 text-left shadow-elevada"
        >
          <span className="flex items-center gap-2.5">
            {(tipo === "estudiante" || tipo === "persona") && <AvatarPersona url={tarjeta.foto} tamano="md" />}
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-tinta">{tarjeta.nombre}</span>
              <span className="text-meta block">{t(`tipo.${tipo}` as never)}</span>
            </span>
          </span>
          {tarjeta.estado && <StatusBadge status={tarjeta.estado} className="mt-2" />}
          <span className="mt-2 grid gap-1">
            {tarjeta.datos.slice(0, 3).map((d) => (
              <span key={d.etiqueta} className="flex justify-between gap-3 text-xs">
                <span className="text-tinta-3">{t(`dato.${d.etiqueta}` as never)}</span>
                <span className="truncate font-medium text-tinta">{d.valor === "@fundacion" ? t("fundacion") : d.valor.startsWith("@rol:") ? d.valor.slice(5) : d.valor}</span>
              </span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}

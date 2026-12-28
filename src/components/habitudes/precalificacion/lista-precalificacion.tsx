"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { StatusBadge } from "@/components/app/status-badge";
import { useLectura } from "@/components/expedientes/papel/use-lectura";
import { Button } from "@/components/ui/button";
import { FileScan, Mic, Trash2, TriangleAlert } from "@/components/ui/icon";
import { Link, useRouter } from "@/i18n/navigation";
import type { MotivoPrecalificacion } from "@/lib/precalificacion";

import { NoAprobar } from "./no-aprobar";
import { PromedioMinimo } from "./promedio-minimo";

export type FilaPrecalificacion = {
  id: string;
  nombre: string | null;
  detalle: string;
  estado: string;
  motivo: MotivoPrecalificacion | null;
  promedio: number | null;
};

export const RUTA_PRECALIFICACION = "/habitudes/visitas/precalificacion";

/** Los estudiantes en precalificación. Los récords que faltan se leen solos mientras la pantalla está abierta. */
export function ListaPrecalificacion({ filas, pendientes, minimo, soloLectura }: { filas: readonly FilaPrecalificacion[]; pendientes: readonly string[]; minimo: number; soloLectura: boolean }) {
  const t = useTranslations("precalificacion");
  const router = useRouter();
  const [aBorrar, setABorrar] = useState<{ id: string; nombre: string } | null>(null);
  const { leyendo, fallidos, leer } = useLectura(pendientes, () => router.refresh(), "/api/habitudes/precalificacion");
  const deOtra = filas.some((f) => f.estado === "leyendo" && !leyendo.has(f.id));

  useEffect(() => {
    if (!deOtra) return;
    const reloj = window.setInterval(() => router.refresh(), 15_000);

    return () => window.clearInterval(reloj);
  }, [deOtra, router]);

  return (
    <>
      <ul className="divide-y divide-linea overflow-hidden rounded-card border border-linea bg-card">
        {filas.map((f) => {
          const estado = leyendo.has(f.id) ? "leyendo" : f.estado;
          const nombre = f.nombre ?? t("sinNombre");

          return (
            <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1 basis-56">
                <p className="truncate font-semibold text-tinta">{nombre}</p>
                <p className="text-meta">{f.detalle}</p>
              </div>
              {f.promedio !== null && estado !== "leyendo" && <PromedioMinimo promedio={f.promedio} minimo={minimo} />}
              {estado === "por_revisar" && f.motivo && (
                <p className="text-meta flex items-center gap-1.5 text-tinta-2">
                  <TriangleAlert aria-hidden className="size-4 shrink-0" />
                  {t(`motivo.${f.motivo}`)}
                </p>
              )}
              {fallidos.has(f.id) && <p role="alert" className="text-meta text-tinta-2">{t("noSeLeyo")}</p>}
              <StatusBadge status={estado} />
              <div className="flex items-center gap-1">
                {soloLectura ? (
                  (estado === "aprobado" || estado === "por_revisar") && (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`${RUTA_PRECALIFICACION}/${f.id}`}>
                        <FileScan aria-hidden />
                        {t("verRecord")}
                      </Link>
                    </Button>
                  )
                ) : estado === "aprobado" ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/habitudes/visitas/reclutamiento/nuevo?precalificacion=${f.id}`}>
                      <Mic aria-hidden />
                      {t("entrevistar")}
                    </Link>
                  </Button>
                ) : estado === "por_leer" && fallidos.has(f.id) ? (
                  <Button type="button" size="sm" variant="outline" onClick={() => void leer(f.id)}>
                    <FileScan aria-hidden />
                    {t("leer")}
                  </Button>
                ) : (
                  (estado === "por_revisar" || estado === "sin_record") && (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`${RUTA_PRECALIFICACION}/${f.id}`}>{t(estado === "sin_record" ? "ponerRecord" : "revisar")}</Link>
                    </Button>
                  )
                )}
                {estado !== "leyendo" && !soloLectura && (
                  <MenuMasAcciones
                    compacto
                    acciones={[
                      ...(estado === "aprobado" ? [{ etiqueta: t("verRecord"), icono: <FileScan />, href: `${RUTA_PRECALIFICACION}/${f.id}` }] : []),
                      { etiqueta: t("noAprobar.accion"), icono: <Trash2 />, peligro: true, onClick: () => setABorrar({ id: f.id, nombre }) },
                    ]}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <NoAprobar quien={aBorrar} alCerrar={() => setABorrar(null)} alBorrar={() => router.refresh()} />
    </>
  );
}

"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { FileScan, Trash2, TriangleAlert } from "@/components/ui/icon";
import { Link, useRouter } from "@/i18n/navigation";
import type { FilaBorrador } from "@/server/expedientes/borradores";
import { descartarBorrador } from "@/server/expedientes/acciones-borradores";

import { useLectura } from "./use-lectura";

/**
 * La cola de expedientes en papel. Los que faltan se van leyendo solos (`useLectura`), sin que nadie espere: se puede
 * revisar uno mientras se leen los demás.
 */
export function ColaPapel({ filas }: { filas: readonly FilaBorrador[] }) {
  const t = useTranslations("expedientesPapel.cola");
  const te = useTranslations("estados");
  const avisar = useToast();
  const router = useRouter();
  const [aDescartar, setADescartar] = useState<FilaBorrador | null>(null);
  const [descartando, descartar] = useTransition();
  const pendientes = useMemo(() => filas.filter((f) => f.estado === "por_leer").map((f) => f.id), [filas]);
  const { leyendo, fallidos, leer } = useLectura(pendientes, () => router.refresh());

  // Los que está leyendo otra persona no avisan aquí: se mira cada 15 s mientras quede alguno.
  const deOtra = filas.some((f) => f.estado === "leyendo" && !leyendo.has(f.id));

  useEffect(() => {
    if (!deOtra) return;
    const reloj = window.setInterval(() => router.refresh(), 15_000);

    return () => window.clearInterval(reloj);
  }, [deOtra, router]);

  const nombreDe = (f: FilaBorrador) => f.nombre ?? f.archivo ?? t("sinNombre");

  return (
    <>
      <ul className="divide-y divide-linea overflow-hidden rounded-card border border-linea bg-card">
        {filas.map((f) => {
          const estado = leyendo.has(f.id) ? "leyendo" : f.estado;

          return (
            <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1 basis-56">
                <p className="truncate font-semibold text-tinta">{nombreDe(f)}</p>
                <p className="text-meta">
                  {[f.grupo && t("grupo", { n: f.grupo }), te(f.situacion as never), t("paginas", { n: f.paginas }), f.por].filter(Boolean).join(" · ")}
                </p>
              </div>
              {estado === "por_revisar" && (f.motivo || f.dudosos > 0) && (
                <p className="text-meta flex items-center gap-1.5 text-tinta-2">
                  <TriangleAlert aria-hidden className="size-4 shrink-0" />
                  {f.motivo ? t(`motivo.${f.motivo}`) : t("dudosos", { n: f.dudosos })}
                </p>
              )}
              {fallidos.has(f.id) && <p role="alert" className="text-meta text-tinta-2">{t("noSeLeyo")}</p>}
              <StatusBadge status={estado} />
              <div className="flex items-center gap-1">
                {estado === "por_revisar" ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/estudiantes/expedientes/papel/${f.id}`}>{t("revisar")}</Link>
                  </Button>
                ) : (
                  estado === "por_leer" && fallidos.has(f.id) && (
                    <Button type="button" size="sm" variant="outline" onClick={() => void leer(f.id)}>
                      <FileScan aria-hidden />
                      {t("leer")}
                    </Button>
                  )
                )}
                {estado !== "leyendo" && (
                  <MenuMasAcciones compacto acciones={[{ etiqueta: t("descartar"), icono: <Trash2 />, peligro: true, onClick: () => setADescartar(f) }]} />
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <DialogoConfirmacion
        abierto={aDescartar !== null}
        alCambiar={(v) => !v && setADescartar(null)}
        titulo={t("descartarTitulo", { nombre: aDescartar ? nombreDe(aDescartar) : "" })}
        mensaje={t("descartarMensaje")}
        etiquetaConfirmar={t("descartar")}
        destructivo
        cargando={descartando}
        alConfirmar={() =>
          descartar(async () => {
            const r = aDescartar ? await descartarBorrador(aDescartar.id).catch(() => "error" as const) : "error";

            setADescartar(null);
            avisar({ titulo: t(`descartado.${r}`) });
            router.refresh();
          })
        }
      />
    </>
  );
}

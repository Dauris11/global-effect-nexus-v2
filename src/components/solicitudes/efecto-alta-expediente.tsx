"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { useVistaRapida } from "@/components/acciones/vista-rapida";
import { AvatarPersona } from "@/components/app/avatar-persona";
import { StatusBadge } from "@/components/app/status-badge";
import { Info } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import type { VistaRapida } from "@/server/vista-rapida/acciones";

/** Los estados desde los que aprobar el alta mueve al candidato (los mismos que el UPDATE de `avanzarSolicitud`). */
const MUEVE_DESDE = new Set(["reclutado", "postulado", "academia_liderazgo"]);

/**
 * Lo que quien revisa necesita para decidir un «Alta de expediente» sin salir de la solicitud (ronda 4): los datos
 * del candidato y QUÉ pasa al aprobar. Aprobar no es neutro: con universidad, carrera, pénsum y matrícula el
 * candidato entra «activo»; sin ellos, a la Academia de liderazgo. Decirlo antes evita aprobar a ciegas.
 * Sale de la vista rápida (mismo permiso que el expediente): sin `expedientes.leer` no se pinta nada.
 */
export function EfectoAltaExpediente({ estudianteId }: { estudianteId: string }) {
  const t = useTranslations("requests.altaEfecto");
  const tDato = useTranslations("entidades.dato");
  const contexto = useVistaRapida();
  // `undefined` = llegando (se reserva el hueco con su forma); `null` = sin acceso (no se pinta nada).
  const [vista, setVista] = useState<VistaRapida | null | undefined>(contexto ? undefined : null);

  useEffect(() => {
    let vivo = true;

    void contexto?.cargar("estudiante", estudianteId).then((v) => vivo && setVista(v));

    return () => {
      vivo = false;
    };
  }, [contexto, estudianteId]);

  if (vista === undefined) {
    // Antes devolvía `null` y la tarjeta aparecía a los 1–2 s empujando el comentario y los botones: en el
    // teléfono el dedo ya iba hacia «Aprobar» y acababa en otro sitio.
    return (
      <section aria-hidden className="space-y-3 rounded-card border border-linea p-4">
        <div className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-4">
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
        </div>
        <Skeleton className="h-14 w-full" />
      </section>
    );
  }
  if (!vista) return null;

  const estado = String(vista.contexto.estado ?? "");
  const faltan = String(vista.contexto.faltan ?? "")
    .split(",")
    .filter(Boolean);
  const efecto = !MUEVE_DESDE.has(estado) ? "sinCambio" : faltan.length === 0 ? "activo" : "academia";
  const universidad = vista.datos.find((d) => d.etiqueta === "university")?.valor ?? "—";
  const carrera = vista.datos.find((d) => d.etiqueta === "career")?.valor ?? "—";

  return (
    <section aria-label={t("titulo")} className="space-y-3 rounded-card border border-linea p-4">
      <div className="flex items-center gap-3">
        <AvatarPersona url={vista.foto} tamano="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-tinta">{vista.nombre}</p>
          {vista.estado && <StatusBadge status={vista.estado} className="mt-1" />}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        <div className="min-w-0">
          <dt className="text-meta">{tDato("university")}</dt>
          <dd className="truncate text-sm font-medium text-tinta">{universidad}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-meta">{tDato("career")}</dt>
          <dd className="truncate text-sm font-medium text-tinta">{carrera}</dd>
        </div>
      </dl>

      <p className="flex gap-2 rounded-control bg-marca-50 px-3 py-2 text-sm text-marca-700">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          <span className="font-semibold">{t("titulo")}: </span>
          {efecto === "activo" && t("activo")}
          {efecto === "academia" && t("academia", { faltan: faltan.map((f) => t(`campo.${f}` as never)).join(", ") })}
          {efecto === "sinCambio" && t("sinCambio")}
        </span>
      </p>
    </section>
  );
}

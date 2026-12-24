import { CalendarClock, Users } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { BotonPortadaClase } from "@/components/profesor/clase/boton-portada-clase";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { claveDeClase } from "@/lib/clases";
import { fechaCorta } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import type { ClaseDelDocente } from "@/server/profesor/clases";

/**
 * Tarjeta de una clase del docente: portada opcional, cuántos estudiantes,
 * cuántas entregas esperan nota y cuándo es la próxima sesión.
 */
export async function TarjetaClaseDocente({
  clase,
  idioma,
}: {
  clase: ClaseDelDocente;
  idioma: "es" | "en";
}) {
  const t = await getTranslations("teacherClasses");

  return (
    <Card className="overflow-hidden transition-shadow hover:border-linea-fuerte hover:shadow-elevada">
      <div
        className={cn(
          "relative flex h-24 items-end justify-between gap-2 overflow-hidden p-3 text-white",
          !clase.portada_url &&
            (clase.origen === "g360" ? "bg-marca-500" : "bg-tinta dark:bg-muted"),
        )}
      >
        {clase.portada_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={clase.portada_url}
            alt={clase.nombre}
            className="absolute inset-0 size-full object-cover"
          />
        )}

        {clase.codigo ? (
          <span className="relative z-10 rounded-control bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">
            {clase.codigo}
          </span>
        ) : (
          <span />
        )}

        <BotonPortadaClase
          origen={clase.origen}
          claseId={clase.id}
          etiqueta={t("cards.changeCover")}
          etiquetaSubiendo={t("cards.uploadingCover")}
          etiquetaError={t("cards.coverError")}
        />
      </div>

      <Link
        href={`/portal/profesor/clases/${claveDeClase(clase.origen, clase.id)}`}
        className="flex flex-col gap-3 p-5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <div className="min-w-0">
          <p className="text-section line-clamp-2">{clase.nombre}</p>
          <p className="text-meta mt-1 truncate">
            {[
              clase.origen === "g360" ? t("cards.program360") : t("cards.degree"),
              clase.periodo,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <p className="text-body flex items-center gap-2">
          <Users aria-hidden className="size-4 text-tinta-2" />
          {t("cards.students", { n: clase.estudiantes })}
        </p>
        <p className="text-body flex items-center gap-2">
          <CalendarClock aria-hidden className="size-4 text-tinta-2" />
          {clase.proxima_sesion
            ? t("cards.nextSession", {
                fecha: fechaCorta(clase.proxima_sesion, idioma),
              })
            : t("cards.noSession")}
        </p>
        <div className="mt-auto">
          {clase.sin_calificar > 0 ? (
            <StatusBadge
              status="pendiente"
              label={t("cards.toGrade", { n: clase.sin_calificar })}
            />
          ) : (
            <StatusBadge status="completado" label={t("cards.upToDate")} />
          )}
        </div>
      </Link>
    </Card>
  );
}

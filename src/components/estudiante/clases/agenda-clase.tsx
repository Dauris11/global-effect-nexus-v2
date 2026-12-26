import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { RefrescarSiAbren } from "@/components/estudiante/clases/refrescar-si-abren";
import { BotonUnirseLlamada } from "@/components/reuniones/boton-unirse-llamada";
import { EntrarAClase } from "@/components/reuniones/clase-en-vivo";
import { Button } from "@/components/ui/button";
import { BookOpen, CalendarDays, Users, Video } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import type { AgendaDeClase } from "@/server/estudiantes/agenda-clase";

/** Las próximas clases y reuniones de esta materia, con la entrada a la llamada en la fila que toca ahora. */
export async function AgendaClase({ agenda, horario, idioma }: { agenda: AgendaDeClase; horario: string | null; idioma: "es" | "en" }) {
  const t = await getTranslations("studentClasses.agenda");
  const { entradas, enVivo } = agenda;
  const dia = new Intl.DateTimeFormat(idioma, { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <section aria-labelledby="agenda-clase" className="space-y-2 rounded-card border border-linea bg-card p-4 md:p-5">
      <RefrescarSiAbren activo={!enVivo && entradas.some((e) => e.esHoy)} />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="agenda-clase" className="text-section text-tinta">{t("title")}</h2>
        {horario && <p className="text-meta">{horario}</p>}
      </div>
      {entradas.length === 0 ? (
        <p className="text-body flex items-center gap-2 py-2 text-tinta-2">
          <CalendarDays aria-hidden className="size-5 shrink-0 text-tinta-3" />
          {t(horario ? "empty" : "noSchedule")}
        </p>
      ) : (
        <ul className="divide-y divide-linea">
          {entradas.map((e) => {
            const Icono = e.tipo === "reunion" ? Users : e.enLinea ? Video : BookOpen;
            const lugar = e.enLinea ? t("online") : e.lugar;

            return (
              <li key={e.id} className="flex min-h-14 flex-wrap items-center gap-3 py-2">
                <Icono aria-hidden className="size-5 shrink-0 text-tinta-2" />
                <div className="min-w-40 flex-1">
                  <p className="text-body text-tinta">
                    <span className="font-semibold">{e.esHoy ? t("today") : dia.format(new Date(`${e.dia}T12:00:00Z`))}</span>
                    {e.hora && ` · ${e.hora}${e.horaFin ? ` – ${e.horaFin}` : ""}`}
                  </p>
                  <p className="text-meta">{[e.titulo ?? t("class"), lugar].filter(Boolean).join(" · ")}</p>
                </div>
                {e.enVivo && <StatusBadge status="en_curso" label={t("live")} />}
                {e.sala ? (
                  e.tipo === "clase" ? (
                    <EntrarAClase reunionId={e.sala} />
                  ) : (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/calendario/reuniones/sala/${e.sala}`}>
                        <Video className="size-4" />
                        {t("join")}
                      </Link>
                    </Button>
                  )
                ) : (
                  e.enlace && <BotonUnirseLlamada enlace={e.enlace} clave={e.id} tamano="sm" variante="outline" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

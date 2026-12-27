import { Clock, CalendarDays, MapPin } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { BANDA, CabeceraPregunta, CONTENEDOR, SECCION } from "@/components/landing/piezas";
import { horaCorta } from "@/lib/parametros";
import type { ReunionMensual } from "@/lib/servicio-mensual";
import { cn } from "@/lib/utils";

/**
 * La próxima reunión mensual. La fecha, la hora y el lugar van siempre en texto: dentro del flyer no los lee ni un
 * lector de pantalla ni un buscador. Sin flyer queda la tarjeta con los datos.
 */
export async function SeccionReunion({ reunion, idioma }: { reunion: ReunionMensual; idioma: "es" | "en" }) {
  const t = await getTranslations("landing");
  // La fecha ya es un día de La Vega: a mediodía UTC no cambia de día al darle formato.
  const dia = new Intl.DateTimeFormat(idioma === "en" ? "en-US" : "es-DO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${reunion.fecha}T12:00:00Z`));
  const datos = [
    { icono: CalendarDays, nombre: t("meetingDate"), valor: dia[0].toUpperCase() + dia.slice(1) },
    { icono: Clock, nombre: t("meetingTime"), valor: reunion.hora ? horaCorta(reunion.hora, idioma) : t("meetingTbc") },
    { icono: MapPin, nombre: t("meetingPlace"), valor: reunion.lugar ?? t("meetingTbc") },
  ];

  return (
    <section id="reunion" aria-labelledby="reunion-titulo" className={cn(SECCION, BANDA.blanca)}>
      <div className={cn(CONTENEDOR, "grid items-center gap-10", reunion.flyer && "md:grid-cols-2")}>
        <div>
          <CabeceraPregunta id="reunion-titulo" titulo={t("meetingTitle")} />
          <dl className="grid gap-5">
            {datos.map(({ icono: Icono, nombre, valor }) => (
              <div key={nombre} className="flex items-center gap-4">
                <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-mango-50 text-mango-700">
                  <Icono className="size-5" />
                </span>
                <div className="min-w-0">
                  <dt className="text-meta">{nombre}</dt>
                  <dd className="text-lg font-bold break-words text-tinta">{valor}</dd>
                </div>
              </div>
            ))}
          </dl>
          {reunion.descripcion && <p className="mt-6 max-w-prose whitespace-pre-line text-tinta-2">{reunion.descripcion}</p>}
        </div>
        {reunion.flyer && (
          // eslint-disable-next-line @next/next/no-img-element -- imagen de Storage, ya reducida al subirla
          <img src={reunion.flyer} alt={reunion.flyer_alt ?? t("meetingFlyer")} loading="lazy" className="mx-auto max-h-[36rem] w-auto max-w-full rounded-card border border-linea shadow-card" />
        )}
      </div>
    </section>
  );
}

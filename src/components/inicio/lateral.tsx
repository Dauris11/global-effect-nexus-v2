import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { CalendarDays, ChevronRight, FolderKanban, Zap, type LucideIcon } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { diaEnRD } from "@/lib/fechas";
import { CLASES_TONO, clasesDeClave, type Tono } from "@/lib/paleta-ampliada";
import type { AccesoRapido } from "@/lib/prioridades/rapidas";
import { cn } from "@/lib/utils";
import type { EventoAgenda, proyectosQueLidero } from "@/server/prioridades/inicio";

import { Paginado } from "@/components/app/paginado";
type Proyecto = Awaited<ReturnType<typeof proyectosQueLidero>>[number];

/**
 * Columna lateral de `/inicio` (dic 2026, estilo cálido): cada bloque es una tarjeta con su icono en
 * un tono fijo —agenda en cielo, accesos en mango, proyectos en lavanda— para que el ojo los ubique
 * sin leer el título. La comparten todos los roles: el de dirección suma los proyectos que lidera.
 */
export async function LateralInicio({
  agenda,
  accesos,
  proyectos,
  locale,
}: {
  agenda: EventoAgenda[];
  accesos: readonly AccesoRapido[];
  proyectos?: Proyecto[];
  locale: string;
}) {
  const t = await getTranslations({ locale, namespace: "priorities" });
  const hoy = diaEnRD();
  const tituloDe = (e: EventoAgenda) => (e.tipo === "reunion_mensual" ? t("side.monthlyMeeting") : e.titulo);

  return (
    <aside className="space-y-5 md:grid md:grid-cols-2 md:gap-5 md:space-y-0 lg:block lg:space-y-5">
      <Bloque id="lateral-agenda" titulo={t("side.agenda")} icono={CalendarDays} tono="cielo">
        {agenda.length === 0 ? (
          <p className="text-meta">{t("side.agendaEmpty")}</p>
        ) : (
          <ul className="space-y-2.5">
            <Paginado como="item">{agenda.map((e) => (
              <li key={`${e.tipo}-${e.id}`} className="flex items-center gap-3">
                <span
                  className={cn(
                    "text-meta inline-flex min-w-[4.75rem] shrink-0 justify-center rounded-full px-2.5 py-1 font-semibold tabular-nums",
                    e.fecha === hoy ? [CLASES_TONO.cielo.suave, CLASES_TONO.cielo.texto] : "bg-muted text-tinta-2",
                  )}
                >
                  {e.fecha === hoy ? t("side.today") : t("side.tomorrow")}
                  {e.hora ? ` ${e.hora}` : ""}
                </span>
                {e.href ? (
                  <Link href={e.href} className="text-body inline-flex min-w-0 items-center truncate font-medium hover:underline pointer-coarse:min-h-11">
                    <span className="truncate">{tituloDe(e)}</span>
                  </Link>
                ) : (
                  <span className="text-body min-w-0 truncate">{tituloDe(e)}</span>
                )}
              </li>
            ))}</Paginado>
          </ul>
        )}
      </Bloque>

      {accesos.length > 0 && (
        <Bloque id="lateral-rapido" titulo={t("side.quick")} icono={Zap} tono="mango">
          <ul className="grid grid-cols-1 gap-2">
            <Paginado como="item">{accesos.map((a) => {
              const color = clasesDeClave(a.clave);

              return (
                <li key={a.clave}>
                  <Link
                    href={a.href}
                    className="group text-body flex min-h-12 items-center gap-3 rounded-card border border-linea px-2.5 py-2 font-medium transition-[border-color,translate] hover:-translate-y-px hover:border-linea-fuerte"
                  >
                    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-control", color.suave, color.texto)}>
                      <a.icono aria-hidden className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{t(`quick.${a.clave}`)}</span>
                    <ChevronRight aria-hidden className="size-4 text-tinta-3 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              );
            })}</Paginado>
          </ul>
        </Bloque>
      )}

      {proyectos && (
        <Bloque id="lateral-proyectos" titulo={t("side.projects")} icono={FolderKanban} tono="lavanda">
          {proyectos.length === 0 ? (
            <p className="text-meta">{t("side.projectsEmpty")}</p>
          ) : (
            <ul className="space-y-4">
              <Paginado como="item">{proyectos.map((p) => {
                const color = clasesDeClave(p.nombre);

                return (
                  <li key={p.id}>
                    <div className="flex items-center justify-between gap-2">
                      <Link href="/proyectos/tablero" className="text-body flex min-w-0 items-center gap-2 font-semibold hover:underline pointer-coarse:min-h-11">
                        <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", color.solido)} />
                        <span className="truncate">{p.nombre}</span>
                      </Link>
                      <StatusBadge status={p.estado} />
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className={cn("h-2 flex-1 overflow-hidden rounded-full", color.suave)}>
                        <div className={cn("h-full rounded-full", color.solido)} style={{ width: `${Math.min(100, p.progreso)}%` }} />
                      </div>
                      <span className="text-meta w-10 text-right font-semibold tabular-nums">{p.progreso} %</span>
                    </div>
                  </li>
                );
              })}</Paginado>
            </ul>
          )}
        </Bloque>
      )}
    </aside>
  );
}

function Bloque({ id, titulo, icono: Icono, tono, children }: { id: string; titulo: string; icono: LucideIcon; tono: Tono; children: React.ReactNode }) {
  const color = CLASES_TONO[tono];

  return (
    <section aria-labelledby={id} className="rounded-card border border-linea bg-card p-4 shadow-card">
      <h2 id={id} className="mb-3.5 flex items-center gap-2.5 text-[15px] font-bold text-tinta">
        <span aria-hidden className={cn("flex size-8 items-center justify-center rounded-control", color.suave, color.texto)}>
          <Icono className="size-[18px]" />
        </span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

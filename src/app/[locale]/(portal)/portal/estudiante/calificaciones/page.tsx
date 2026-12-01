import type { Metadata } from "next";
import { CalendarRange, CheckCircle2, Clock, Layers, Star } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { Cabecera } from "@/components/estudiante/cabecera";
import { DistribucionLetras } from "@/components/estudiante/distribucion-letras";
import { GraficoEvolucionCalificaciones } from "@/components/estudiante/graficos-modulos-estudiante";
import { agruparPorPeriodo } from "@/components/estudiante/periodos";
import { Seccion } from "@/components/estudiante/seccion";
import { TablaNotas } from "@/components/estudiante/tabla-notas";
import { PanelConPestanas } from "@/components/layout/panel-con-pestanas";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChipFiltro } from "@/components/ui/chip-filtro";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { FilaChips } from "@/components/ui/fila-chips";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirRol } from "@/lib/auth";
import { claveDeClase } from "@/lib/clases";
import { aprobada, promedio } from "@/lib/notas";
import { SEMAFORO } from "@/lib/paleta";
import { indiceDelEstudiante } from "@/server/academico/indice";
import { asignacionesDelEstudiante } from "@/server/estudiantes/aula";
import { clasesDelEstudiante } from "@/server/estudiantes/clases";
import {
  estudianteDeUsuario,
  notas360DelEstudiante,
  notasDelEstudiante,
} from "@/server/estudiantes/portal";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "studentPortal" });

  return { title: t("gradesPage.title") };
}

/**
 * Calificaciones del estudiante divididas en dos pestañas:
 *   1. Progreso de la calificación: desglose de evaluaciones por módulo activo.
 *   2. Calificación final: notas finales publicadas con letra/índice y el
 *      apartado separado para las clases de Global Effect 360.
 */
export default async function PaginaCalificaciones({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ periodo?: string }>;
}) {
  const { locale } = await params;
  const { periodo: periodoElegido } = await searchParams;

  const usuario = await requerirRol(["estudiante"]);
  const estudiante = await estudianteDeUsuario(usuario.id);

  const [t, mensajes, notas, notas360, clasesActivas, asignaciones] =
    await Promise.all([
      getTranslations({ locale, namespace: "studentPortal" }),
      mensajesCliente(["studentPortal"]),
      notasDelEstudiante(estudiante.id),
      notas360DelEstudiante(estudiante.id),
      clasesDelEstudiante(estudiante.id),
      asignacionesDelEstudiante(estudiante.id),
    ]);

  const promedio360 = promedio(notas360.map((nota) => nota.nota));
  const periodos360 = agruparPorPeriodo(notas360);

  const todas = notas.map((nota) => nota.nota);
  const promedioGeneral = promedio(todas);
  const indice =
    (await indiceDelEstudiante(estudiante?.id ?? null)) ??
    promedio(notas.map((nota) => nota.gpa));
  const aprobadas = todas.filter(aprobada).length;

  const periodos = agruparPorPeriodo(notas);

  const hayFiltro = periodos.some((periodo) => periodo.id === periodoElegido);
  const visibles = hayFiltro
    ? periodos.filter((periodo) => periodo.id === periodoElegido)
    : periodos;

  const notasVisibles = visibles.flatMap((periodo) => periodo.notas);

  const evaluacionesPorModulo = clasesActivas.map((clase) => {
    const items = asignaciones.filter(
      (a) =>
        a.materia.toLowerCase() === clase.nombre.toLowerCase() &&
        (a.tipo === "tarea" || a.tipo === "examen"),
    );
    const calificadas = items.filter((a) => a.calificacion !== null);
    const promedioParcial =
      calificadas.length > 0
        ? calificadas.reduce((acc, item) => acc + (item.calificacion ?? 0), 0) /
          calificadas.length
        : null;
    return {
      clase,
      items,
      calificadas: calificadas.length,
      promedioParcial,
    };
  });

  const contenidoProgreso = (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="texto-titulo-seccion">{t("gradesPage.progressTitle")}</h2>
        <p className="text-sm text-tinta-2">{t("gradesPage.progressHint")}</p>
      </div>

      {evaluacionesPorModulo.length === 0 ? (
        <EstadoVacio icono={Star} titulo={t("gradesPage.progressEmpty")} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {evaluacionesPorModulo.map(({ clase, items, calificadas, promedioParcial }) => (
            <Card key={claveDeClase(clase.origen, clase.id)} className="overflow-hidden border-marca-100/90 shadow-card">
              <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-marca-100/70 bg-marca-50/45 pb-3">
                <div className="min-w-0">
                  <CardTitle className="truncate text-sm font-semibold text-tinta">
                    {clase.nombre}
                  </CardTitle>
                  <p className="truncate text-xs text-tinta-2">
                    {[clase.docente, clase.periodo].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Badge variant="marca" className="shrink-0 tabular-nums">
                  {t("gradesPage.accumulatedAvg")}:{" "}
                  {promedioParcial === null ? "—" : promedioParcial.toFixed(1)}
                </Badge>
              </CardHeader>

              <CardContent className="space-y-3 pt-4">
                <p className="text-xs font-medium text-tinta-3">
                  {t("gradesPage.gradedItemsCount", {
                    graded: calificadas,
                    total: items.length,
                  })}
                </p>

                {items.length === 0 ? (
                  <p className="text-xs text-tinta-3">{t("gradesPage.progressEmpty")}</p>
                ) : (
                  <ul className="divide-y divide-linea">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 py-2 text-sm"
                      >
                        <Link
                          href={`/portal/estudiante/clases/${claveDeClase(clase.origen, clase.id)}`}
                          className="min-w-0 flex-1 truncate font-medium text-marca-600 hover:underline"
                        >
                          {item.titulo}
                        </Link>
                        {item.calificacion !== null ? (
                          <Badge
                            variant="outline"
                            className="shrink-0 gap-1 border-transparent text-xs font-semibold tabular-nums text-white"
                            style={{ backgroundColor: SEMAFORO.dentro }}
                          >
                            <CheckCircle2 className="size-3" />
                            {item.calificacion}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="shrink-0 gap-1 text-xs">
                            <Clock className="size-3" />
                            {t("gradesPage.pendingGrade")}
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  const contenidoFinal = (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        <StatCard
          variant="centrada"
          valor={promedioGeneral === null ? "—" : promedioGeneral.toFixed(1)}
          etiqueta={t("stats.average")}
        />
        <StatCard
          variant="centrada"
          valor={indice === null ? "—" : indice.toFixed(2)}
          etiqueta={`${t("gradesPage.gpaShort")} ${t("gpaScale")}`}
        />
        <StatCard
          variant="centrada"
          valor={String(notas.length)}
          etiqueta={t("gradesPage.stats.evaluations")}
        />
        <StatCard
          variant="centrada"
          valor={String(aprobadas)}
          etiqueta={t("stats.passed")}
        />
      </div>

      {notas.length === 0 && notas360.length === 0 ? (
        <EstadoVacio icono={Star} titulo={t("gradesEmpty")} />
      ) : (
        <>
          <NextIntlClientProvider messages={mensajes}>
            <GraficoEvolucionCalificaciones
              periodos={periodos.map((p) => ({
                nombre: p.nombre,
                promedio: promedio(p.notas.map((n) => n.nota)) ?? 0,
                materias: p.notas.length,
              }))}
            />
          </NextIntlClientProvider>

          {periodos.length > 1 && (
            <FilaChips etiqueta={t("gradesPage.title")}>
              <ChipFiltro
                icono={Layers}
                etiqueta={t("gradesPage.allTerms")}
                activo={!hayFiltro}
                href="/portal/estudiante/calificaciones"
              />
              {periodos.map((periodo) => (
                <ChipFiltro
                  key={periodo.id}
                  icono={CalendarRange}
                  etiqueta={periodo.nombre}
                  activo={periodo.id === periodoElegido}
                  href={`/portal/estudiante/calificaciones?periodo=${encodeURIComponent(periodo.id)}`}
                />
              ))}
            </FilaChips>
          )}

          {notas.length > 0 && (
            <Seccion titulo={t("gradesPage.finalTitle")}>
              <DistribucionLetras notas={notasVisibles} />

              {visibles.map((periodo) => (
                <TablaNotas key={periodo.id} periodo={periodo} />
              ))}
            </Seccion>
          )}

          <Seccion
            titulo={t("gradesPage.origin.g360")}
            accion={
              <Badge variant="marca">
                {t("gradesPage.average360")} {promedio360?.toFixed(1) ?? "—"}
              </Badge>
            }
          >
            {notas360.length === 0 ? (
              <EstadoVacio icono={Star} titulo={t("gradesEmpty")} />
            ) : (
              periodos360.map((periodo) => (
                <TablaNotas key={periodo.id} periodo={periodo} conIndice={false} />
              ))
            )}
          </Seccion>
        </>
      )}
    </div>
  );

  return (
    <div className="animate-entrada space-y-8">
      <Cabecera titulo={t("gradesPage.title")} />

      <PanelConPestanas
        etiquetaPrincipal={t("gradesPage.progressTab")}
        etiquetaResumen={t("gradesPage.finalTab")}
        contenidoPrincipal={contenidoProgreso}
        contenidoResumen={contenidoFinal}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { CalendarRange, Layers } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { HistorialAcademico } from "@/components/academico/historial-academico";
import { Cabecera } from "@/components/estudiante/cabecera";
import { GraficoEvolucionCalificaciones } from "@/components/estudiante/graficos-modulos-estudiante";
import { MateriasEnCurso } from "@/components/estudiante/materias-en-curso";
import { Seccion } from "@/components/estudiante/seccion";
import { PanelConPestanas } from "@/components/layout/panel-con-pestanas";
import { FilaPildoras, PildoraFiltro } from "@/components/app/pildora-filtro";
import { StatCard } from "@/components/ui/stat-card";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirRol } from "@/lib/auth";
import { resumenDePeriodo, unirHistorial } from "@/lib/historial-academico";
import { indiceDelEstudiante } from "@/server/academico/indice";
import {
  materiasConTareasPorCuatrimestre,
  materiasEnCursoConTareas,
} from "@/server/estudiantes/calificaciones";
import { historial360DelEstudiante } from "@/server/estudiantes/historial-360";
import { estudianteDeUsuario, notasDelEstudiante } from "@/server/estudiantes/portal";
import { recordNativoDelEstudiante } from "@/server/universidades/consultas";
import { esEscalaNumerica, textoIndice } from "@/lib/indice-academico";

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
 * Calificaciones del estudiante en dos pestañas:
 *   1. Este período: cada materia que cursa con la nota de cada tarea, la suma y
 *      la nota final (la del docente o la propuesta).
 *   2. Historial: todas las materias de todos los períodos, de la carrera y de
 *      Global Effect 360, el mismo historial que ve administración en su expediente.
 *
 * Solo el rol estudiante entra, y todo se lee con SU `estudiante.id` sacado de la
 * sesión: ninguna consulta toma el estudiante de la URL.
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
  const id = estudiante?.id ?? null;

  const [t, mensajes, enCurso, cuatrimestres, legado, historial360, record, indiceNativo] = await Promise.all([
    getTranslations({ locale, namespace: "studentPortal" }),
    mensajesCliente(["studentPortal", "historialNotas", "estados"]),
    materiasEnCursoConTareas(id),
    materiasConTareasPorCuatrimestre(id),
    notasDelEstudiante(id),
    id ? historial360DelEstudiante(id) : Promise.resolve({ periodos: [], promedio: null }),
    recordNativoDelEstudiante(id),
    indiceDelEstudiante(id),
  ]);
  const th = await getTranslations({ locale, namespace: "historialNotas" });

  const periodos = unirHistorial({ record, legado, historial360 });
  const todas = periodos.flatMap((p) => p.materias);
  const general = resumenDePeriodo(todas);
  const indice = indiceNativo ?? (legado.length > 0 ? legado.reduce((s, n) => s + n.gpa, 0) / legado.length : null);

  const hayFiltro = periodos.some((p) => p.clave === periodoElegido);
  const visibles = hayFiltro ? periodos.filter((p) => p.clave === periodoElegido) : periodos;

  const contenidoEnCurso = (
    <Seccion titulo={th("current.title")}>
      <NextIntlClientProvider messages={mensajes}>
        <MateriasEnCurso materias={enCurso} cuatrimestres={cuatrimestres} />
      </NextIntlClientProvider>
    </Seccion>
  );

  const contenidoHistorial = (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        <StatCard variant="centrada" valor={indice === null ? "—" : textoIndice(indice)} etiqueta={`${t("gradesPage.gpaShort")} ${t(indice !== null && esEscalaNumerica(indice) ? "gpaScale100" : "gpaScale")}`} />
        {/* Carrera y 360 con promedio propio cada uno: son programas distintos y no se mezclan. */}
        <StatCard variant="centrada" valor={general.promedioCarrera === null ? "—" : general.promedioCarrera.toFixed(1)} etiqueta={t("stats.average")} />
        <StatCard variant="centrada" valor={general.promedio360 === null ? "—" : general.promedio360.toFixed(1)} etiqueta={t("gradesPage.average360")} />
        <StatCard variant="centrada" valor={`${general.aprobadas}/${general.materias}`} etiqueta={t("stats.passed")} />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <GraficoEvolucionCalificaciones
          periodos={periodos
            .map((p) => ({ nombre: p.clave, promedio: resumenDePeriodo(p.materias).promedioCarrera, materias: p.materias.filter((m) => m.origen === "universidad").length }))
            .filter((p): p is { nombre: string; promedio: number; materias: number } => p.promedio !== null)}
        />
      </NextIntlClientProvider>

      {periodos.length > 1 && (
        <FilaPildoras etiqueta={th("history.title")}>
          <PildoraFiltro etiqueta={t("gradesPage.allTerms")} activo={!hayFiltro} href="/portal/estudiante/calificaciones?periodo=todos" />
          {periodos.map((p) => (
            <PildoraFiltro
              key={p.clave}
              etiqueta={p.clave}
              activo={p.clave === periodoElegido}
              href={`/portal/estudiante/calificaciones?periodo=${encodeURIComponent(p.clave)}`}
            />
          ))}
        </FilaPildoras>
      )}

      <Seccion titulo={th("history.title")}>
        <HistorialAcademico periodos={visibles} />
      </Seccion>
    </div>
  );

  return (
    <div className="animate-entrada space-y-8">
      <Cabecera titulo={t("gradesPage.title")} />

      <PanelConPestanas
        etiquetaPrincipal={th("current.tab")}
        etiquetaResumen={th("history.tab")}
        contenidoPrincipal={contenidoEnCurso}
        contenidoResumen={contenidoHistorial}
        resumenInicial={Boolean(periodoElegido)}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronLeft, Users } from "lucide-react";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { BotonImprimirHoja } from "@/components/academico/boton-imprimir-hoja";
import { HojaNotasPeriodo } from "@/components/academico/hoja-notas-periodo";
import { EmptyState } from "@/components/app/empty-state";
import { FilterBar } from "@/components/app/filter-bar";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { diaEnRD, fechaLarga } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { calificacionesDelPeriodo } from "@/server/academico/historial-periodos";

const PROGRAMAS = ["universidad", "g360"] as const;

/** Un `%` suelto en la URL haría fallar `decodeURIComponent`: entonces se usa tal cual. */
const decodificar = (valor: string) => {
  try {
    return decodeURIComponent(valor);
  } catch {
    return valor;
  }
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; periodo: string }>;
}): Promise<Metadata> {
  const { locale, periodo } = await params;
  const t = await getTranslations({ locale, namespace: "historialNotas.periods" });

  return { title: t("detailTitle", { period: decodificar(periodo) }) };
}

/**
 * La hoja de un período: cada estudiante con sus notas de la carrera y de 360,
 * filtrable y lista para imprimir.
 *
 * Dos puertas: `academico.leer` (es de Académico) y `expedientes.leer`, porque son
 * las notas de cada becado y el docente, que tiene la primera, no debe verlas todas.
 */
export default async function PaginaNotasDelPeriodo({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; periodo: string }>;
  searchParams: Promise<{ q?: string; programa?: string }>;
}) {
  const { locale, periodo } = await params;
  const { q = "", programa = "" } = await searchParams;
  const usuario = await requerirPermiso("academico.leer");

  if (!usuarioTienePermiso(usuario, "expedientes.leer")) notFound();

  const clave = decodificar(periodo);
  const [t, estudiantes] = await Promise.all([
    getTranslations({ locale, namespace: "historialNotas" }),
    calificacionesDelPeriodo(clave),
  ]);

  if (!estudiantes) notFound();

  const texto = q.trim().toLowerCase();
  const elegido = (PROGRAMAS as readonly string[]).includes(programa) ? programa : null;
  const visibles = estudiantes
    .map((e) => ({
      ...e,
      // Buscar por nombre deja al estudiante entero; buscar por materia deja solo esa materia.
      materias: e.materias.filter(
        (m) =>
          (!elegido || m.origen === elegido) &&
          (!texto || e.nombre.toLowerCase().includes(texto) || m.nombre.toLowerCase().includes(texto)),
      ),
    }))
    .filter((e) => e.materias.length > 0);

  return (
    <PageContainer className="hoja-imprimible space-y-6">
      <Link href="/academico/periodos" className="text-label inline-flex items-center gap-1 text-marca-700 hover:underline print:hidden">
        <ChevronLeft className="size-4" aria-hidden />
        {t("periods.back")}
      </Link>

      <PageHeader
        title={t("periods.detailTitle", { period: clave })}
        subtitle={
          <>
            {t("periods.students", { count: visibles.length })}
            <span className="hidden print:inline"> · {t("periods.printedOn", { date: fechaLarga(diaEnRD(), locale === "en" ? "en" : "es") })}</span>
          </>
        }
        secondaryActions={visibles.length > 0 ? <BotonImprimirHoja /> : undefined}
      />

      <div className="print:hidden">
        <Suspense fallback={null}>
          <FilterBar
            placeholder={t("periods.search")}
            selectores={[
              {
                param: "programa",
                label: t("periods.programFilter"),
                todos: t("periods.allPrograms"),
                opciones: PROGRAMAS.map((p) => ({ value: p, label: t(`origin.${p}`) })),
              },
            ]}
          />
        </Suspense>
      </div>

      {visibles.length === 0 ? (
        <EmptyState readOnly icon={Users} title={t("periods.empty")} />
      ) : (
        <HojaNotasPeriodo estudiantes={visibles} />
      )}
    </PageContainer>
  );
}

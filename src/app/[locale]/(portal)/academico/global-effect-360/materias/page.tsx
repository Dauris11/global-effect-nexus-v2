import type { Metadata } from "next";
import { Suspense } from "react";

import { SubnavG360 } from "@/components/academico/subnav-g360";
import { PageContainer } from "@/components/app/page-container";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { GestionMaterias } from "@/components/academico/gestion-materias";
import { FilterBar } from "@/components/app/filter-bar";
import { PageHeader } from "@/components/app/page-header";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import {
  docentesAsignables,
  hayMasQueElTope,
  materiasGestionadas,
  periodosSimples,
  recortarAlTope,
} from "@/server/academico/consultas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "modules" });

  return { title: t("academicSubjects.title") };
}

/**
 * Catálogo de materias universitarias.
 *
 * El filtro y la búsqueda viven en la URL (`?q=` y `?periodo=`) y no en estado
 * de cliente, igual que en las calificaciones del estudiante: así la pantalla
 * sigue siendo de servidor, el enlace se puede compartir o recargar sin perder
 * lo que se estaba mirando, y la lista se recorta en SQL en vez de traerse el
 * catálogo entero para esconder la mayoría.
 *
 * La barra es `FilterBar` (docs/ux-rules.md §4): filtra en vivo, sin botón «Aplicar»,
 * y escribe los mismos `?q=` y `?periodo=` que leía el antiguo formulario GET.
 *
 * El `periodo` de la URL se valida como UUID antes de llegar al SQL. No es solo
 * por seguridad —va parametrizado— sino porque `$1::uuid` con una cadena que no
 * lo es revienta la consulta, y un enlace viejo o mal copiado no debe tumbar la
 * pantalla: se ignora el filtro y se enseña el catálogo entero.
 */
export default async function PaginaAcademicoMaterias({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; periodo?: string }>;
}) {
  const { locale } = await params;
  const { q, periodo } = await searchParams;

  const usuario = await requerirPermiso("academico.leer");

  const busqueda = (q ?? "").trim().slice(0, 80);
  const periodoId = UUID.test(periodo ?? "") ? periodo! : null;

  const [t, filas, periodos, docentes, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "academic" }),
    materiasGestionadas({ periodoId, busqueda }),
    periodosSimples(),
    docentesAsignables(),
    mensajesCliente(["academic"]),
  ]);

  const hayFiltro = Boolean(busqueda) || Boolean(periodoId);

  return (
    <PageContainer className="space-y-6">
      <PageHeader title={t("subjects.title")} />
      <SubnavG360 actual="subjects" />

      <Suspense fallback={null}>
        <FilterBar
          placeholder={t("subjects.searchPlaceholder")}
          selectores={[
            {
              param: "periodo",
              label: t("subject.term"),
              todos: t("allTerms"),
              opciones: periodos.map((p) => ({ value: p.id, label: p.nombre })),
              enLinea: true,
            },
          ]}
        />
      </Suspense>

      <NextIntlClientProvider messages={mensajes}>
        <GestionMaterias
          materias={recortarAlTope(filas)}
          periodos={periodos}
          docentes={docentes}
          puedeEscribir={usuarioTienePermiso(usuario, "academico.escribir")}
          hayMas={hayMasQueElTope(filas)}
          hayFiltro={hayFiltro}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}

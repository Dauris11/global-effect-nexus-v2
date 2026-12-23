import type { Metadata } from "next";
import { Building2, ChevronLeft, ChevronRight, HeartHandshake, ScanSearch, Users } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { ExportarExpedientes } from "@/components/expedientes/exportar-por-estado";
import { SelectorVista } from "@/components/expedientes/filtros-expedientes";
import { SelectorOrden } from "@/components/expedientes/selector-orden";
import { VistaEmbudo } from "@/components/expedientes/vista-embudo";
import { EmptyState } from "@/components/app/empty-state";
import { FilterBar } from "@/components/app/filter-bar";
import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { PageHeader } from "@/components/app/page-header";
import { umbralDeIndice } from "@/server/academico/indice";
import { parametros } from "@/server/parametros/consultas";
import { arbolCatalogo } from "@/server/universidades/consultas";
import { NuevoExpediente } from "@/components/expedientes/nuevo-expediente";
import { ListaExpedientes } from "@/components/expedientes/lista-expedientes";
import { TarjetasExpedientes } from "@/components/expedientes/tarjetas-expedientes";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import type { Locale } from "@/i18n/routing";
import { requerirPermiso } from "@/lib/auth";
import { ESTADOS_ESTUDIANTE } from "@/lib/expedientes";
import { enlaceExpedientes, esVistaEmbudo, hayFiltros, leerConsultaExpedientes } from "@/lib/filtros-expedientes";
import { usuarioTienePermiso } from "@/lib/rbac";
import {
  conteosPorEstado,
  contarExpedientes,
  listaExpedientes,
  universidadesConConteo,
} from "@/server/expedientes/consultas";

// Leer un expediente en papel con la IA (varias páginas) puede tardar 20–40 s.
export const maxDuration = 60;

/** Filas por página. */
const POR_PAGINA = 20;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "records" });

  return { title: t("title") };
}

/**
 * Expedientes: la lista y el formulario de alta.
 *
 * Filtros, orden, vista (tarjetas o lista) y página viven en la URL
 * (`lib/filtros-expedientes.ts`); la foto de cada estudiante se ve en las dos
 * vistas.
 *
 * Entra quien tenga `expedientes.leer`: administración y `owner`. El
 * permiso se comprueba aquí y no por rol: si otro rol gana la lectura, se le
 * da en la base y aquí no hay que tocar nada.
 */
export default async function PaginaExpedientes({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale } = await params;
  const crudo = await searchParams;
  const consulta = leerConsultaExpedientes(crudo);
  // El expediente recién creado (`?nuevo=<id>`) se resalta un momento en la lista.
  const resaltarId = /^[0-9a-f-]{36}$/i.test(crudo.nuevo ?? "") ? crudo.nuevo : undefined;
  const idioma: Locale = locale === "en" ? "en" : "es";

  const usuario = await requerirPermiso("expedientes.leer");
  const puedeEscribir = usuarioTienePermiso(usuario, "expedientes.escribir");
  const t = await getTranslations({ locale, namespace: "records" });

  // Tablero y paso en lote (antes la pestaña «Reclutamiento»): sin filtros, orden ni paginación; el lote solo para quien mueve.
  if (esVistaEmbudo(consulta.vista)) {
    const enLote = consulta.vista === "lote" && puedeEscribir;

    return (
      <div className="animate-entrada space-y-6">
        <PageHeader title={t("title")} />
        <SelectorVista consulta={{ ...consulta, vista: enLote ? "lote" : "tablero" }} puedeMover={puedeEscribir} />
        <VistaEmbudo enLote={enLote} puedeMover={puedeEscribir} />
      </div>
    );
  }

  const te = await getTranslations({ locale, namespace: "export" });
  const tr = await getTranslations({ locale, namespace: "risk" });
  const tNav = await getTranslations({ locale, namespace: "nav" });

  const filtros = {
    busqueda: consulta.busqueda,
    estado: consulta.estado,
    universidad: consulta.universidad,
    situacion: consulta.situacion,
  };

  const th = await getTranslations({ locale, namespace: "historialNotas" });
  // Los conteos de chips y del selector respetan los demás filtros: así se combinan
  // universidad + estado + situación y el número dice lo que saldrá al pulsar.
  const [conteos, conteosTodos, filas, total, universidades, arbol, tc, umbral, valoresParametros, mensajes] = await Promise.all([
    conteosPorEstado(filtros),
    // Para exportar por estado: cuántos hay en cada uno, sin los filtros de pantalla.
    conteosPorEstado({}),
    listaExpedientes({
      ...filtros,
      orden: consulta.orden,
      pagina: consulta.pagina,
      porPagina: POR_PAGINA,
    }),
    contarExpedientes(filtros),
    universidadesConConteo(filtros),
    puedeEscribir ? arbolCatalogo() : Promise.resolve(null),
    getTranslations({ locale, namespace: "catalog" }),
    umbralDeIndice(),
    parametros(),
    // «Exportar por estado» y «Ordenar» son componentes cliente y leen `records`, que no viaja en el juego base.
    mensajesCliente(["records"]),
  ]);
  const minimoSecundaria = Number(valoresParametros["becas.promedio_liceo_minimo"]) || 89;

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));

  // El alta es la ÚNICA acción primaria de la página; se arma una vez y también sirve en el vacío.
  const nuevo = puedeEscribir ? <NuevoExpediente universidades={arbol?.universidades ?? []} abrirInicial={crudo.accion === "nuevo"} /> : null;

  // El estado es un desplegable junto al buscador, con TODOS los estados y su conteo (reunión del
  // 20 dic 2026): los chips solo enseñaban los estados con alguien dentro, y «postulado» o
  // «reclutado» desaparecían justo cuando se los buscaba.
  const opcionesEstado = ESTADOS_ESTUDIANTE.map((e) => ({
    value: e,
    label: t("filters.optionWithCount", { label: t(`status.${e}`), count: conteos[e] ?? 0 }),
  }));

  const enlaceNotas = consulta.universidad ? `/academico/calificaciones?universidad=${encodeURIComponent(consulta.universidad)}` : "/academico/calificaciones";
  const textoNotas = consulta.universidad ? th("upload.forUniversity", { university: consulta.universidad }) : tNav("uploadGrades");

  // Arriba para cambiar de página al llegar y abajo para no tener que volver a subir tras recorrer
  // las 20 fichas (15 dic 2026).
  const paginacion =
    totalPaginas > 1 ? (
      <div className="flex items-center gap-2">
        <PaginaBoton
          href={enlaceExpedientes(consulta, { pagina: consulta.pagina - 1 })}
          deshabilitado={consulta.pagina <= 1}
          icono={ChevronLeft}
          etiqueta={t("pagination.previous")}
        />
        <span className="texto-meta whitespace-nowrap">
          {t("pagination.page", { current: consulta.pagina, total: totalPaginas })}
        </span>
        <PaginaBoton
          href={enlaceExpedientes(consulta, { pagina: consulta.pagina + 1 })}
          deshabilitado={consulta.pagina >= totalPaginas}
          icono={ChevronRight}
          etiqueta={t("pagination.next")}
        />
      </div>
    ) : null;

  return (
    <NextIntlClientProvider messages={mensajes}>
      <div className="animate-entrada space-y-6">
        <PageHeader
          title={t("title")}
          primaryAction={nuevo}
          secondaryActions={
            <>
              <ExportarExpedientes
                conteos={ESTADOS_ESTUDIANTE.map((e) => ({ estado: e, etiqueta: t(`status.${e}`), n: conteosTodos[e] ?? 0 }))}
                documentos={[
                  { tipo: "expedientes", etiqueta: te("docs.expedientes"), params: Object.fromEntries(new URLSearchParams(enlaceExpedientes(consulta, {}).split("?")[1] ?? "")) },
                  { tipo: "riesgo", etiqueta: te("docs.riesgo") },
                ]}
              />
              {/* Lo académico de los mismos estudiantes vive en Académico: acceso directo en los dos sentidos. */}
              {puedeEscribir && (
                <Button asChild variant="outline" className="max-sm:hidden">
                  {/* Con una universidad filtrada, la carga masiva se abre ya con ella elegida. */}
                  <Link href={enlaceNotas}>
                    <ScanSearch className="size-4" />
                    {textoNotas}
                  </Link>
                </Button>
              )}
              <MenuMasAcciones
                acciones={[
                  // En el teléfono no cabe como botón: la fila de acciones se partía en tres.
                  ...(puedeEscribir ? [{ etiqueta: textoNotas, icono: <ScanSearch />, href: enlaceNotas, soloMovil: true }] : []),
                  { etiqueta: tr("title"), icono: <HeartHandshake />, href: "/estudiantes/en-riesgo" },
                  { etiqueta: tNav("tab.universities"), icono: <Building2 />, href: "/academico/universidades" },
                ]}
              />
            </>
          }
        />

        <Suspense fallback={null}>
          <FilterBar
            mostrarActivos
            placeholder={t("filters.searchPlaceholder")}
            selectores={[
              { param: "estado", label: t("filters.status"), todos: t("filters.allStatuses"), enLinea: true, opciones: opcionesEstado },
              {
                param: "universidad",
                label: t("filters.university"),
                todos: t("filters.allUniversities"),
                enLinea: true,
                opciones: universidades.map((u) => ({ value: u.universidad, label: t("filters.optionWithCount", { label: u.universidad, count: u.n }) })),
              },
            ]}
          />
        </Suspense>

        {filas.length === 0 ? (
          hayFiltros(consulta) ? (
            <EmptyState
              icon={Users}
              title={t("noMatches")}
              action={<Button asChild variant="outline"><Link href="/estudiantes/expedientes">{t("filters.clear")}</Link></Button>}
            />
          ) : nuevo ? (
            <EmptyState icon={Users} title={t("empty")} description={t("emptyHint")} action={nuevo} />
          ) : (
            <EmptyState readOnly icon={Users} title={t("empty")} description={t("emptyHint")} />
          )
        ) : (
          <>
            {/* Vista y paginación van arriba, no al final: es lo primero que se
                quiere cambiar al llegar, no lo último que se ve tras desplazar
                toda la lista. */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="texto-meta">{t("count", { count: total })}</p>

              {/* En el teléfono: cuántos y la página en una línea; orden y vista en la siguiente. */}
              <div className="flex flex-wrap items-center gap-3 max-sm:contents">
                <div className="flex items-center gap-3 max-sm:order-1 max-sm:w-full max-sm:justify-between max-sm:gap-2">
                  <SelectorOrden actual={consulta.orden} />
                  <SelectorVista consulta={consulta} puedeMover={puedeEscribir} compacto />
                </div>

                {paginacion}
              </div>
            </div>

            {consulta.vista === "tarjetas" ? (
              <TarjetasExpedientes resaltarId={resaltarId} filas={filas} idioma={idioma} puedeEscribir={puedeEscribir} umbral={umbral} minimoSecundaria={minimoSecundaria} />
            ) : (
              <ListaExpedientes consulta={consulta} resaltarId={resaltarId} filas={filas} idioma={idioma} puedeEscribir={puedeEscribir} umbral={umbral} minimoSecundaria={minimoSecundaria} />
            )}

            {paginacion && <div className="flex justify-end">{paginacion}</div>}
          </>
        )}
      </div>
    </NextIntlClientProvider>
  );
}

/** Flecha de paginación. Sin JavaScript: si está deshabilitada, ni siquiera es un enlace. */
function PaginaBoton({
  href,
  deshabilitado,
  icono: Icono,
  etiqueta,
}: {
  href: string;
  deshabilitado: boolean;
  icono: React.ComponentType<{ className?: string }>;
  etiqueta: string;
}) {
  if (deshabilitado) {
    return (
      <span className="flex size-11 items-center justify-center rounded-full border border-linea text-tinta-3/50">
        <Icono className="size-4" />
        <span className="sr-only">{etiqueta}</span>
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-label={etiqueta}
      className="flex size-11 items-center justify-center rounded-full border border-linea transition-colors hover:bg-muted"
    >
      <Icono className="size-4" />
    </Link>
  );
}

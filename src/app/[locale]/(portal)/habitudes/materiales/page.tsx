import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { GestionMateriales } from "@/components/academias/gestion-materiales";
import { HubRecursos } from "@/components/habitudes/hub-recursos";
import { SelectorMateriales, type SeccionMateriales } from "@/components/habitudes/selector-materiales";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { esTipoMaterialAcademia, TIPOS_MATERIAL_ACADEMIA } from "@/lib/academias";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { esRolTotal, usuarioTienePermiso } from "@/lib/rbac";
import { academiasParaSelector, materialesDeAcademias } from "@/server/academias/consultas";
import { listarRecursosHabitudes } from "@/server/habitudes/consultas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "materialesUnificados" });

  return { title: t("titulo") };
}

/**
 * Materiales: lo que antes eran dos pantallas (el Hub de Habitudes y los materiales de las academias), en una,
 * clasificado por ROL (pedido de la Fundación):
 *
 *   · Habitudes — diapositivas, PDF y recursos de clase (`habitudes.recursos.leer`).
 *   · Academias — guías y libros de las academias (`academico.leer`). El profesor de Habitudes no lo tiene,
 *     así que no ve los libros de la Academia de Liderazgo.
 *
 * Se entra con cualquiera de los dos permisos; la sección sale de `?ver=` y, sin él, de la primera permitida.
 */
export default async function PaginaMateriales({
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ver?: string; q?: string; academia?: string; tipo?: string }>;
}) {
  const { ver, q, academia, tipo } = await searchParams;
  const usuario = await requerirUsuario();
  const secciones: SeccionMateriales[] = [
    ...(usuarioTienePermiso(usuario, "habitudes.recursos.leer") ? (["habitudes"] as const) : []),
    ...(usuarioTienePermiso(usuario, "academico.leer") ? (["academias"] as const) : []),
  ];

  // Sin ninguno de los dos: la misma pantalla de «sin permiso» de siempre.
  if (secciones.length === 0) await requerirPermiso("habitudes.recursos.leer");

  const actual: SeccionMateriales = secciones.includes(ver as SeccionMateriales) ? (ver as SeccionMateriales) : secciones[0];
  const selector = <SelectorMateriales actual={actual} secciones={secciones} />;

  if (actual === "habitudes") {
    const [recursos, mensajes] = await Promise.all([listarRecursosHabitudes(), mensajesCliente(["habitudes", "appUi", "nav"])]);

    return (
      <NextIntlClientProvider messages={mensajes}>
        <HubRecursos
          recursosIniciales={recursos}
          usuarioId={usuario.id}
          puedeSubir={usuarioTienePermiso(usuario, "habitudes.recursos.subir")}
          puedeSupervisar={esRolTotal(usuario.rol) || usuarioTienePermiso(usuario, "habitudes.supervisar")}
          puedeVerAcademias={false}
          puedeRegistrarVisita={usuarioTienePermiso(usuario, "habitudes.evidencias.subir")}
          puedePostular={usuarioTienePermiso(usuario, "expedientes.postular")}
          subnav={selector}
        />
      </NextIntlClientProvider>
    );
  }

  const busqueda = (q ?? "").trim().slice(0, 80);
  const academiaOk = academia && UUID.test(academia) ? academia : null;
  const tipoOk = tipo && esTipoMaterialAcademia(tipo) ? tipo : null;
  const filtro = { busqueda, academiaId: academiaOk, tipo: tipoOk };
  const hayFiltro = Boolean(busqueda || academiaOk || tipoOk);

  const [materiales, todos, academias, mensajes] = await Promise.all([
    materialesDeAcademias(filtro),
    hayFiltro ? materialesDeAcademias({}) : Promise.resolve(null),
    academiasParaSelector(),
    mensajesCliente(["academies", "appUi", "estados", "nav"]),
  ]);
  const baseConteos = todos ?? materiales;
  const conteosTipo = Object.fromEntries(
    TIPOS_MATERIAL_ACADEMIA.map((valor) => [valor, baseConteos.filter((m) => m.tipo === valor).length]),
  ) as Record<(typeof TIPOS_MATERIAL_ACADEMIA)[number], number>;

  return (
    <NextIntlClientProvider messages={mensajes}>
      <GestionMateriales
        materiales={materiales}
        academias={academias}
        conteosTipo={conteosTipo}
        totalSinFiltro={baseConteos.length}
        puedeEscribir={usuarioTienePermiso(usuario, "academico.escribir")}
        puedeVerHub={false}
        hayFiltro={hayFiltro}
        subnav={selector}
      />
    </NextIntlClientProvider>
  );
}

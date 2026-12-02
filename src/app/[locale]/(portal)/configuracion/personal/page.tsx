import type { Metadata } from "next";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { FilterBar, type ChipEstado } from "@/components/app/filter-bar";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { RolBadge } from "@/components/app/rol-badge";
import { StatusBadge } from "@/components/app/status-badge";
import { AccionesFilaPersonal, FiltroRolPersonal } from "@/components/personal/gestion-cuentas";
import { InvitarPersona } from "@/components/personal/invitar-persona";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { fechaConHora } from "@/lib/fechas";
import { esRolTotal, usuarioTienePermiso } from "@/lib/rbac";
import { rolesAsignablesPor } from "@/lib/roles";
import { equipo } from "@/server/personal/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "staff" });

  return { title: t("title") };
}

type Estado = "activas" | "sin_acceso" | "inactivas";

/**
 * Personal (CRUD de usuarios del equipo dentro de Configuración):
 * lista con filtros por estado, rol y búsqueda, creación en panel lateral,
 * edición completa, activación/desactivación, recuperación, reinicio de clave
 * y eliminación segura (o desactivación cuando existe historial operativo).
 */
export default async function PaginaConfiguracionPersonal({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ estado?: string; q?: string; equipo?: string; rol?: string }>;
}) {
  const [{ locale }, { estado, q, equipo: verEquipo, rol }] = await Promise.all([
    params,
    searchParams,
  ]);
  const yo = await requerirPermiso("usuarios.administrar");
  const incluirDesarrolladores =
    verEquipo === "todos" && usuarioTienePermiso(yo, "tecnico.dev_panel");
  const puedeVerTecnico = usuarioTienePermiso(yo, "tecnico.dev_panel");

  const [t, gente, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "staff" }),
    equipo({ incluirDesarrolladores }),
    mensajesCliente(["staff", "roles"]),
  ]);

  const estadoDe = (p: (typeof gente)[number]): Estado =>
    !p.activo ? "inactivas" : p.ultimo_acceso === null ? "sin_acceso" : "activas";
  const cuenta = (e: Estado) => gente.filter((p) => estadoDe(p) === e).length;
  const chips: ChipEstado[] = [
    { value: "activas", label: t("filters.active"), count: cuenta("activas") },
    { value: "sin_acceso", label: t("filters.never"), count: cuenta("sin_acceso") },
    { value: "inactivas", label: t("filters.inactive"), count: cuenta("inactivas") },
  ];

  const texto = (q ?? "").trim().toLowerCase();
  const rolFiltro = (rol ?? "").trim();
  const rolesPresentes = [...new Set(gente.map((p) => p.rol))];

  const visibles = gente.filter((p) => {
    if (estado && estado !== "todos" && estadoDe(p) !== estado) return false;
    if (rolFiltro && rolFiltro !== "todos" && p.rol !== rolFiltro) return false;

    return (
      !texto ||
      p.nombre.toLowerCase().includes(texto) ||
      p.email.toLowerCase().includes(texto)
    );
  });

  const etiquetaEstado: Record<Estado, { status: string; label: string }> = {
    activas: { status: "activo", label: t("accountState.active") },
    sin_acceso: { status: "pendiente", label: t("accountState.never") },
    inactivas: { status: "inactivo", label: t("accountState.inactive") },
  };

  const rolesAsignables = rolesAsignablesPor(yo.rolReal);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={t("description")}
        primaryAction={
          <NextIntlClientProvider messages={mensajes}>
            <InvitarPersona roles={rolesAsignables} />
          </NextIntlClientProvider>
        }
        secondaryActions={
          <>
            {puedeVerTecnico && (
              <Link
                href={
                  incluirDesarrolladores
                    ? "/configuracion/personal"
                    : "/configuracion/personal?equipo=todos"
                }
                aria-pressed={incluirDesarrolladores}
                className="text-label text-marca-700 hover:underline"
              >
                {incluirDesarrolladores ? t("teamFoundation") : t("includeTech")}
              </Link>
            )}
            {esRolTotal(yo.rolReal) && (
              <Link href="/configuracion/permisos" className="text-label text-marca-700 hover:underline">
                {t("permissionsLink")}
              </Link>
            )}
            <Link href="/reportes/personal" className="text-label text-marca-700 hover:underline">
              {t("reportsLink")}
            </Link>
          </>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <Suspense fallback={null}>
            <FilterBar
              chips={chips}
              totalChips={gente.length}
              placeholder={t("searchPlaceholder")}
              chipParam="estado"
            />
          </Suspense>
        </div>

        <NextIntlClientProvider messages={mensajes}>
          <div className="shrink-0 self-start sm:self-center">
            <FiltroRolPersonal roles={rolesPresentes} rolActual={rolFiltro} />
          </div>
        </NextIntlClientProvider>
      </div>

      {visibles.length === 0 ? (
        <EmptyState icon={Users} title={t("empty")} description={t("inviteHint")} readOnly />
      ) : (
        <NextIntlClientProvider messages={mensajes}>
          <div className="overflow-x-auto rounded-card border border-linea bg-card">
            <table className="w-full text-sm">
              <thead className="text-meta border-b border-linea text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">{t("column.person")}</th>
                  <th className="px-4 py-3 font-medium">{t("column.role")}</th>
                  <th className="px-4 py-3 font-medium">{t("column.status")}</th>
                  <th className="px-4 py-3 font-medium">{t("column.lastAccess")}</th>
                  <th className="px-4 py-3 text-right font-medium">{t("col.priorities")}</th>
                  <th className="px-4 py-3 text-right font-medium">{t("column.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {visibles.map((p) => {
                  const e = etiquetaEstado[estadoDe(p)];

                  return (
                    <tr key={p.id} className="hover:bg-muted/40">
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/configuracion/personal/${p.id}`}
                          className="block font-semibold text-tinta hover:underline"
                        >
                          {p.nombre}
                        </Link>
                        <span className="text-meta block">{p.email}</span>
                        {p.descripcion && (
                          <span className="text-meta block max-w-xs truncate">{p.descripcion}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <RolBadge rol={p.rol} />
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={e.status} label={e.label} />
                      </td>
                      <td className="text-meta px-4 py-2.5">
                        {p.ultimo_acceso
                          ? fechaConHora(p.ultimo_acceso, null, locale === "en" ? "en" : "es")
                          : t("never")}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {p.prioridades_abiertas}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <AccionesFilaPersonal
                          persona={p}
                          roles={rolesAsignables}
                          esYo={p.id === yo.id}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </NextIntlClientProvider>
      )}
    </PageContainer>
  );
}

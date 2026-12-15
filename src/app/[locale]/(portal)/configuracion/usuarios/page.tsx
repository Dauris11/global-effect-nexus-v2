import type { Metadata } from "next";
import { Suspense } from "react";
import { Users } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { FilterBar, type ChipEstado } from "@/components/app/filter-bar";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { RolBadge } from "@/components/app/rol-badge";
import { StatusBadge } from "@/components/app/status-badge";
import { PersonaConFoto } from "@/components/app/avatar-persona";
import { FiltroTipoCuenta } from "@/components/personal/filtro-tipo-cuenta";
import { AccionesFilaPersonal, FiltroRolPersonal } from "@/components/personal/gestion-cuentas";
import { InvitarPersona } from "@/components/personal/invitar-persona";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { fechaConHora } from "@/lib/fechas";
import { esRolTotal, usuarioTienePermiso } from "@/lib/rbac";
import { rolesAsignablesPor } from "@/lib/roles";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import { equipo, type EstadoCuentaUsuario } from "@/server/personal/consultas";

import { Paginado } from "@/components/app/paginado";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "staff" });

  return { title: t("title") };
}

const ESTADOS: readonly EstadoCuentaUsuario[] = ["activo", "sin_estrenar", "sin_uso", "suspendido"];

/**
 * Usuarios (antes «Personal»): TODAS las cuentas, el equipo, los becados y los estudiantes externos de 360.
 * Filtros por estado (activo, sin estrenar, sin uso, suspendido), rol, tipo y búsqueda; alta en panel lateral
 * (personal o externo), edición, suspensión con motivo, recuperación, reinicio de clave y borrado seguro.
 * Los permisos por persona se ajustan en Configuración › Permisos (pestaña «Por persona»).
 */
export default async function PaginaConfiguracionPersonal({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ estado?: string; q?: string; equipo?: string; rol?: string; tipo?: string }>;
}) {
  const [{ locale }, { estado, q, equipo: verEquipo, rol, tipo }] = await Promise.all([
    params,
    searchParams,
  ]);
  const yo = await requerirPermiso("usuarios.administrar");
  const incluirDesarrolladores =
    verEquipo === "todos" && usuarioTienePermiso(yo, "tecnico.dev_panel");
  const puedeVerTecnico = usuarioTienePermiso(yo, "tecnico.dev_panel");

  const [t, gente, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "staff" }),
    equipo({ incluirDesarrolladores, incluirEstudiantes: true }),
    mensajesCliente(["staff", "roles"]),
  ]);

  const chips: ChipEstado[] = ESTADOS.map((e) => ({
    value: e,
    label: t(`accountStates.${e}`),
    count: gente.filter((p) => p.estado_cuenta === e).length,
  }));

  const texto = (q ?? "").trim().toLowerCase();
  const rolFiltro = (rol ?? "").trim();
  const tipoFiltro = (tipo ?? "").trim();
  const rolesPresentes = [...new Set(gente.map((p) => p.rol))];

  const visibles = gente.filter((p) => {
    if (estado && estado !== "todos" && p.estado_cuenta !== estado) return false;
    if (rolFiltro && rolFiltro !== "todos" && p.rol !== rolFiltro) return false;
    if (tipoFiltro && tipoFiltro !== "todos" && p.tipo !== tipoFiltro) return false;

    return (
      !texto ||
      p.nombre.toLowerCase().includes(texto) ||
      p.email.toLowerCase().includes(texto)
    );
  });

  const rolesAsignables = rolesAsignablesPor(yo.rolReal);

  return (
    <PageContainer ancho className="space-y-6">
      <PageHeader
        title={t("title")}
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
                    ? "/configuracion/usuarios"
                    : "/configuracion/usuarios?equipo=todos"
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
          <div className="flex shrink-0 flex-wrap gap-2 self-start sm:self-center">
            <FiltroTipoCuenta actual={tipoFiltro} />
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
                  <th className="px-4 py-3 font-medium">{t("column.lastActivity")}</th>
                  <th className="px-4 py-3 text-right font-medium">{t("col.priorities")}</th>
                  <th className="px-4 py-3 text-right font-medium">{t("column.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                <Paginado>{visibles.map((p) => {
                  return (
                    <tr key={p.id} className="hover:bg-muted/40">
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/configuracion/usuarios/${p.id}`}
                          className="block max-w-xs font-semibold text-tinta hover:underline"
                        >
                          <PersonaConFoto nombre={p.nombre} url={urlDeAvatar(p.foto)} secundario={p.email} />
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <RolBadge rol={p.rol} />
                          {p.tipo !== "interno" && (
                            <span className="text-meta">{t(`kind.${p.tipo}`)}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={p.estado_cuenta} />
                        {p.estado_cuenta === "suspendido" && p.suspendido_motivo && (
                          <span className="text-meta block max-w-[14rem] truncate" title={p.suspendido_motivo}>
                            {p.suspendido_motivo}
                          </span>
                        )}
                      </td>
                      <td className="text-meta px-4 py-2.5">
                        {p.ultima_actividad
                          ? fechaConHora(p.ultima_actividad, null, locale === "en" ? "en" : "es")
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
                })}</Paginado>
              </tbody>
            </table>
          </div>
        </NextIntlClientProvider>
      )}
    </PageContainer>
  );
}

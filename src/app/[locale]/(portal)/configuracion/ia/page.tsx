import type { Metadata } from "next";
import {
  BarChart3,
  BookOpen,
  Bot,
  CheckCheck,
  Coins,
  Eye,
  EyeOff,
  Gauge,
  Pencil,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { ConsolaConsumoIA } from "@/components/ia-admin/consola-consumo-ia";
import { PanelIATokens } from "@/components/ejecutivo/panel-ia-tokens";
import { FormularioDocumento } from "@/components/ia-admin/formulario-documento";
import { EditorAgente, FormularioCuota, FormularioPrecio } from "@/components/ia-admin/formularios-uso";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Link, redirect } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { fechaConHora } from "@/lib/fechas";
import { AGENTES_CLAVES } from "@/lib/ia-conocimiento";
import { PILDORA_FILTRO, TARJETA } from "@/lib/paleta";
import { PORTAL_POR_ROL, esRol, esRolTotal, usuarioTienePermiso, type Rol } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { anularCuota, eliminarCuota } from "@/server/ia/acciones-admin";
import {
  alternarDocumento,
  eliminarDocumento,
  marcarVerificado,
} from "@/server/ia/acciones-conocimiento";
import { verificarCadena } from "@/server/ia/cadena";
import {
  accionesRecientes,
  agentes,
  consumoPorAgente,
  consumoPorDia,
  consumoPorModelo,
  consumoPorRol,
  consumoYLimitesPorUsuario,
  cuotas,
  desgloseConsumoIA,
  documentosDeConocimiento,
  panelMedicionesIA,
  precios,
  resumenDelMesDetalle,
} from "@/server/ia/consultas-admin";
import { agentesGestionables, puedeGestionarAgentes } from "@/server/ia/permisos-conocimiento";
import { parametros } from "@/server/parametros/consultas";

import { Paginado } from "@/components/app/paginado";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "iaAdmin" });

  return { title: t("hub.title") };
}

type PestanaIA = "parametros" | "conocimiento" | "consumo";

/**
 * Centro unificado de configuración de Elly AI (`/configuracion/ia`):
 *   · Parámetros y agentes (`owner` y `developer`): instrucciones, modo Acciones,
 *     pasos máximos, estilo de respuesta, límites por hora, activo y cuotas.
 *   · Conocimiento (`owner`, `developer`, `admin`, `contabilidad`): base RAG por agente.
 *   · Consumo y precios (`owner` y `developer`): uso, desglose, límites por usuario,
 *     tarifas de modelos y cadena de auditoría SHA-256.
 */
export default async function PaginaIA({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string; rango?: string; agrupar?: string; n?: string; unidad?: string }>;
}) {
  const { locale } = await params;
  const { tab, rango, agrupar, n, unidad } = await searchParams;
  const usuario = await requerirUsuario();

  const puedeAdministrarIA =
    esRolTotal(usuario.rol) ||
    usuarioTienePermiso(usuario, "tecnico.ia") ||
    usuarioTienePermiso(usuario, "ia.administrar");
  const visiblesConocimiento = agentesGestionables(usuario);
  const puedeVerConocimiento =
    visiblesConocimiento === null || visiblesConocimiento.length > 0;

  if (!puedeAdministrarIA && !puedeVerConocimiento) {
    redirect({ href: PORTAL_POR_ROL[usuario.rol], locale });
  }

  const pestanasDisponibles: PestanaIA[] = [
    ...(puedeAdministrarIA ? (["consumo"] as const) : []),
    ...(puedeAdministrarIA ? (["parametros"] as const) : []),
    ...(puedeVerConocimiento ? (["conocimiento"] as const) : []),
  ];

  const activa: PestanaIA = pestanasDisponibles.includes(tab as PestanaIA)
    ? (tab as PestanaIA)
    : pestanasDisponibles[0];

  const [t, tRoles, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "iaAdmin" }),
    getTranslations({ locale, namespace: "roles" }),
    mensajesCliente(["iaAdmin", "executive", "roles", "estados"]),
  ]);

  const nombreAgente = (clave: string) =>
    t.has(`agentNames.${clave}`) ? t(`agentNames.${clave}`) : clave;

  const ICONO_PESTANA = {
    consumo: BarChart3,
    parametros: SlidersHorizontal,
    conocimiento: BookOpen,
  } as const;

  const renderPestanas = (extraClass?: string) =>
    pestanasDisponibles.length > 1 ? (
      <nav aria-label={t("hub.tabsLabel")} className={cn("flex flex-wrap gap-2", extraClass)}>
        {pestanasDisponibles.map((p) => {
          const Icono = ICONO_PESTANA[p];
          return (
            <Link
              key={p}
              href={`/configuracion/ia?tab=${p}`}
              aria-current={activa === p ? "page" : undefined}
              className={cn(
                PILDORA_FILTRO.base,
                activa === p ? PILDORA_FILTRO.activa : PILDORA_FILTRO.inactiva,
              )}
            >
              <Icono className="size-4" aria-hidden />
              {t(`hub.tab.${p}`)}
            </Link>
          );
        })}
      </nav>
    ) : null;

  return (
    <div className="animate-entrada space-y-6 pb-10">
      {activa !== "consumo" && <PageHeader title={t("hub.configTitle")} />}

      <NextIntlClientProvider messages={mensajes}>
        {activa === "consumo" && puedeAdministrarIA ? (
          <div className="space-y-5">
            <SeccionConsumo
              rango={rango}
              agrupar={agrupar}
              n={n ? Number(n) : undefined}
              unidad={unidad}
            />
            {renderPestanas("border-t border-linea pt-4")}
          </div>
        ) : (
          <>
            {renderPestanas()}

            {activa === "parametros" && puedeAdministrarIA && (
              <SeccionParametros
                idioma={usuario.idioma}
                locale={locale}
                t={t}
                tRoles={tRoles}
                nombreAgente={nombreAgente}
              />
            )}

            {activa === "conocimiento" && puedeVerConocimiento && (
              <SeccionConocimiento
                usuario={usuario}
                visibles={visiblesConocimiento}
                t={t}
                nombreAgente={nombreAgente}
              />
            )}
          </>
        )}
      </NextIntlClientProvider>
    </div>
  );
}

const ROLE_ALIAS: Record<string, Rol> = {
  super_admin: "owner",
  colaborador: "chofer",
};

function formatearRolesAgente(
  roles: readonly string[],
  tRoles: Awaited<ReturnType<typeof getTranslations>>,
): string {
  const normalizados = [
    ...new Set(
      roles
        .map((r) => (esRol(r) ? r : ROLE_ALIAS[r]))
        .filter((r): r is Rol => Boolean(r)),
    ),
  ];
  return normalizados.map((r) => tRoles(r)).join(", ");
}

async function SeccionParametros({
  idioma,
  locale,
  t,
  tRoles,
  nombreAgente,
}: {
  idioma: "es" | "en";
  locale: string;
  t: Awaited<ReturnType<typeof getTranslations>>;
  tRoles: Awaited<ReturnType<typeof getTranslations>>;
  nombreAgente: (clave: string) => string;
}) {
  const [
    listaAgentes,
    listaCuotas,
    resumen,
    porDia,
    porRol,
    porAgente,
    porModelo,
    usuarios,
    desglose,
    listaPrecios,
  ] = await Promise.all([
    agentes(),
    cuotas(),
    resumenDelMesDetalle(),
    consumoPorDia(30),
    consumoPorRol(),
    consumoPorAgente(),
    consumoPorModelo(),
    consumoYLimitesPorUsuario(),
    desgloseConsumoIA(),
    precios(),
  ]);
  const numero = new Intl.NumberFormat(locale);

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
            <Bot className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-section text-tinta">{t("agents.title")}</h2>
            <p className="text-meta">{t("hub.agentsHint")}</p>
          </div>
        </div>
        <div className="space-y-2.5">
          {listaAgentes.map((a) => (
            <EditorAgente
              key={a.clave}
              clave={a.clave}
              nombre={nombreAgente(a.clave)}
              roles={formatearRolesAgente(a.roles, tRoles)}
              instrucciones={a.instrucciones ?? ""}
              modelo={a.modelo ?? ""}
              maxTokens={a.maxTokens}
              limiteHora={a.limiteHora}
              permiteAcciones={a.permiteAcciones}
              maxPasosAccion={a.maxPasosAccion}
              estiloRespuesta={a.estiloRespuesta}
              activo={a.activo}
            />
          ))}
        </div>
      </div>

      <Card className={TARJETA.contenido}>
        <CardContent className="space-y-4 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
              <Gauge className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-section text-tinta">{t("quotas.title")}</h2>
              <p className="text-meta">{t("quotas.hint")}</p>
            </div>
          </div>

          {listaCuotas.length > 0 && (
            <ul className="divide-linea divide-y">
              {listaCuotas.map((c) => {
                const quienNormalizado = c.alcance === "rol" ? ROLE_ALIAS[c.quien] ?? c.quien : c.quien;
                const quienTexto =
                  c.alcance === "rol" && esRol(quienNormalizado)
                    ? tRoles(quienNormalizado)
                    : c.quien;
                return (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="font-medium text-tinta">{quienTexto}</span>
                      <span className="text-meta tabular-nums">
                        · {numero.format(c.tokensMes)} · {t("quotas.warnShort", { pct: c.avisoPct })}
                      </span>
                      {c.anuladaHasta && (
                        <StatusBadge
                          status="pendiente"
                          label={t("quotas.overriddenUntil", { fecha: fechaConHora(c.anuladaHasta, null, idioma) })}
                        />
                      )}
                    </span>
                    <span className="flex items-center gap-2">
                      <form action={anularCuota} className="flex items-center gap-1">
                        <input type="hidden" name="id" value={c.id} />
                        <input type="number" name="dias" defaultValue={7} min={1} max={90} aria-label={t("quotas.days")} className="campo w-16 tabular-nums" />
                        <Button type="submit" variant="secondary" size="sm">{t("quotas.override")}</Button>
                      </form>
                      <form action={eliminarCuota}>
                        <input type="hidden" name="id" value={c.id} />
                        <Button type="submit" variant="ghost" size="sm">{t("quotas.remove")}</Button>
                      </form>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <FormularioCuota />
        </CardContent>
      </Card>

      <PanelIATokens
        resumen={resumen}
        porDia={porDia}
        porRol={porRol}
        porAgente={porAgente}
        porModelo={porModelo}
        usuarios={usuarios}
        cuotasRol={listaCuotas}
        desglose={desglose}
      />

      <Card className={TARJETA.contenido}>
        <CardContent className="space-y-4 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
              <Coins className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-section text-tinta">{t("prices.title")}</h2>
              <p className="text-meta">{t("prices.hint")}</p>
            </div>
          </div>

          {listaPrecios.length > 0 && (
            <ul className="divide-linea divide-y">
              <Paginado como="item">{listaPrecios.map((p) => (
                <li key={p.modelo} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm">
                  <span className="font-mono font-medium">{p.modelo}</span>
                  <span className="text-meta tabular-nums">
                    {t("prices.line", { entrada: p.entrada, salida: p.salida, cache: p.cache })}
                  </span>
                </li>
              ))}</Paginado>
            </ul>
          )}

          <FormularioPrecio />
        </CardContent>
      </Card>
    </div>
  );
}

async function SeccionConocimiento({
  usuario,
  visibles,
  t,
  nombreAgente,
}: {
  usuario: Awaited<ReturnType<typeof requerirUsuario>>;
  visibles: readonly string[] | null;
  t: Awaited<ReturnType<typeof getTranslations>>;
  nombreAgente: (clave: string) => string;
}) {
  const [documentos, valsParametros] = await Promise.all([
    documentosDeConocimiento(visibles),
    parametros(),
  ]);
  const dias = Number(valsParametros["asistente.dias_sin_verificar"]);
  const agentesDisponibles = (visibles ?? AGENTES_CLAVES).map((clave) => ({
    clave,
    nombre: nombreAgente(clave),
  }));

  return (
    <div className="space-y-8">
      <Card className={TARJETA.contenido}>
        <CardContent className="space-y-4 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
              <Upload className="size-4" aria-hidden />
            </span>
            <h2 className="text-section text-tinta">{t("knowledge.newDoc")}</h2>
          </div>
          <FormularioDocumento agentes={agentesDisponibles} />
        </CardContent>
      </Card>

      <section className="space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
            <BookOpen className="size-4" aria-hidden />
          </span>
          <h2 className="text-section text-tinta">{t("knowledge.docs")}</h2>
        </div>

        {documentos.length === 0 ? (
          <EmptyState icon={BookOpen} title={t("knowledge.emptyTitle")} readOnly />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {documentos.map((doc) => (
              <Card key={doc.documentoId} className={TARJETA.contenido}>
                <CardContent className="space-y-3 pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-tinta">{doc.titulo}</p>
                      <p className="text-meta">
                        {doc.fuente}
                        {doc.version ? ` · ${t("knowledge.versionShort", { v: doc.version })}` : ""}
                        {" · "}
                        {t("knowledge.fragments", { n: doc.fragmentos })}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!doc.activo && <StatusBadge status="inactivo" label={t("knowledge.disabled")} />}
                      {doc.sinVerificar ? (
                        <StatusBadge status="pendiente" label={t("knowledge.stale", { dias })} />
                      ) : (
                        <StatusBadge
                          status="activo"
                          label={t("knowledge.verifiedShort", { fecha: doc.verificadoEl ?? "" })}
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {doc.agentes.map((a) => (
                      <Badge key={a} variant="outline">{nombreAgente(a)}</Badge>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-linea pt-3">
                    {puedeGestionarAgentes(usuario, doc.agentes) && (
                      <Button asChild variant="secondary" size="sm">
                        <Link href={`/configuracion/conocimiento/${doc.documentoId}`}>
                          <Pencil className="size-4" />
                          {t("knowledge.edit")}
                        </Link>
                      </Button>
                    )}
                    <AccionDocumento accion={marcarVerificado} id={doc.documentoId} icono={<CheckCheck className="size-4" />} texto={t("knowledge.markVerified")} />
                    <AccionDocumento
                      accion={alternarDocumento}
                      id={doc.documentoId}
                      icono={doc.activo ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      texto={doc.activo ? t("knowledge.disable") : t("knowledge.enable")}
                    />
                    <AccionDocumento accion={eliminarDocumento} id={doc.documentoId} icono={<Trash2 className="size-4" />} texto={t("knowledge.delete")} />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

async function SeccionConsumo({
  rango,
  agrupar,
  n,
  unidad,
}: {
  rango?: string;
  agrupar?: string;
  n?: number;
  unidad?: string;
}) {
  const [mediciones, listaPrecios, cadena] = await Promise.all([
    panelMedicionesIA({ rango, agrupar, n, unidad }),
    precios(),
    verificarCadena(),
  ]);

  return <ConsolaConsumoIA datos={mediciones} precios={listaPrecios} cadena={{ ok: cadena.ok, filas: cadena.filas }} />;
}

function AccionDocumento({
  accion,
  id,
  icono,
  texto,
}: {
  accion: (datos: FormData) => Promise<void>;
  id: string;
  icono: React.ReactNode;
  texto: string;
}) {
  return (
    <form action={accion}>
      <input type="hidden" name="documento" value={id} />
      <Button type="submit" variant="outline" size="sm">
        {icono}
        {texto}
      </Button>
    </form>
  );
}

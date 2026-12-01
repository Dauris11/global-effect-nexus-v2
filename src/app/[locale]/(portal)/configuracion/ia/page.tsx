import type { Metadata } from "next";
import {
  BookOpen,
  CheckCheck,
  Eye,
  EyeOff,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PanelIATokens } from "@/components/ejecutivo/panel-ia-tokens";
import { FormularioDocumento } from "@/components/ia-admin/formulario-documento";
import { EditorAgente, FormularioCuota, FormularioPrecio } from "@/components/ia-admin/formularios-uso";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Link, redirect } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { fechaConHora } from "@/lib/fechas";
import { AGENTES_CLAVES } from "@/lib/ia-conocimiento";
import { PILDORA_FILTRO, TARJETA } from "@/lib/paleta";
import { PORTAL_POR_ROL, esRolTotal, usuarioTienePermiso } from "@/lib/rbac";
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
  precios,
  resumenDelMesDetalle,
} from "@/server/ia/consultas-admin";
import { agentesGestionables, puedeGestionarAgentes } from "@/server/ia/permisos-conocimiento";
import { parametros } from "@/server/parametros/consultas";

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
  searchParams: Promise<{ tab?: string }>;
}) {
  const { locale } = await params;
  const { tab } = await searchParams;
  const usuario = await requerirUsuario();

  const puedeAdministrarIA =
    esRolTotal(usuario.rol) || usuarioTienePermiso(usuario, "tecnico.ia");
  const visiblesConocimiento = agentesGestionables(usuario);
  const puedeVerConocimiento =
    visiblesConocimiento === null || visiblesConocimiento.length > 0;

  if (!puedeAdministrarIA && !puedeVerConocimiento) {
    redirect({ href: PORTAL_POR_ROL[usuario.rol], locale });
  }

  const pestanasDisponibles: PestanaIA[] = [
    ...(puedeAdministrarIA ? (["parametros"] as const) : []),
    ...(puedeVerConocimiento ? (["conocimiento"] as const) : []),
    ...(puedeAdministrarIA ? (["consumo"] as const) : []),
  ];

  const activa: PestanaIA = pestanasDisponibles.includes(tab as PestanaIA)
    ? (tab as PestanaIA)
    : pestanasDisponibles[0];

  const [t, tRoles, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "iaAdmin" }),
    getTranslations({ locale, namespace: "roles" }),
    mensajesCliente(["iaAdmin", "executive", "roles"]),
  ]);

  const nombreAgente = (clave: string) =>
    t.has(`agentNames.${clave}`) ? t(`agentNames.${clave}`) : clave;

  return (
    <div className="animate-entrada space-y-6 pb-10">
      <EncabezadoPagina titulo={t("hub.title")} subtitulo={t("hub.subtitle")} />

      {pestanasDisponibles.length > 1 && (
        <nav aria-label={t("hub.tabsLabel")} className="flex flex-wrap gap-2">
          {pestanasDisponibles.map((p) => (
            <Link
              key={p}
              href={`/configuracion/ia?tab=${p}`}
              aria-current={activa === p ? "page" : undefined}
              className={cn(
                PILDORA_FILTRO.base,
                activa === p ? PILDORA_FILTRO.activa : PILDORA_FILTRO.inactiva,
              )}
            >
              {t(`hub.tab.${p}`)}
            </Link>
          ))}
        </nav>
      )}

      <NextIntlClientProvider messages={mensajes}>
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

        {activa === "consumo" && puedeAdministrarIA && (
          <SeccionConsumo
            idioma={usuario.idioma}
            locale={locale}
            t={t}
            nombreAgente={nombreAgente}
          />
        )}
      </NextIntlClientProvider>
    </div>
  );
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
  const [listaAgentes, listaCuotas] = await Promise.all([agentes(), cuotas()]);
  const numero = new Intl.NumberFormat(locale);

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div>
          <p className="texto-titulo-tarjeta">{t("agents.title")}</p>
          <p className="texto-meta">{t("hub.agentsHint")}</p>
        </div>
        {listaAgentes.map((a) => (
          <EditorAgente
            key={a.clave}
            clave={a.clave}
            nombre={nombreAgente(a.clave)}
            roles={a.roles.map((r) => tRoles(r as never)).join(", ")}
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

      <Card className={TARJETA.contenido}>
        <CardContent className="space-y-4 pt-5">
          <div>
            <p className="texto-titulo-tarjeta">{t("quotas.title")}</p>
            <p className="texto-meta">{t("quotas.hint")}</p>
          </div>

          {listaCuotas.length > 0 && (
            <ul className="divide-linea divide-y">
              {listaCuotas.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[15px]">
                  <span className="min-w-0">
                    {c.alcance === "rol" ? tRoles(c.quien as never) : c.quien}
                    <span className="texto-meta"> · {numero.format(c.tokensMes)} · {t("quotas.warnShort", { pct: c.avisoPct })}</span>
                    {c.anuladaHasta && (
                      <Badge variant="neutra" className="ml-2">
                        {t("quotas.overriddenUntil", { fecha: fechaConHora(c.anuladaHasta, null, idioma) })}
                      </Badge>
                    )}
                  </span>
                  <span className="flex items-center gap-2">
                    <form action={anularCuota} className="flex items-center gap-1">
                      <input type="hidden" name="id" value={c.id} />
                      <input type="number" name="dias" defaultValue={7} min={1} max={90} aria-label={t("quotas.days")} className="border-linea-fuerte h-9 w-16 rounded-control border px-2 text-sm" />
                      <Button type="submit" variant="outline" size="sm">{t("quotas.override")}</Button>
                    </form>
                    <form action={eliminarCuota}>
                      <input type="hidden" name="id" value={c.id} />
                      <Button type="submit" variant="ghost" size="sm">{t("quotas.remove")}</Button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <FormularioCuota />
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
          <p className="texto-titulo-tarjeta">{t("knowledge.newDoc")}</p>
          <FormularioDocumento agentes={agentesDisponibles} />
        </CardContent>
      </Card>

      <section className="space-y-3">
        <p className="texto-titulo-seccion">{t("knowledge.docs")}</p>

        {documentos.length === 0 ? (
          <EstadoVacio icono={BookOpen} titulo={t("knowledge.emptyTitle")} />
        ) : (
          documentos.map((doc) => (
            <Card key={doc.documentoId} className={TARJETA.contenido}>
              <CardContent className="space-y-3 pt-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold">{doc.titulo}</p>
                    <p className="texto-meta">
                      {doc.fuente}
                      {doc.version ? ` · ${t("knowledge.versionShort", { v: doc.version })}` : ""}
                      {" · "}
                      {t("knowledge.fragments", { n: doc.fragmentos })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!doc.activo && <Badge variant="neutra">{t("knowledge.disabled")}</Badge>}
                    {doc.sinVerificar ? (
                      <Badge variant="solida" className="gap-1">
                        <TriangleAlert className="size-3" />
                        {t("knowledge.stale", { dias })}
                      </Badge>
                    ) : (
                      <Badge variant="marca">
                        {t("knowledge.verifiedShort", { fecha: doc.verificadoEl ?? "" })}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {doc.agentes.map((a) => (
                    <Badge key={a} variant="outline">{nombreAgente(a)}</Badge>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  {puedeGestionarAgentes(usuario, doc.agentes) && (
                    <Button asChild variant="outline" size="sm">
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
          ))
        )}
      </section>
    </div>
  );
}

async function SeccionConsumo({
  idioma,
  t,
  nombreAgente,
}: {
  idioma: "es" | "en";
  locale: string;
  t: Awaited<ReturnType<typeof getTranslations>>;
  nombreAgente: (clave: string) => string;
}) {
  const [
    resumen,
    porDia,
    porRol,
    porAgente,
    porModelo,
    usuarios,
    listaCuotas,
    desglose,
    listaPrecios,
    acciones,
    cadena,
  ] = await Promise.all([
    resumenDelMesDetalle(),
    consumoPorDia(30),
    consumoPorRol(),
    consumoPorAgente(),
    consumoPorModelo(),
    consumoYLimitesPorUsuario(),
    cuotas(),
    desgloseConsumoIA(),
    precios(),
    accionesRecientes(),
    verificarCadena(),
  ]);

  return (
    <div className="space-y-8">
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
          <div>
            <p className="texto-titulo-tarjeta">{t("prices.title")}</p>
            <p className="texto-meta">{t("prices.hint")}</p>
          </div>

          {listaPrecios.length > 0 && (
            <ul className="divide-linea divide-y">
              {listaPrecios.map((p) => (
                <li key={p.modelo} className="flex flex-wrap justify-between gap-2 py-2 text-[15px]">
                  <span className="font-medium">{p.modelo}</span>
                  <span className="texto-meta">
                    {t("prices.line", { entrada: p.entrada, salida: p.salida, cache: p.cache })}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <FormularioPrecio />
        </CardContent>
      </Card>

      <Card className={TARJETA.contenido}>
        <CardContent className="space-y-3 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="texto-titulo-tarjeta">{t("actions.title")}</p>
            <p className="flex items-center gap-1.5 text-sm font-medium">
              {cadena.ok ? <ShieldCheck className="text-marca-600 size-4" /> : <ShieldAlert className="size-4" />}
              {cadena.ok ? t("actions.chainOk", { n: cadena.filas }) : t("actions.chainBroken")}
            </p>
          </div>

          {acciones.length === 0 ? (
            <p className="texto-meta">{t("actions.empty")}</p>
          ) : (
            <ul className="divide-linea divide-y">
              {acciones.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[15px]">
                  <span className="min-w-0">
                    <span className="font-medium">{a.herramienta}</span>
                    <span className="texto-meta"> · {a.persona} · {nombreAgente(a.agente)}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="texto-meta">{fechaConHora(a.cuando, null, idioma)}</span>
                    <Badge variant="neutra">{a.deshecha ? t("actions.state.deshecha") : t(`actions.state.${a.estado}`)}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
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

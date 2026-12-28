import { esRolTotal, usuarioTienePermiso, usuarioTieneAlgunPermiso } from "@/lib/rbac";
import type { Metadata } from "next";
import { CalendarDays, CheckCircle2, ChevronRight, Hourglass } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { StatusBadge } from "@/components/app/status-badge";
import { InicioDocente, InicioEstudiante, InicioHabitudes } from "@/components/inicio/inicio-roles";
import { BannerSaludo } from "@/components/inicio/banner-saludo";
import { LateralInicio } from "@/components/inicio/lateral";
import { PropuestasElly } from "@/components/inicio/propuestas-elly";
import { BotonCrear } from "@/components/prioridades/boton-crear";
import { ListaDePrioridades } from "@/components/prioridades/lista-prioridades";
import { variantesBoton } from "@/components/ui/button-variantes";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { Link } from "@/i18n/navigation";
import { requerirUsuario } from "@/lib/auth";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { fechaCorta, franjaDelDia } from "@/lib/fechas";
import { accesosDe, botonPrimarioDe } from "@/lib/prioridades/rapidas";
import { soloLoMio } from "@/lib/prioridades/types";
import { cn } from "@/lib/utils";
import {
  agendaDeHoy,
  cifrasContables,
  contextoInstitucional,
  equipoConVencidas,
  proyectosQueLidero,
} from "@/server/prioridades/inicio";
import { prioridadesDe } from "@/server/prioridades/motor";
import { usuarioSesionDe } from "@/server/prioridades/suplantar";

import { Paginado } from "@/components/app/paginado";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "priorities" });

  return { title: t("title") };
}

type Vista = "mias" | "esperando" | "equipo";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Inicio de TODOS los roles: ni cifras ni gráficos, sino lo que esta persona tiene que hacer, por
 * urgencia y con el botón para hacerlo (motor en `src/server/prioridades`). Una frase resume el día,
 * a la izquierda va la lista y a la derecha la agenda, los accesos y los proyectos que lidero.
 * Contabilidad suma una fila de tres cifras: es la única excepción.
 *
 * `?persona=<id>` (solo dirección, de LECTURA) muestra las prioridades de alguien del equipo, sin
 * botones que actúen: las acciones siempre las ejecuta quien tiene la sesión.
 */
export default async function PaginaInicio({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ vista?: string; persona?: string }>;
}) {
  const [{ locale }, { vista: vistaPedida, persona }] = await Promise.all([params, searchParams]);
  // Traducciones y mensajes no dependen de la sesión: se piden a la vez que ella.
  const mensajesP = mensajesExtra(["priorities", "estados"]);
  const [real, t0] = await Promise.all([requerirUsuario(), getTranslations({ locale, namespace: "priorities" })]);

  const esDireccion = esRolTotal(real.rolReal);
  const ajeno = esDireccion && persona && UUID.test(persona) ? await usuarioSesionDe(persona, { observador: real.rolReal }) : null;
  const usuario = ajeno ?? real;
  const vista: Vista = vistaPedida === "esperando" ? "esperando" : vistaPedida === "equipo" && real.rol === "owner" && !ajeno ? "equipo" : "mias";

  const rol = usuario.rol;
  const atras = ajeno ? (
    <Link href="/inicio?vista=equipo" className={variantesBoton({ variant: "secondary" })}>
      {t0("team.back")}
    </Link>
  ) : undefined;
  const saludoTexto = t0(`greeting.${franjaDelDia()}`, { nombre: usuario.nombre.split(" ")[0] });

  // Docente, estudiante y Habitudes tienen su propia composición. Se desvían ANTES de pedir agenda,
  // proyectos o cifras (que no usan o piden ellos mismos) y reciben la lista como promesa: así sus
  // consultas corren a la vez que el motor de prioridades, en lugar de esperar a que termine.
  // Una cuenta «solo cartas» conserva su rol, pero ya no da clases ni visita liceos: le toca el inicio general.
  const daClases = rol === "docente" && usuarioTienePermiso(usuario, "docencia.impartir");
  const deHabitudes = (rol === "habitudes" || rol === "dir_habitudes") && usuarioTieneAlgunPermiso(usuario, ["habitudes.evidencias.subir", "habitudes.supervisar", "expedientes.postular"]);

  if (daClases || rol === "estudiante" || deHabitudes) {
    const propsRol = { usuario, lista: prioridadesDe(usuario).then(soloLoMio), locale, mensajes: await mensajesP, saludo: saludoTexto, soloLectura: Boolean(ajeno), atras };
    if (rol === "docente") return <InicioDocente {...propsRol} />;
    if (rol === "estudiante") return <InicioEstudiante {...propsRol} />;
    return <InicioHabitudes {...propsRol} />;
  }

  const [t, listaCompleta, mensajes, agenda, proyectos, contexto, cifras, equipo] = await Promise.all([
    Promise.resolve(t0),
    prioridadesDe(usuario),
    mensajesP,
    agendaDeHoy(usuario),
    proyectosQueLidero(usuario.id),
    rol === "admin" || rol === "owner" ? contextoInstitucional() : Promise.resolve([]),
    rol === "contabilidad" && usuarioTienePermiso(usuario, "contabilidad.leer") ? cifrasContables() : Promise.resolve(null),
    vista === "equipo" ? equipoConVencidas() : Promise.resolve([]),
  ]);

  const lista = soloLoMio(listaCompleta);
  const vencidas = lista.grupos.vencido.length;
  const hoy = lista.grupos.hoy.length;
  const semana = lista.grupos.semana.length;
  const partes = [vencidas > 0 && t("summary.overdue", { n: vencidas }), hoy > 0 && t("summary.today", { n: hoy })].filter(Boolean).join(t("summary.and"));
  const resumen = partes
    ? t("summary.pending", { partes })
    : semana > 0
      ? t("summary.uptodateWeek", { n: semana })
      : t("summary.uptodate");

  const primario = ajeno ? null : botonPrimarioDe(rol);
  const accesos = accesosDe(usuario);
  const aVista = (v: Vista) => `/inicio?${new URLSearchParams({ ...(v === "mias" ? {} : { vista: v }), ...(ajeno ? { persona: ajeno.id } : {}) })}`.replace(/\?$/, "");

  return (
    <PageContainer className="max-w-[1100px] space-y-6">
      <BannerSaludo
        locale={locale}
        titulo={saludoTexto}
        resumen={ajeno ? t("team.viewing", { nombre: ajeno.nombre }) : resumen}
        acciones={
          ajeno
            ? atras
            : primario && (
                <TextosDePantalla messages={mensajes}>
                  {primario.tipo === "menu" ? (
                    <BotonCrear etiqueta={primario.etiqueta} opciones={primario.opciones.map(({ clave, href }) => ({ clave, href }))} />
                  ) : (
                    <Link href={primario.href} className={variantesBoton({ variant: "default" })}>
                      {t(`primary.${primario.etiqueta}`)}
                    </Link>
                  )}
                </TextosDePantalla>
              )
        }
      />

      {contexto.length > 0 && !ajeno && (
        <div className="flex flex-wrap gap-2">
          {contexto.slice(0, 2).map((c) => (
            <Link
              key={c.clave}
              href="/academico/global-effect-360/prematricula"
              className="text-label inline-flex min-h-9 items-center gap-2 rounded-full pointer-coarse:min-h-11 border border-status-warning-border bg-status-warning-bg px-3.5 py-1.5 text-status-warning-fg hover:underline"
            >
              {t("context.prematricula", { fecha: fechaCorta(c.cierra, locale === "en" ? "en" : "es"), n: c.sinElegir })}
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          ))}
        </div>
      )}

      {cifras && (
        <dl className="grid grid-cols-1 gap-3 border-y border-linea py-3 sm:grid-cols-3 sm:gap-4">
          {[
            [t("figures.bank"), cifras.saldoBancos],
            [t("figures.payable"), cifras.porPagar7],
            [t("figures.income"), cifras.ingresosMes],
          ].map(([etiqueta, valor]) => (
            <div key={etiqueta as string}>
              <dt className="text-meta">{etiqueta as string}</dt>
              <dd className={cn("text-section tabular-nums", (valor as number) < 0 && "text-status-danger-fg")}>{formatearMonto(valor as number, "DOP")}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {!ajeno && vista === "mias" && (
            <TextosDePantalla messages={mensajes}>
              <PropuestasElly usuario={usuario} locale={locale} />
            </TextosDePantalla>
          )}
          <nav aria-label={t("tabs.label")} className="flex flex-wrap gap-2">
            {(["mias", "esperando", ...(real.rol === "owner" && !ajeno ? (["equipo"] as const) : [])] as Vista[]).map((v) => (
              <Link
                key={v}
                href={aVista(v)}
                aria-current={vista === v ? "page" : undefined}
                className={cn(
                  "text-label inline-flex h-9 items-center gap-1.5 rounded-full border px-4 font-semibold transition-colors pointer-coarse:h-11",
                  vista === v ? "border-primary bg-primary text-primary-foreground shadow-card" : "border-linea-fuerte bg-card text-tinta-2 hover:border-marca-300 hover:text-marca-700",
                )}
              >
                {t(`tabs.${v === "mias" ? "forMe" : v === "esperando" ? "waiting" : "team"}`)}
                {v === "esperando" && lista.esperando.length > 0 && <span className="tabular-nums">{lista.esperando.length}</span>}
              </Link>
            ))}
          </nav>

          <TextosDePantalla messages={mensajes}>
            {vista === "equipo" ? (
              equipo.length === 0 ? (
                <p className="text-meta">{t("team.empty")}</p>
              ) : (
                <ul data-list className="divide-y divide-linea rounded-card border border-linea bg-card">
                  <Paginado como="item">{equipo.map((p) => (
                    <li key={p.id}>
                      <Link href={`/inicio?persona=${p.id}`} className="flex min-h-14 items-center gap-3 px-3.5 py-2 hover:bg-muted/50">
                        <span className="min-w-0 flex-1">
                          <span className="text-body block truncate font-semibold">{p.nombre}</span>
                        </span>
                        <StatusBadge status={p.vencidas > 0 ? "vencida" : "activo"} label={t("team.overdue", { n: p.vencidas })} />
                        <ChevronRight aria-hidden className="size-4 text-tinta-3" />
                      </Link>
                    </li>
                  ))}</Paginado>
                </ul>
              )
            ) : vista === "esperando" ? (
              lista.esperando.length === 0 ? (
                // Con acción y no una línea suelta: media pantalla en blanco no decía qué hacer (revisión de UX).
                <EmptyState
                  icon={Hourglass}
                  title={t("emptyWaiting")}
                  description={t("emptyWaitingHint")}
                  action={
                    <Link href="/solicitudes?nuevo=1" className={variantesBoton({ variant: "secondary" })}>
                      {t("emptyWaitingAction")}
                    </Link>
                  }
                />
              ) : (
                <ListaDePrioridades lista={{ grupos: { vencido: [], hoy: [], semana: [], adelante: [] }, esperando: lista.esperando, total: lista.esperando.length }} soloLectura={Boolean(ajeno)} />
              )
            ) : lista.total - lista.esperando.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title={t("upToDate")}
                action={
                  <Link href="/calendario" className={variantesBoton({ variant: "secondary" })}>
                    <CalendarDays aria-hidden />
                    {t("upToDateAction")}
                  </Link>
                }
              />
            ) : (
              <ListaDePrioridades lista={{ ...lista, esperando: [] }} soloLectura={Boolean(ajeno)} />
            )}
          </TextosDePantalla>
        </div>

        <LateralInicio agenda={agenda} accesos={accesos} proyectos={proyectos} locale={locale} />
      </div>
    </PageContainer>
  );
}

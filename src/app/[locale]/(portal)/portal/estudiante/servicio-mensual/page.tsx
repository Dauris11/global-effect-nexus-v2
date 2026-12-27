import type { Metadata } from "next";
import { FileText, HeartHandshake, Mail } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { FilaBeca } from "@/components/estudiante/beca/fila-beca";
import { SubirEvidencia } from "@/components/estudiante/servicio/subir-evidencia";
import { Card } from "@/components/ui/card";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirBeneficiosBeca } from "@/lib/auth";
import { diaEnRD, fechaCorta } from "@/lib/fechas";
import { horaCorta } from "@/lib/parametros";
import { esImagen, estadoReunion } from "@/lib/servicio-mensual";
import { planillaDelMes } from "@/server/bienestar/consultas";
import { evidenciasDelEstudiante, fechasDelMes, mesEnCurso } from "@/server/bienestar/evidencias";
import { parametros } from "@/server/parametros/consultas";
import { mesesParaSubir } from "@/server/bienestar/evidencias-nucleo";
import { PaseReunion } from "@/components/estudiante/servicio/pase-reunion";
import { paseDe, reunionEnFoco } from "@/server/bienestar/reunion-mensual";
import { NuevaExcusa } from "@/components/bienestar/excusas";
import { excusasDelEstudiante } from "@/server/bienestar/excusas";
import { recepcionDeCartasLista } from "@/server/correos/consultas";
import { condicionEnLaFundacion, estudianteDeUsuario } from "@/server/estudiantes/portal";

import { Paginado } from "@/components/app/paginado";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "servicioMensual" });

  return { title: t("title") };
}

/**
 * Servicio mensual del estudiante: las fechas que fijó administración (reunión y
 * límite del servicio), cómo va su mes, el formulario para subir la evidencia y
 * la historia de lo que ya subió con su estado y, si se la rechazaron, el motivo.
 *
 * Sustituye a «Mi beca», que no le mostraba nada que pudiera hacer.
 */
export default async function PaginaServicioMensual({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const idioma = locale === "en" ? "en" : "es";
  const usuario = await requerirBeneficiosBeca();
  const estudiante = await estudianteDeUsuario(usuario.id);
  const mes = await mesEnCurso();
  const hoy = diaEnRD();

  const [t, tEstados, fechas, reunion, condicion, evidencias, excusas, mensajes, abiertos, planilla, ajustes] = await Promise.all([
    getTranslations({ locale, namespace: "servicioMensual" }),
    getTranslations({ locale, namespace: "estados" }),
    fechasDelMes(mes),
    reunionEnFoco(hoy),
    condicionEnLaFundacion(estudiante.id, 3),
    evidenciasDelEstudiante(estudiante.id),
    excusasDelEstudiante(estudiante.id),
    mensajesCliente(["servicioMensual"]),
    estudiante.id && estudiante.becadoActivo ? mesesParaSubir(estudiante.id) : Promise.resolve([]),
    estudiante.id ? planillaDelMes(mes, estudiante.id) : Promise.resolve([]),
    parametros(),
  ]);

  const delMes = condicion.find((c) => c.mes === mes);
  const meses = abiertos.filter((m) => m !== mes || !(delMes?.hizo_servicio || delMes?.servicio_excusado));
  const delMesEvidencias = evidencias.filter((e) => e.mes === mes);
  const ultima = delMesEvidencias[0];
  // Aprobado en la planilla (a mano o por evidencia) manda sobre el estado de la última evidencia.
  const estadoServicio = delMes?.hizo_servicio ? "cumplio" : delMes?.servicio_excusado ? "excusado" : (ultima?.estado ?? "pendiente");
  // Con la reunión de hoy todavía se está a tiempo: es una falta al día siguiente.
  const asistencia = reunion ? estadoReunion(condicion.find((c) => c.mes === reunion.mes), reunion.fecha < hoy ? "celebrada" : "por_celebrar") : "no_aplica";
  const codigo = reunion && estudiante.id && reunion.fecha >= hoy && asistencia !== "cumplio" ? await paseDe(estudiante.id, reunion.mes) : null;

  // La carta solo se pide a quien tiene patrocinador. `no_envio` aquí es «pendiente»: el mes aún no termina.
  const carta = planilla[0]?.correo ?? "no_aplica";
  const estadoCarta = carta === "no_envio" ? "pendiente" : carta;
  const detalleCarta = recepcionDeCartasLista()
    ? t("cartaDetalle", { correo: ajustes["correos.buzon_recepcion"], dia: ajustes["correos.dia_limite"] })
    : t("cartaSinBuzon");

  const cuando = reunion ? [fechaCorta(reunion.fecha, idioma), reunion.hora && horaCorta(reunion.hora, idioma), reunion.lugar].filter(Boolean).join(" · ") : "";

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader
        title={t("title")}
        secondaryActions={
          <NextIntlClientProvider messages={mensajes}>
            {estudiante.id && <NuevaExcusa />}
          </NextIntlClientProvider>
        }
      />

      {!estudiante.id ? (
        <p className="text-label text-tinta-2">{t("sinExpediente")}</p>
      ) : reunion ? (
        <PaseReunion reunion={reunion} cuando={cuando} estado={asistencia} etiquetaEstado={tEstados(asistencia)} codigo={codigo} />
      ) : (
        <p className="text-label text-tinta-2">{t("pase.sinReunion")}</p>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {estudiante.becadoActivo && <FilaBeca
          icono={HeartHandshake}
          titulo={t("servicioTitulo")}
          detalle={`${t("limite")}: ${fechas?.servicio_limite ? fechaCorta(fechas.servicio_limite, idioma) : t("sinFijar")}`}
          estado={estadoServicio}
          etiquetaEstado={tEstados(estadoServicio)}
        />}
        {carta !== "no_aplica" && (
          <FilaBeca icono={Mail} titulo={t("cartaTitulo")} detalle={detalleCarta} estado={estadoCarta} etiquetaEstado={tEstados(estadoCarta)} />
        )}
      </div>

      {delMes?.hizo_servicio || delMes?.servicio_excusado ? (
        <p className="text-label text-tinta-2">{t(delMes.hizo_servicio ? "yaAprobado" : "yaExcusado")}</p>
      ) : null}
      {meses.length > 0 && (
        <NextIntlClientProvider messages={mensajes}>
          <SubirEvidencia meses={meses} />
        </NextIntlClientProvider>
      )}

      {excusas.length > 0 && (
        <section aria-labelledby="excusas-titulo" className="space-y-3">
          <h2 id="excusas-titulo" className="text-section font-semibold">
            {t("excusa.tuya")}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {excusas.map((x) => (
              <li key={x.id}>
                <Card className="gap-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      {t(`excusa.tipo.${x.tipo}`)} · {x.mes}
                    </p>
                    <StatusBadge status={x.estado} label={t(`excusa.estado.${x.estado}`)} />
                  </div>
                  <p className="text-sm">{x.motivo}</p>
                  {x.respuesta && <p className="text-meta">{t("excusa.respuesta", { texto: x.respuesta })}</p>}
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(estudiante.becadoActivo || evidencias.length > 0) && <section aria-labelledby="historial-titulo" className="space-y-3">
        <h2 id="historial-titulo" className="text-section font-semibold">
          {t("historial")}
        </h2>

        {evidencias.length === 0 ? (
          <p className="text-meta">{t("sinEvidencias")}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            <Paginado como="item">{evidencias.map((e) => (
              <li key={e.id}>
                <Card className="flex gap-3 overflow-hidden p-3">
                  {e.url && esImagen(e.archivo_tipo) ? (
                    // eslint-disable-next-line @next/next/no-img-element -- enlace firmado y con caducidad, no optimizable
                    <img src={e.url} alt="" className="size-20 shrink-0 rounded-control object-cover" />
                  ) : (
                    <span className="flex size-20 shrink-0 items-center justify-center rounded-control bg-muted text-tinta-2">
                      <FileText aria-hidden className="size-6" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-meta">{e.mes}</span>
                      <StatusBadge status={e.estado} label={tEstados(e.estado)} />
                    </div>
                    {e.descripcion && <p className="line-clamp-2 text-label text-tinta">{e.descripcion}</p>}
                    {e.estado === "rechazada" && e.motivo && (
                      <p className="text-meta">
                        {t("motivo")}: {e.motivo}
                      </p>
                    )}
                    {e.url && (
                      <a
                        href={e.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-label inline-flex min-h-9 items-center font-semibold text-marca-700 underline-offset-4 hover:underline"
                      >
                        {t("verArchivo")}
                      </a>
                    )}
                  </div>
                </Card>
              </li>
            ))}</Paginado>
          </ul>
        )}
      </section>}
    </div>
  );
}

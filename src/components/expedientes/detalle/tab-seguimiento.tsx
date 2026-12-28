import { EntityLink } from "@/components/acciones/entity-link";
import { ChevronRight, CheckCircle2, XCircle } from "@/components/ui/icon";
import { getLocale, getTranslations } from "next-intl/server";

import { Filas, Seccion, Vacio } from "@/components/expedientes/detalle/ficha";
import { InsigniaCarta } from "@/components/expedientes/detalle/insignia-carta";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { fechaCorta, mesLargo } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import type { ExpedienteCompleto } from "@/server/expedientes/consultas";
import { ListaSanciones } from "@/components/sanciones/lista-sanciones";
import type { Sancion } from "@/lib/sanciones";
import type { Historial360 } from "@/server/estudiantes/historial-360";
import type { MesSeguimiento, SeguimientoExpediente } from "@/server/expedientes/seguimiento";
import { verMontos } from "@/server/patrocinadores/montos";

import { Paginado } from "@/components/app/paginado";
const Marca = ({ si }: { si: boolean }) =>
  si ? <CheckCircle2 aria-label="sí" className="text-marca-700 mx-auto size-4" /> : <XCircle aria-label="no" className="text-tinta-3 mx-auto size-4" />;

/** Asistió, excusa o falta; un guion si ese mes no hubo reunión o todavía no se celebra. */
function Reunion({ m, excusado }: { m: MesSeguimiento; excusado: string }) {
  if (m.reunion) return <Marca si />;
  if (m.reunionExcusada) return <p className="text-meta">{excusado}</p>;

  return m.reunionSituacion === "celebrada" ? <Marca si={false} /> : <p className="text-meta">—</p>;
}

export async function TabSeguimiento({ e, seg, historial360, sanciones, puedeEditar }: { e: ExpedienteCompleto; seg: SeguimientoExpediente; historial360: Historial360; sanciones: readonly Sancion[]; puedeEditar: boolean }) {
  const [t, idioma] = await Promise.all([getTranslations("records"), getLocale()]);
  const lang = idioma === "en" ? "en" : "es";
  const clases = historial360.periodos.flatMap((p) => p.materias.map((m) => ({ ...m, periodo: p.nombre })));

  return (
    <>
      <Seccion titulo={t("v2.followUp.monthly")}>
        {seg.meses.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("v2.followUp.noMonths")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-sm">
              <thead>
                <tr className="text-tinta-3 border-b border-linea text-left text-xs">
                  <th className="py-2 font-medium">{t("v2.followUp.month")}</th>
                  <th className="w-24 py-2 text-center font-medium">{t("v2.followUp.service")}</th>
                  <th className="w-44 py-2 text-center font-medium">{t("v2.followUp.meeting")}</th>
                  <th className="w-44 py-2 text-center font-medium">{t("v2.followUp.letter")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                <Paginado>{seg.meses.map((m) => (
                  <tr key={m.mes}>
                    <td className="py-2 capitalize">{mesLargo(m.mes, lang)}</td>
                    <td className="py-2">{!m.servicio && !m.servicioAplica ? <p className="text-meta text-center">—</p> : !m.servicio && m.servicioExcusado ? <p className="text-meta text-center">{t("v2.followUp.excused")}</p> : <Marca si={m.servicio} />}</td>
                    <td className="py-2 text-center">
                      <Reunion m={m} excusado={t("v2.followUp.excused")} />
                      {m.reunionFecha && <p className="text-meta">{[fechaCorta(m.reunionFecha, lang), m.reunionHora].filter(Boolean).join(" · ")}</p>}
                      {m.reunionPor && <p className="text-meta">{t("v2.followUp.by", { name: m.reunionPor })}</p>}
                    </td>
                    <td className="py-2 text-center"><InsigniaCarta estado={m.carta} /></td>
                  </tr>
                ))}</Paginado>
              </tbody>
            </table>
          </div>
        )}
      </Seccion>

      <Seccion titulo={t("v2.followUp.classes360")}>
        {clases.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("v2.empty360")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead>
                <tr className="text-tinta-3 border-b border-linea text-left text-xs">
                  <th className="py-2 font-medium">{t("v2.followUp.class")}</th>
                  <th className="py-2 font-medium">{t("v2.followUp.result")}</th>
                  {(["attended", "late", "absent", "noAnswer"] as const).map((k) => (
                    <th key={k} className="w-24 py-2 text-center font-medium">{t(`v2.followUp.${k}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                <Paginado>{clases.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2">
                      <p className="font-medium">{c.materia}</p>
                      <p className="text-meta">{c.periodo}</p>
                    </td>
                    <td className="py-2"><StatusBadge status={c.estado} /></td>
                    {[c.presentes, c.tardes, c.marcadas - c.presentes, c.sin_respuesta].map((n, i) => (
                      <td key={i} className={cn("py-2 text-center tabular-nums", n === 0 ? "text-tinta-3" : i > 1 && "font-semibold")}>{n}</td>
                    ))}
                  </tr>
                ))}</Paginado>
              </tbody>
            </table>
          </div>
        )}
      </Seccion>

      <Seccion titulo={t("v2.followUp.sanctions")}>
        {sanciones.length === 0 ? <p className="text-sm text-tinta-2">{t("v2.followUp.noSanctions")}</p> : <ListaSanciones sanciones={sanciones} modo={puedeEditar ? "administrar" : "lectura"} />}
      </Seccion>

      <Seccion titulo={t("v2.followUp.notes")}>
        <Filas
          filas={[
            { etiqueta: t("field.warnings"), valor: e.amonestaciones, largo: true },
            { etiqueta: t("field.pendingRequests"), valor: e.solicitudes_pendientes, largo: true },
          ]}
        />
      </Seccion>

      <Seccion titulo={t("v2.followUp.stages")}>
        {seg.etapas.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("v2.followUp.noStages")}</p>
        ) : (
          <ol className="space-y-3">
            {seg.etapas.map((et, i) => (
              <li key={`${et.cuando}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="texto-meta w-28 shrink-0">{fechaCorta(et.cuando, lang)}</span>
                <span className="flex items-center gap-1.5 text-sm">
                  {et.estado_anterior && (
                    <>
                      <Badge variant="neutra">{t(`status.${et.estado_anterior}`)}</Badge>
                      <ChevronRight className="size-3.5 text-tinta-3" />
                    </>
                  )}
                  <Badge variant="marca">{t(`status.${et.estado_nuevo}`)}</Badge>
                </span>
                {et.por && <span className="texto-meta">{t("v2.followUp.by", { name: et.por })}</span>}
                {et.motivo && <p className="text-meta w-full sm:pl-31">{et.motivo}</p>}
              </li>
            ))}
          </ol>
        )}
      </Seccion>
    </>
  );
}

export async function TabPatrocinio({ seg }: { seg: SeguimientoExpediente }) {
  const [t, idioma, conMontos] = await Promise.all([getTranslations("records"), getLocale(), verMontos()]);
  const lang = idioma === "en" ? "en" : "es";
  const dinero = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-DO", { style: "currency", currency: "USD" });

  if (seg.asignaciones.length === 0) return <Vacio>{t("v2.sponsor.none")}</Vacio>;

  return (
    <Seccion titulo={t("v2.sponsor.title")}>
      <ul className="space-y-4">
        <Paginado como="item">{seg.asignaciones.map((a) => (
          <li key={a.id} className="space-y-1 border-b border-linea pb-4 last:border-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <EntityLink tipo="patrocinador" id={a.patrocinador_id} className="text-[15px] font-semibold">
                {a.patrocinador}
              </EntityLink>
              <Badge variant={a.activa ? "marca" : "neutra"}>{a.activa ? t("v2.sponsor.active") : t("v2.sponsor.ended")}</Badge>
            </div>
            <p className="texto-meta">
              {conMontos && `${dinero.format(a.monto)} · `}{t("v2.sponsor.since", { date: fechaCorta(a.desde, lang) })}
              {a.hasta ? ` · ${t("v2.sponsor.until", { date: fechaCorta(a.hasta, lang) })}` : ""}
              {a.pais ? ` · ${a.pais}` : ""}
            </p>
          </li>
        ))}</Paginado>
      </ul>
    </Seccion>
  );
}

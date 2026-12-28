import { ClipboardPen } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { GraficaTendencia } from "@/components/dashboard/graficas";
import { HistorialPorCuatrimestre } from "@/components/expedientes/detalle/historial-por-cuatrimestre";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { diaEnRD } from "@/lib/fechas";
import { periodoDeDia, unirHistorial } from "@/lib/historial-academico";
import { SeccionGlobal360, type CatalogoRapido360 } from "@/components/expedientes/detalle/seccion-global-360";
import { SeccionUniversidad } from "@/components/expedientes/detalle/seccion-universidad";
import { SeccionRecordLiceo } from "@/components/expedientes/record-liceo/seccion-record-liceo";
import { TareasExpediente } from "@/components/expedientes/tareas-expediente";
import { Badge } from "@/components/ui/badge";
import { ArchivosAcademicos } from "@/components/universidades/archivos-academicos";
import { promedio } from "@/lib/notas";
import type { AsignacionDelEstudiante } from "@/server/estudiantes/aula";
import type { InscripcionDelEstudiante } from "@/server/estudiantes/academico";
import type { Historial360 as Datos360 } from "@/server/estudiantes/historial-360";
import type { NotaDelEstudiante } from "@/server/estudiantes/portal";
import type { ExpedienteCompleto } from "@/server/expedientes/consultas";
import type { CambioDePlan, SeguimientoExpediente } from "@/server/expedientes/seguimiento";
import type { ArchivoAcademico, CatalogoDelEstudiante, RecordNativo } from "@/server/universidades/consultas";

import { Paginado } from "@/components/app/paginado";
import { esEscalaNumerica, textoIndice } from "@/lib/indice-academico";
/**
 * Pestaña académica del expediente dividida en tres desplegables ordenados:
 *  1. Global Effect 360
 *  2. Información e índice del Liceo
 *  3. Materias de la Universidad (pénsum, récord, Gradua y calificaciones)
 */
export async function TabAcademica({
  e,
  historial360,
  catalogo360,
  asignaciones,
  inscripciones,
  notas,
  record,
  indice,
  umbral,
  indiceMaximo,
  seg,
  catalogo,
  archivos,
  cambios = [],
  puedeEditar,
  puedeAdministrar,
  seccionPedida,
}: {
  e: ExpedienteCompleto;
  historial360: Datos360;
  catalogo360: CatalogoRapido360 | null;
  asignaciones: AsignacionDelEstudiante[];
  inscripciones: InscripcionDelEstudiante[];
  notas: NotaDelEstudiante[];
  record: RecordNativo | null;
  indice: number | null;
  umbral: number;
  indiceMaximo: number | null;
  seg: SeguimientoExpediente;
  catalogo: CatalogoDelEstudiante;
  archivos: ArchivoAcademico[];
  cambios?: CambioDePlan[];
  puedeEditar: boolean;
  puedeAdministrar: boolean;
  seccionPedida?: string;
}) {
  const creditosAprobadosInscripciones = inscripciones
    .filter((i) => i.estado === "aprobada")
    .reduce((n, i) => n + (i.creditos ?? 0), 0);

  const legacyRecordSlot =
    !record && notas.length > 0 ? (
      <RecordHistoricoLegacy notas={notas} indice={indice} umbral={umbral} />
    ) : undefined;

  const th = await getTranslations("historialNotas");
  // El mismo historial unido que ve el estudiante en su portal, armado con lo que ya se leyó.
  const historial = unirHistorial({ record, legado: notas, historial360 });

  return (
    <div className="space-y-4">
      {/* La acción del día a día va arriba y a la vista, no escondida en la cabecera del desplegable. */}
      {puedeEditar && (
        <div className="flex justify-end">
          <Button asChild className="w-full sm:w-auto">
            <Link href={`/estudiantes/expedientes/${e.id}?seccion=calificar`}>
              <ClipboardPen className="size-4" aria-hidden />
              {th("expediente.register")}
            </Link>
          </Button>
        </div>
      )}

      <HistorialPorCuatrimestre periodos={historial} abiertoInicial={seccionPedida === "historial"} />

      <SeccionGlobal360
        estudianteId={e.id}
        datos={historial360}
        catalogo={catalogo360}
        puedeEditar={puedeEditar}
        abiertoInicial={seccionPedida === "g360"}
        tareasSlot={asignaciones.length > 0 ? <TareasExpediente asignaciones={asignaciones} /> : undefined}
      />

      <SeccionRecordLiceo estudianteId={e.id} puedeEditar={puedeEditar} />

      <SeccionUniversidad
        estudianteId={e.id}
        nombreUniversidadTexto={e.universidad}
        dondeEstudia={e.donde_estudia}
        graduado={e.estado === "graduado"}
        graduadoEl={seg.graduadoEl}
        creditosInscripcionesAprobados={creditosAprobadosInscripciones}
        catalogo={catalogo}
        record={record}
        indice={indice}
        umbral={umbral}
        indiceMaximo={indiceMaximo}
        cambios={cambios}
        puedeEditar={puedeEditar}
        puedeAdministrar={puedeAdministrar}
        abiertoInicial={["curriculum", "record", "university", "calificar"].includes(seccionPedida ?? "")}
        calificarInicial={seccionPedida === "calificar"}
        periodoSugerido={periodoDeDia(diaEnRD(), catalogo.universidad?.regimen)}
        archivosSlot={
          <ArchivosAcademicos
            destino="estudiante"
            id={e.id}
            archivos={archivos}
            tipos={["gradua", "record_notas"]}
            puedeEscribir={puedeEditar}
          />
        }
        legacyRecordSlot={legacyRecordSlot}
      />
    </div>
  );
}

/** Respaldo visual solo para expedientes antiguos que aún no tienen resultados nativos. */
async function RecordHistoricoLegacy({
  notas,
  indice,
  umbral,
}: {
  notas: NotaDelEstudiante[];
  indice: number | null;
  umbral: number;
}) {
  const t = await getTranslations("records");
  const porPeriodo = new Map<string, NotaDelEstudiante[]>();

  for (const n of notas) porPeriodo.set(n.periodo, [...(porPeriodo.get(n.periodo) ?? []), n]);

  const acumulado = indice ?? promedio(notas.map((n) => n.gpa));
  const tendencia = [...porPeriodo.entries()]
    .map(([periodo, lista]) => ({ periodo, indice: promedio(lista.map((n) => n.gpa)) ?? 0, materias: lista.length }))
    .reverse();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="texto-meta">{t("detail.subjectsCount", { count: notas.length })}</p>
        <div className="text-right">
          <p className="text-2xl leading-none font-bold">{acumulado === null ? "—" : textoIndice(acumulado)}</p>
          <p className="texto-meta mt-1">{t("v2.record.cumulative")} · {t(acumulado !== null && esEscalaNumerica(acumulado) ? "detail.gpaScale100" : "detail.gpaScale")}</p>
        </div>
      </div>

      <GraficaTendencia
        datos={tendencia}
        umbral={umbral}
        etiquetas={{ indice: t("detail.gpa"), umbral: t("detail.threshold"), vacio: t("detail.evolutionEmpty") }}
      />

      {[...porPeriodo.entries()].map(([periodo, lista]) => (
        <section key={periodo} className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">{periodo}</h3>
            <Badge variant="marca">
              {t("v2.record.periodIndex")} {(promedio(lista.map((n) => n.gpa)) ?? 0).toFixed(2)}
            </Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="border-b border-linea text-left text-xs text-tinta-3">
                  <th className="py-2 font-medium">{t("v2.record.subject")}</th>
                  <th className="w-20 py-2 text-right font-medium">{t("v2.record.grade")}</th>
                  <th className="w-16 py-2 text-center font-medium">{t("v2.record.letter")}</th>
                  <th className="w-20 py-2 text-right font-medium">{t("v2.record.index")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                <Paginado>{lista.map((n) => (
                  <tr key={n.id}>
                    <td className="py-2 pr-2 break-words">{n.materia}</td>
                    <td className="py-2 text-right tabular-nums">{n.nota.toFixed(1)}</td>
                    <td className="py-2 text-center">{n.letra}</td>
                    <td className="py-2 text-right tabular-nums">{n.gpa.toFixed(2)}</td>
                  </tr>
                ))}</Paginado>
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

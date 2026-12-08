"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Info, ListChecks, Pencil, Plus, Trash2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { useToast } from "@/components/app/toaster";
import { StatusBadge } from "@/components/app/status-badge";
import { AjustesExamen } from "@/components/examenes/ajustes-examen";
import { EditorPregunta } from "@/components/examenes/editor-pregunta";
import { GuardarPlantilla, UsarPlantilla } from "@/components/examenes/plantillas-examen";
import { ICONO_TIPO, RespuestaVista } from "@/components/examenes/respuesta-vista";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TextoConFormato } from "@/components/ui/texto-con-formato";
import { Link, useRouter } from "@/i18n/navigation";
import type { Pregunta, TipoPregunta } from "@/lib/examenes";
import { borrarPreguntaExamen, moverPreguntaExamen } from "@/server/examenes/acciones";
import type { ExamenDocente, IntentoResumen, PlantillaResumen } from "@/server/examenes/consultas";

/**
 * El examen del docente en tres pestañas: Preguntas (armar y corregir), Ajustes (cómo se toma; guardarlos
 * la primera vez lo publica) y Resultados (intentos, con lo que espera revisión primero).
 */
export function ConstructorExamen({
  examen,
  intentos,
  plantillas,
}: {
  examen: ExamenDocente;
  intentos: IntentoResumen[];
  plantillas: PlantillaResumen[];
}) {
  const t = useTranslations("examenes");
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [editando, setEditando] = useState<Pregunta | "nueva" | null>(null);
  const [borrando, setBorrando] = useState<Pregunta | null>(null);
  // La serie de preguntas nuevas: cada «Guardar y agregar otra» sube `serie` (vacía el formulario) y
  // recuerda el tipo y los puntos de la última, que suelen repetirse.
  const [serie, setSerie] = useState(0);
  // Cuántas se guardaron en esta serie: el número de la siguiente no espera a que llegue el refresco.
  const [serieBase, setSerieBase] = useState({ base: 0, guardadas: 0 });
  const numeroNueva = Math.max(examen.preguntas.length, serieBase.base + serieBase.guardadas) + 1;
  const [ultima, setUltima] = useState<{ tipo: TipoPregunta; puntos: number }>({ tipo: "seleccion_unica", puntos: 1 });
  const avisar = useToast();
  const conIntentos = examen.intentos > 0;
  const total = examen.preguntas.reduce((s, p) => s + p.puntos, 0);
  const porRevisar = intentos.filter((i) => i.pendientes > 0).length;

  function abrirNueva() {
    setSerieBase({ base: examen.preguntas.length, guardadas: 0 });
    setEditando("nueva");
  }

  function mover(p: Pregunta, hacia: "arriba" | "abajo") {
    iniciar(async () => {
      await moverPreguntaExamen(examen.id, p.id, hacia);
      router.refresh();
    });
  }

  return (
    <>
      {!examen.listo && (
        <p className="text-label flex items-start gap-2 rounded-card bg-marca-50 px-4 py-3 text-marca-700">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t("builder.draft")}
        </p>
      )}

      <Tabs defaultValue="preguntas">
        <TabsList>
          <TabsTrigger value="preguntas">{t("builder.tabQuestions", { n: examen.preguntas.length })}</TabsTrigger>
          <TabsTrigger value="ajustes">{t("builder.tabSettings")}</TabsTrigger>
          <TabsTrigger value="resultados">{t("builder.tabResults", { n: porRevisar })}</TabsTrigger>
        </TabsList>

        <TabsContent value="preguntas" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-label mr-auto text-tinta-2">{t("builder.totalPoints", { n: total, max: examen.puntajeMaximo })}</p>
            {examen.preguntas.length > 0 && <GuardarPlantilla asignacionId={examen.id} tituloSugerido={examen.titulo} />}
            {!conIntentos && examen.preguntas.length > 0 && <UsarPlantilla asignacionId={examen.id} plantillas={plantillas} />}
            {!conIntentos && examen.preguntas.length > 0 && (
              <Button onClick={() => abrirNueva()}>
                <Plus aria-hidden />
                {t("builder.add")}
              </Button>
            )}
          </div>
          {examen.desdePlantilla && <p className="text-meta">{t("builder.fromTemplate")}</p>}
          {conIntentos && <p className="text-meta">{t("builder.locked", { n: examen.intentos })}</p>}

          {examen.preguntas.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title={t("builder.emptyTitle")}
              description={t("builder.emptyNote")}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={() => abrirNueva()}><Plus aria-hidden />{t("builder.addFirst")}</Button>
                  <UsarPlantilla asignacionId={examen.id} plantillas={plantillas} />
                </div>
              }
            />
          ) : (
            <ol className="space-y-3">
              {examen.preguntas.map((p, i) => {
                const Icono = ICONO_TIPO[p.tipo];
                return (
                  <li key={p.id} className="space-y-3 rounded-card border border-linea bg-card p-4 shadow-card">
                    <div className="flex items-center gap-2">
                      <span className="text-label font-semibold tabular-nums">{i + 1}.</span>
                      <span className="text-meta inline-flex items-center gap-1.5">
                        <Icono aria-hidden className="size-4" />
                        {t(`types.${p.tipo}`)}
                      </span>
                      <span className="text-meta ml-auto tabular-nums">{t("builder.points", { n: p.puntos })}</span>
                      <Button variant="ghost" size="icon-sm" aria-label={t("builder.edit")} onClick={() => setEditando(p)}>
                        <Pencil aria-hidden />
                      </Button>
                      {!conIntentos && (
                        <MenuMasAcciones
                          compacto
                          acciones={[
                            ...(i > 0 ? [{ etiqueta: t("builder.up"), icono: <ArrowUp aria-hidden />, onClick: () => mover(p, "arriba") }] : []),
                            ...(i < examen.preguntas.length - 1 ? [{ etiqueta: t("builder.down"), icono: <ArrowDown aria-hidden />, onClick: () => mover(p, "abajo") }] : []),
                            { etiqueta: t("builder.delete"), icono: <Trash2 aria-hidden />, peligro: true, onClick: () => setBorrando(p) },
                          ]}
                        />
                      )}
                    </div>
                    <TextoConFormato texto={p.enunciado} />
                    <RespuestaVista tipo={p.tipo} datos={p.datos} respuesta={null} clave={p.clave} />
                  </li>
                );
              })}
            </ol>
          )}
        </TabsContent>

        <TabsContent value="ajustes">
          <AjustesExamen examen={examen} />
        </TabsContent>

        <TabsContent value="resultados">
          {intentos.length === 0 ? (
            <EmptyState icon={ListChecks} title={t("results.empty")} readOnly />
          ) : (
            <ul className="divide-y divide-linea overflow-hidden rounded-card border border-linea bg-card">
              {intentos.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-body truncate font-medium">{i.estudiante}</p>
                    <p className="text-meta">{t("results.attempt", { n: i.numero })}</p>
                  </div>
                  {i.estado !== "en_curso" && i.puntos !== null && (
                    <span className="text-label tabular-nums">{t("results.score", { n: i.puntos, max: i.posibles ?? 0 })}</span>
                  )}
                  <StatusBadge
                    status={i.estado === "en_curso" ? "en_curso" : i.pendientes > 0 ? "en_revision" : "calificado"}
                    label={i.estado === "en_curso" ? t("results.taking") : i.pendientes > 0 ? t("results.toReview", { n: i.pendientes }) : t("results.graded")}
                  />
                  {i.estado !== "en_curso" && (
                    <Button asChild size="sm" variant={i.pendientes > 0 ? "default" : "outline"}>
                      <Link href={`/portal/profesor/clases/${examen.claseClave}/examen/${examen.id}/intento/${i.id}`}>
                        {i.pendientes > 0 ? t("results.review") : t("results.see")}
                      </Link>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>

      {editando && (
        <EditorPregunta
          key={editando === "nueva" ? `nueva-${serie}` : editando.id}
          asignacionId={examen.id}
          pregunta={editando === "nueva" ? null : editando}
          numero={editando === "nueva" ? numeroNueva : examen.preguntas.findIndex((p) => p.id === editando.id) + 1}
          tipoInicial={ultima.tipo}
          puntosIniciales={ultima.puntos}
          conIntentos={conIntentos}
          abierto
          onCambio={(a) => !a && setEditando(null)}
          onGuardada={(siguiente, tipo, puntos) => {
            if (editando === "nueva") {
              setUltima({ tipo, puntos });
              avisar({ titulo: t("builder.added", { n: numeroNueva }) });
              setSerieBase((s) => ({ ...s, guardadas: s.guardadas + 1 }));
            }
            if (siguiente) setSerie((n) => n + 1);
            router.refresh();
          }}
        />
      )}

      <DialogoConfirmacion
        abierto={!!borrando}
        alCambiar={(a) => !a && setBorrando(null)}
        titulo={t("builder.deleteTitle")}
        etiquetaConfirmar={t("builder.delete")}
        destructivo
        cargando={pendiente}
        alConfirmar={() => {
          if (!borrando) return;
          iniciar(async () => {
            await borrarPreguntaExamen(examen.id, borrando.id);
            setBorrando(null);
            router.refresh();
          });
        }}
      />
    </>
  );
}

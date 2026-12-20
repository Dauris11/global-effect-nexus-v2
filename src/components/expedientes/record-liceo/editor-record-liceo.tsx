"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, PencilLine, Plus, Save, Trash2, X } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { TablaGradoLiceo } from "@/components/expedientes/record-liceo/tabla-grado-liceo";
import { Button } from "@/components/ui/button";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { MAXIMO_GRADOS, pendientesDeRevisar, promediosDelRecord, type GradoLiceo } from "@/lib/record-liceo";
import { codificarReferencia, type ReferenciaSubida } from "@/lib/subidas";
import { confirmarRecordLiceo, descartarBorradorRecordLiceo, leerRecordLiceo, quitarRecordLiceo, type EstadoRecordLiceo } from "@/server/record-liceo/acciones";

const INICIAL: EstadoRecordLiceo = { estado: "inicial" };
/**
 * Lo que `leerRecordLiceo` admite: `tipoPorFirma` (fotos y PDF), `MAXIMO_FOTOS` y `MAXIMO_DOCUMENTO_OCR` (5 MB).
 * El tope va copiado y no importado: `@/lib/ia` arrastra los clientes de los modelos al paquete del navegador.
 */
const EXTENSIONES_RECORD = ["jpg", "jpeg", "png", "webp", "pdf"];
const MAXIMO_FOTOS = 4;
const MAXIMO_MB = 5;
const GRADO_VACIO = (g: number): GradoLiceo => ({ grado: g, anioInicio: new Date().getFullYear() - 1, centro: "", notas: [{ materia: "", esModulo: false, nota: null }] });

/**
 * Flujo del récord de secundaria: foto (o captura a mano) → tabla para corroborar →
 * confirmar. Las fotos se reducen en el navegador y suben directo a Storage con
 * progreso (`CampoArchivo`); al terminar la última se leen en el servidor y el
 * borrador queda guardado: recargar la página no lo pierde. Al confirmar, el
 * servidor valida de nuevo y calcula los promedios; la vista previa de aquí es solo
 * una ayuda con la misma función de `src/lib/record-liceo.ts`.
 */
export function EditorRecordLiceo({
  estudianteId,
  confirmados,
  borrador,
}: {
  estudianteId: string;
  /** Lo ya confirmado, para editarlo o agregarle grados (p. ej. el 6.º cuando termine). */
  confirmados: GradoLiceo[];
  borrador: GradoLiceo[] | null;
}) {
  const router = useRouter();
  const t = useTranslations("recordLiceo");
  const [grados, setGrados] = useState<GradoLiceo[] | null>(borrador);
  const [estado, setEstado] = useState<EstadoRecordLiceo>(INICIAL);
  const [leyendo, setLeyendo] = useState(false);
  // Lo ya subido y si algo sigue subiendo: la lectura arranca sola cuando termina la última foto, para que
  // siga siendo un solo gesto (elegir fotos → tabla), como cuando el archivo iba dentro de la acción.
  const [referencias, setReferencias] = useState<ReferenciaSubida[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  // Volver a montar el campo lo vacía tras una lectura buena: esas subidas ya las consumió el servidor.
  const [vueltaCampo, setVueltaCampo] = useState(0);
  const [pidiendoQuitar, setPidiendoQuitar] = useState(false);
  const [ocupado, empezar] = useTransition();

  const editando = grados !== null;
  const pendientes = grados ? pendientesDeRevisar(grados) : { sinNota: 0, dudosas: 0 };
  const promedios = grados ? promediosDelRecord(grados) : null;

  function leerFotos(refs: ReferenciaSubida[]) {
    empezar(async () => {
      setEstado(INICIAL);
      setLeyendo(true);

      const datos = new FormData();

      datos.set("estudiante", estudianteId);
      datos.set("actual", JSON.stringify(grados ?? confirmados));
      for (const ref of refs) datos.append("fotos", codificarReferencia(ref));

      const r = await leerRecordLiceo(INICIAL, datos);

      setLeyendo(false);
      setEstado(r);
      // Solo tras una lectura buena: si falló, las fotos siguen en el campo y se puede quitar una o reintentar.
      if (r.estado === "ok") {
        if (r.grados) setGrados(r.grados);
        setReferencias([]);
        setVueltaCampo((n) => n + 1);
      }
    });
  }

  // El conjunto ya leído: una lectura fallida no se repite sola en bucle, pero agregar o quitar una foto sí
  // vuelve a leer todo lo que queda en el campo.
  const ultimoLeido = useRef("");

  useEffect(() => {
    const firma = referencias.map((r) => r.ruta).join("|");

    if (subiendo || ocupado || !firma || firma === ultimoLeido.current) return;
    ultimoLeido.current = firma;
    leerFotos(referencias);
    // `leerFotos` cambia en cada render; lo que decide es el conjunto subido y que nada siga en curso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subiendo, ocupado, referencias]);

  function confirmar() {
    empezar(async () => {
      const datos = new FormData();

      datos.set("estudiante", estudianteId);
      datos.set("grados", JSON.stringify(grados));

      const r = await confirmarRecordLiceo(INICIAL, datos);

      setEstado(r);
      if (r.estado === "ok") {
        setGrados(null);
        router.refresh();
      }
    });
  }

  function quitar() {
    empezar(async () => {
      const datos = new FormData();

      datos.set("estudiante", estudianteId);

      const r = await quitarRecordLiceo(INICIAL, datos);

      setEstado(r);
      setPidiendoQuitar(false);
      if (r.estado === "ok") {
        setGrados(null);
        router.refresh();
      }
    });
  }

  function descartar() {
    empezar(async () => {
      const datos = new FormData();

      datos.set("estudiante", estudianteId);
      await descartarBorradorRecordLiceo(INICIAL, datos);
      setGrados(null);
      setEstado(INICIAL);
      router.refresh();
    });
  }

  const campoFotos = (etiqueta: string) => (
    <CampoArchivo
      key={vueltaCampo}
      name="fotos"
      tipo="documento"
      etiqueta={etiqueta}
      extensiones={EXTENSIONES_RECORD}
      maxMb={MAXIMO_MB}
      multiple
      maxArchivos={MAXIMO_FOTOS}
      // Foto del celular (4–8 MB) por encima del tope del OCR: se reduce en el teléfono antes de subirla.
      // Texto impreso para el OCR: más resolución que una foto de evidencia.
      reducirImagenes={{ lado: 2000, calidad: 0.85 }}
      deshabilitado={ocupado}
      onCambio={setReferencias}
      onSubiendoCambio={setSubiendo}
    />
  );

  const mensajeError = estado.estado !== "inicial" && estado.estado !== "ok" ? t(`errors.${estado.estado}`) : null;

  return (
    <div className="space-y-4">
      {!editando && (
        <div className="space-y-2">
          {/* La acción principal es la zona de fotos: lo primero que se ve es qué hacer. */}
          {campoFotos(t("actions.photo"))}
          <p className="texto-meta">{t("photoHint")}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setGrados(confirmados.length > 0 ? structuredClone(confirmados) : [GRADO_VACIO(1)])}>
              <PencilLine className="size-4" />
              {confirmados.length > 0 ? t("actions.edit") : t("actions.manual")}
            </Button>
            {confirmados.length > 0 && !pidiendoQuitar && (
              <Button type="button" variant="ghost" onClick={() => setPidiendoQuitar(true)}>
                <Trash2 className="size-4" />
                {t("actions.remove")}
              </Button>
            )}
          </div>
          {pidiendoQuitar && (
            <div role="alertdialog" aria-label={t("remove.title")} className={ALERTA_RIESGO.contenedor}>
              <AlertCircle className={ALERTA_RIESGO.icono} />
              <div className="space-y-2">
                <p className={ALERTA_RIESGO.texto}>{t("remove.confirm")}</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" onClick={quitar} cargando={ocupado}>
                    <Trash2 className="size-4" />
                    {t("remove.yes")}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setPidiendoQuitar(false)}>
                    {t("remove.no")}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {leyendo && (
        <p role="status" className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="size-4 animate-spin" />
          {t("editor.reading")}
        </p>
      )}

      {mensajeError && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>{mensajeError}</span>
        </p>
      )}

      {estado.estado === "ok" && estado.promedioGlobal !== undefined && (
        <p role="status" className="flex items-start gap-2 text-sm font-medium">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-marca-700" />
          {t("editor.saved", { general: estado.promedioGlobal?.toFixed(2) ?? "—", byYear: estado.promedioAnual?.toFixed(2) ?? "—" })}
        </p>
      )}

      {editando && (
        <div className="space-y-4">
          <div>
            <h3 className="texto-titulo-tarjeta">{t("editor.title")}</h3>
            <p className="texto-meta">{t("editor.help")}</p>
          </div>

          {estado.estado === "ok" && estado.leidas !== undefined && (
            <ul className="space-y-1 text-sm">
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-marca-700" />{t("editor.read", { count: estado.leidas })}</li>
              {(estado.descartadas ?? 0) > 0 && <li className="flex items-start gap-2"><AlertCircle className="mt-0.5 size-4 shrink-0 text-tinta-3" />{t("editor.discarded", { count: estado.descartadas ?? 0 })}</li>}
              {(estado.avisos ?? []).map((a) => <li key={a} className="flex items-start gap-2"><AlertCircle className="mt-0.5 size-4 shrink-0 text-tinta-3" />{t(`warnings.${a}`)}</li>)}
            </ul>
          )}

          {pendientes.sinNota > 0 && <p className={ALERTA_RIESGO.contenedor}><AlertCircle className={ALERTA_RIESGO.icono} /><span className={ALERTA_RIESGO.texto}>{t("editor.missing", { count: pendientes.sinNota })}</span></p>}
          {pendientes.dudosas > 0 && <p className="flex items-start gap-2 text-sm"><AlertCircle className="mt-0.5 size-4 shrink-0 text-tinta-3" />{t("editor.doubtful", { count: pendientes.dudosas })}</p>}

          {grados.map((g, i) => (
            <TablaGradoLiceo
              key={i}
              indice={i}
              valor={g}
              onCambio={(nuevo) => setGrados(grados.map((x, j) => (j === i ? nuevo : x)))}
              onQuitar={() => setGrados(grados.filter((_, j) => j !== i))}
            />
          ))}

          <div className="flex flex-wrap gap-2">
            {grados.length < MAXIMO_GRADOS && (
              <Button type="button" variant="outline" size="sm" onClick={() => setGrados([...grados, GRADO_VACIO(Math.min(6, (grados.at(-1)?.grado ?? 0) + 1))])}>
                <Plus className="size-4" />
                {t("actions.addGrade")}
              </Button>
            )}
          </div>

          {campoFotos(t("actions.morePhotos"))}

          <div className="rounded-card bg-muted p-4">
            <p className="texto-meta mb-2 font-medium">{t("editor.preview")}</p>
            {promedios && promedios.global !== null ? (
              <div className="flex flex-wrap gap-x-10 gap-y-3">
                <div><p className="text-2xl leading-none font-bold tabular-nums">{promedios.global.toFixed(2)}</p><p className="texto-meta mt-1">{t("general")} · {t("notesCount", { count: promedios.totalNotas })}</p></div>
                <div><p className="text-2xl leading-none font-bold tabular-nums">{promedios.anual?.toFixed(2) ?? "—"}</p><p className="texto-meta mt-1">{t("byYear")}</p></div>
              </div>
            ) : (
              <p className="text-sm">{t("editor.previewEmpty")}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={confirmar} cargando={ocupado} disabled={pendientes.sinNota > 0}>
              <Save className="size-4" />
              {t("actions.confirm")}
            </Button>
            <Button type="button" variant="ghost" onClick={descartar} cargando={ocupado}>
              <X className="size-4" />
              {t("actions.discard")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

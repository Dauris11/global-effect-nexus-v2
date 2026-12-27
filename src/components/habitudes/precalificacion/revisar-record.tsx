"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { useToast } from "@/components/app/toaster";
import { TablaGradoLiceo } from "@/components/expedientes/record-liceo/tabla-grado-liceo";
import { Button } from "@/components/ui/button";
import { AlertCircle, CheckCircle2, FileScan, Info, Plus, Save, Trash2 } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { EXTENSIONES_RECORD, MAXIMO_ARCHIVOS_RECORD, MAXIMO_MB_RECORD, promedioCompleto, type MotivoPrecalificacion } from "@/lib/precalificacion";
import { MAXIMO_GRADOS, pendientesDeRevisar, type GradoLiceo } from "@/lib/record-liceo";
import { codificarReferencia, type ReferenciaSubida } from "@/lib/subidas";
import { revisarPrecalificacion, subirRecord } from "@/server/habitudes/precalificacion-acciones";

import { NoAprobar } from "./no-aprobar";
import { PromedioMinimo } from "./promedio-minimo";

const GRADO_VACIO = (grado: number, centro: string): GradoLiceo => ({ grado, anioInicio: new Date().getFullYear() - 1, centro, notas: [{ materia: "", esModulo: false, nota: null }] });

type Datos = { id: string; version: number; nombre: string | null; grado: string | null; seccion: string | null; liceo: string; grados: GradoLiceo[]; motivo: MotivoPrecalificacion | null; archivos: number; sinLeer: boolean };

/**
 * Lo leído del récord, para corregirlo con el papel al lado. El promedio se calcula aquí mientras se escribe solo como
 * ayuda: el servidor lo vuelve a calcular con las notas que se guardan.
 */
export function RevisarRecord({ datos, minimo, conIA }: { datos: Datos; minimo: number; conIA: boolean }) {
  const t = useTranslations("precalificacion");
  const tr = useTranslations("recordLiceo");
  const avisar = useToast();
  const router = useRouter();
  const [version, setVersion] = useState(datos.version);
  const [nombre, setNombre] = useState(datos.nombre ?? "");
  const [grado, setGrado] = useState(datos.grado ?? "");
  const [seccion, setSeccion] = useState(datos.seccion ?? "");
  const [grados, setGrados] = useState<GradoLiceo[]>(datos.grados);
  const [archivos, setArchivos] = useState<ReferenciaSubida[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [ocupado, empezar] = useTransition();
  const pendientes = pendientesDeRevisar(grados);
  const promedio = promedioCompleto(grados);
  const caben = MAXIMO_ARCHIVOS_RECORD - datos.archivos;

  const decirError = (estado: string) => setError(t.has(`errores.${estado}` as never) ? t(`errores.${estado}` as never) : tr(`errors.${estado}` as never));

  const guardar = async (aprobar: boolean): Promise<boolean> => {
    setError(null);
    const r = await revisarPrecalificacion(datos.id, version, { nombre, grado, seccion, grados }, aprobar).catch(() => ({ estado: "error" }) as const);

    if (r.estado !== "ok") {
      decirError(r.estado);

      return false;
    }
    setVersion(r.version);

    return true;
  };

  const leerArchivos = () =>
    empezar(async () => {
      // Primero lo escrito: la lectura solo añade, y al terminar la página se vuelve a pintar.
      if (!(await guardar(false))) return;
      const d = new FormData();

      d.set("id", datos.id);
      archivos.forEach((a) => d.append("fotos", codificarReferencia(a)));
      const r = await subirRecord(d).catch(() => ({ estado: "error" }) as const);

      if (r.estado !== "ok") return decirError(r.estado);
      setArchivos([]);
      router.refresh();
    });

  const releer = () =>
    empezar(async () => {
      if (!(await guardar(false))) return;
      const bien = await fetch(`/api/habitudes/precalificacion/${datos.id}/leer?releer=1`, { method: "POST" }).then((r) => r.ok).catch(() => false);

      if (!bien) return setError(t("noSeLeyo"));
      router.refresh();
    });

  return (
    <div className="space-y-5">
      {datos.motivo && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-card bg-marca-50 p-4 text-marca-700">
          <Info aria-hidden className="size-4 shrink-0" />
          <p className="text-body min-w-0 flex-1">{t(`motivo.${datos.motivo}`)}</p>
          {conIA && datos.sinLeer && (
            <Button type="button" variant="outline" size="sm" onClick={releer} cargando={ocupado}>
              <FileScan aria-hidden />
              {t("revision.releer")}
            </Button>
          )}
        </div>
      )}

      <section className="grid gap-4 rounded-card border border-linea bg-card p-4 sm:grid-cols-[2fr_1.5fr_0.8fr] sm:p-5">
        <div className="space-y-1.5">
          <Label htmlFor="pre-nombre">{t("revision.nombre")}</Label>
          <Input id="pre-nombre" value={nombre} maxLength={160} onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pre-grado">{t("clase.grado")}</Label>
          <Input id="pre-grado" value={grado} maxLength={40} onChange={(e) => setGrado(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pre-seccion">{t("clase.seccion")}</Label>
          <Input id="pre-seccion" value={seccion} maxLength={20} onChange={(e) => setSeccion(e.target.value)} />
        </div>
      </section>

      <section aria-labelledby="pre-notas" className="space-y-3">
        <h2 id="pre-notas" className="text-section font-semibold">{t("revision.notas")}</h2>
        {grados.map((g, i) => (
          <TablaGradoLiceo
            key={i}
            indice={i}
            valor={g}
            onCambio={(nuevo) => setGrados(grados.map((x, j) => (j === i ? nuevo : x)))}
            onQuitar={() => setGrados(grados.filter((_, j) => j !== i))}
          />
        ))}
        {grados.length < MAXIMO_GRADOS && (
          <Button type="button" variant="outline" size="sm" onClick={() => setGrados([...grados, GRADO_VACIO(Math.min(6, (grados.at(-1)?.grado ?? 0) + 1), grados.at(-1)?.centro || datos.liceo)])}>
            <Plus aria-hidden />
            {t(grados.length === 0 ? "revision.aMano" : "revision.otroGrado")}
          </Button>
        )}
      </section>

      {caben > 0 && (
        <section className="space-y-3">
          <CampoArchivo
            name="fotos"
            tipo="documento"
            etiqueta={t(datos.archivos === 0 ? "revision.subir" : "revision.masPaginas")}
            extensiones={EXTENSIONES_RECORD}
            maxMb={MAXIMO_MB_RECORD}
            multiple
            maxArchivos={caben}
            reducirImagenes={{ lado: 2000, calidad: 0.85 }}
            deshabilitado={ocupado}
            onCambio={setArchivos}
            onSubiendoCambio={setSubiendo}
          />
          {archivos.length > 0 && (
            <Button type="button" variant="outline" onClick={leerArchivos} cargando={ocupado} disabled={subiendo}>
              <FileScan aria-hidden />
              {t(conIA ? "revision.leer" : "revision.guardarArchivo")}
            </Button>
          )}
        </section>
      )}

      <section aria-live="polite" className="space-y-1 rounded-card bg-muted p-4">
        <h2 className="text-label font-semibold">{t("promedio.titulo")}</h2>
        {promedio !== null ? (
          <PromedioMinimo promedio={promedio} minimo={minimo} />
        ) : (
          <p className="text-body text-tinta-2">{pendientes.sinNota > 0 ? tr("editor.missing", { count: pendientes.sinNota }) : t("promedio.vacio")}</p>
        )}
        {pendientes.dudosas > 0 && <p className="text-meta">{tr("editor.doubtful", { count: pendientes.dudosas })}</p>}
      </section>

      {error && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle aria-hidden className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>{error}</span>
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => setConfirmando(true)} disabled={promedio === null || !nombre.trim() || ocupado || archivos.length > 0}>
          <CheckCircle2 aria-hidden />
          {t("revision.aprobar")}
        </Button>
        <Button
          type="button"
          variant="outline"
          cargando={ocupado}
          onClick={() => empezar(async () => void ((await guardar(false)) && avisar({ titulo: t("revision.guardado") })))}
        >
          <Save aria-hidden />
          {t("revision.guardar")}
        </Button>
        {!ocupado && <MenuMasAcciones acciones={[{ etiqueta: t("noAprobar.accion"), icono: <Trash2 />, peligro: true, onClick: () => setBorrando(true) }]} />}
      </div>

      <DialogoConfirmacion
        abierto={confirmando}
        alCambiar={setConfirmando}
        titulo={t("revision.confirmarTitulo", { nombre: nombre.trim() })}
        mensaje={t(promedio !== null && promedio < minimo ? "revision.confirmarDebajo" : "revision.confirmar", { promedio: promedio?.toFixed(2) ?? "", minimo })}
        etiquetaConfirmar={t("revision.aprobar")}
        cargando={ocupado}
        alConfirmar={() =>
          empezar(async () => {
            const bien = await guardar(true);

            setConfirmando(false);
            if (!bien) return;
            avisar({ titulo: t("revision.aprobado") });
            router.refresh();
          })
        }
      />
      <NoAprobar quien={borrando ? { id: datos.id, nombre: nombre.trim() || t("sinNombre") } : null} alCerrar={() => setBorrando(false)} alBorrar={() => router.replace("/habitudes/visitas/precalificacion")} />
    </div>
  );
}

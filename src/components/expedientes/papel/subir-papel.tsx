"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { AlertCircle, FilePlus2, FileScan, Upload } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { ESTADOS_ESTUDIANTE } from "@/lib/expedientes";
import { codificarReferencia, extensionDe, type ReferenciaSubida } from "@/lib/subidas";
import { subirExpedienteEnPapel, type ResultadoSubir } from "@/server/expedientes/acciones-borradores";

/** Cada PDF es un expediente; las fotos elegidas juntas son las páginas de uno solo. */
function repartir(archivos: readonly ReferenciaSubida[]): ReferenciaSubida[][] {
  const esPdf = (a: ReferenciaSubida) => extensionDe(a.nombre) === "pdf";
  const fotos = archivos.filter((a) => !esPdf(a));

  return [...archivos.filter(esPdf).map((a) => [a]), ...(fotos.length > 0 ? [fotos] : [])];
}

/**
 * Subir expedientes en papel, varios seguidos. Grupo y situación se eligen una vez para toda la tanda y se conservan al
 * seguir con el siguiente. No espera a la lectura: eso lo hace la cola.
 */
export function SubirPapel({ grupoActual }: { grupoActual: number }) {
  const t = useTranslations("expedientesPapel.subir");
  const te = useTranslations("estados");
  const avisar = useToast();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [grupo, setGrupo] = useState(String(grupoActual));
  const [situacion, setSituacion] = useState("");
  const [archivos, setArchivos] = useState<ReferenciaSubida[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [guardando, guardar] = useTransition();
  const expedientes = repartir(archivos);

  const agregar = (seguir: boolean) => {
    if (!situacion) return setError(t("faltaSituacion"));
    if (expedientes.length === 0) return setError(t("errores.sin_archivo"));
    setError(null);
    guardar(async () => {
      let hechos = 0;
      let fallo: Exclude<ResultadoSubir["estado"], "ok"> | null = null;

      for (const paginas of expedientes) {
        const datos = new FormData();

        datos.set("grupo", grupo);
        datos.set("situacion", situacion);
        paginas.forEach((p) => datos.append("documento", codificarReferencia(p)));
        const r = await subirExpedienteEnPapel(datos).catch((): ResultadoSubir => ({ estado: "error" }));

        if (r.estado === "ok") hechos++;
        else fallo = r.estado;
      }

      // Lo que entró ya no está en la subida temporal: el campo se vacía aunque alguno fallara, y se dice cuántos.
      setArchivos([]);
      setVuelta((v) => v + 1);
      if (hechos > 0) avisar({ titulo: t("agregados", { n: hechos }) });
      if (fallo) setError(t("fallaron", { n: expedientes.length - hechos, motivo: t(`errores.${fallo}`) }));
      else if (!seguir) setAbierto(false);
      router.refresh();
    });
  };

  return (
    <>
      <Button type="button" onClick={() => setAbierto(true)}>
        <Upload aria-hidden />
        {t("abrir")}
      </Button>

      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t("titulo")}
        icon={FileScan}
        submitLabel={t("agregar")}
        submitIcon={<FilePlus2 aria-hidden />}
        secondaryAction={{ label: t("agregarYSeguir"), onClick: () => agregar(true) }}
        pending={guardando || subiendo}
        onSubmit={(e) => {
          e.preventDefault();
          agregar(false);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="papel-grupo">{t("grupo")}</Label>
            <Input id="papel-grupo" type="number" min={1} max={999} value={grupo} onChange={(e) => setGrupo(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="papel-situacion">{t("situacion")}</Label>
            <select id="papel-situacion" className="campo w-full" required value={situacion} onChange={(e) => setSituacion(e.target.value)}>
              <option value="">{t("elige")}</option>
              {ESTADOS_ESTUDIANTE.map((e) => (
                <option key={e} value={e}>{te(e)}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <CampoArchivo
            key={vuelta}
            name="documento"
            tipo="documento"
            etiqueta={t("archivos")}
            extensiones={["pdf", "jpg", "jpeg", "png", "webp"]}
            maxMb={10}
            multiple
            maxArchivos={20}
            // Más resolución que una evidencia: hay que leer letra escrita a mano.
            reducirImagenes={{ lado: 2200, calidad: 0.85 }}
            deshabilitado={guardando}
            onCambio={setArchivos}
            onSubiendoCambio={setSubiendo}
          />
          <p className="text-meta" role="status">
            {expedientes.length > 0 ? t("seCrean", { n: expedientes.length }) : t("regla")}
          </p>
        </div>

        {error && (
          <p role="alert" className="text-label flex items-start gap-2 rounded-control bg-tinta px-3 py-2 text-background">
            <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
      </SidePanelForm>
    </>
  );
}

"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { AlertCircle, FileScan, Upload } from "@/components/ui/icon";
import { useRouter } from "@/i18n/navigation";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { EXTENSIONES_RECORD, MAXIMO_MB_RECORD } from "@/lib/precalificacion";
import { codificarReferencia, repartirPorPersona, type ReferenciaSubida } from "@/lib/subidas";
import { subirRecord } from "@/server/habitudes/precalificacion-acciones";

import { CamposClase, type VisitaDeOrigen } from "./campos-clase";

/** Varios récords seguidos: cada PDF es un estudiante y las fotos elegidas juntas son las páginas de uno. La lectura la hace la cola. */
export function SubirRecords({ liceos, visita }: { liceos: readonly { id: string; nombre: string }[]; visita: VisitaDeOrigen | null }) {
  const t = useTranslations("precalificacion");
  const avisar = useToast();
  const router = useRouter();
  const formulario = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [archivos, setArchivos] = useState<ReferenciaSubida[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [guardando, guardar] = useTransition();
  const estudiantes = repartirPorPersona(archivos);

  const subir = (seguir: boolean) => {
    const form = formulario.current?.closest("form");

    if (!form?.reportValidity()) return;
    if (estudiantes.length === 0) return setError(t("errores.sin_archivo"));
    const clase = new FormData(form);

    setError(null);
    guardar(async () => {
      let hechos = 0;
      let fallo: string | null = null;

      for (const paginas of estudiantes) {
        const datos = new FormData();

        for (const campo of ["liceo_id", "visita_id", "grado", "seccion"]) datos.set(campo, String(clase.get(campo) ?? ""));
        paginas.forEach((p) => datos.append("fotos", codificarReferencia(p)));
        const r = await subirRecord(datos).catch(() => ({ estado: "error" }) as const);

        if (r.estado === "ok") hechos++;
        else fallo = t(`errores.${r.estado}`);
      }

      // Lo que entró ya no está en la subida temporal: el campo se vacía aunque alguno fallara, y se dice cuántos.
      setArchivos([]);
      setVuelta((v) => v + 1);
      if (hechos > 0) avisar({ titulo: t("subir.hecho", { n: hechos }) });
      if (fallo) setError(t("subir.fallaron", { n: estudiantes.length - hechos, motivo: fallo }));
      else if (!seguir) setAbierto(false);
      router.refresh();
    });
  };

  return (
    <>
      <Button type="button" onClick={() => setAbierto(true)}>
        <Upload aria-hidden />
        {t("subir.abrir")}
      </Button>
      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t("subir.titulo")}
        icon={FileScan}
        submitLabel={t("subir.guardar")}
        submitIcon={<Upload aria-hidden />}
        secondaryAction={{ label: t("subir.seguir"), onClick: () => subir(true) }}
        pending={guardando || subiendo}
        onSubmit={(e) => {
          e.preventDefault();
          subir(false);
        }}
      >
        <div ref={formulario}>
          <CamposClase prefijo="subir" liceos={liceos} visita={visita} />
        </div>
        <div className="space-y-2">
          <CampoArchivo
            key={vuelta}
            name="fotos"
            tipo="documento"
            etiqueta={t("subir.archivos")}
            extensiones={EXTENSIONES_RECORD}
            maxMb={MAXIMO_MB_RECORD}
            multiple
            maxArchivos={20}
            reducirImagenes={{ lado: 2000, calidad: 0.85 }}
            deshabilitado={guardando}
            onCambio={setArchivos}
            onSubiendoCambio={setSubiendo}
          />
          <p className="text-meta" role="status">{estudiantes.length > 0 ? t("subir.seCrean", { n: estudiantes.length }) : t("subir.regla")}</p>
        </div>
        {error && (
          <p role="alert" className={ALERTA_RIESGO.contenedor}>
            <AlertCircle aria-hidden className={ALERTA_RIESGO.icono} />
            <span className={ALERTA_RIESGO.texto}>{error}</span>
          </p>
        )}
      </SidePanelForm>
    </>
  );
}

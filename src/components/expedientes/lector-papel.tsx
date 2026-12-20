"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { Button } from "@/components/ui/button";
import { FileScan, Loader2 } from "@/components/ui/icon";
import { codificarReferencia, type ReferenciaSubida } from "@/lib/subidas";
import { leerExpedienteEnPapelAction, type EstadoPapel } from "@/server/expedientes/acciones-papel";

type Lectura = Extract<EstadoPapel, { estado: "ok" }>;

/** Los mismos topes que `leerExpedienteEnPapel` (`MAXIMO_ARCHIVOS_PAPEL` y `MAXIMO_DOCUMENTO_OCR`). */
const MAXIMO_ARCHIVOS = 5;
const MAXIMO_MB = 5;

/**
 * «Llenar desde papel»: sube el PDF o las fotos de un expediente físico y devuelve lo que leyó la IA.
 * No es un `<form>`: vive dentro del formulario del expediente y un formulario anidado no es HTML válido.
 * Por eso arma su propio FormData con las referencias de `CampoArchivo` (los archivos ya subieron directo a
 * Storage, con su barra de progreso) y lee con un botón aparte. Quien lo usa decide qué hacer con la lectura.
 */
export function LectorPapel({
  estudianteId,
  alLeer,
  alFallar,
}: {
  /** En la ficha de un estudiante que ya existe; en el alta, sin id. */
  estudianteId?: string;
  alLeer: (lectura: Lectura) => void;
  alFallar: (mensaje: string) => void;
}) {
  const t = useTranslations("listas.expedientes.papel");
  const [archivos, setArchivos] = useState<ReferenciaSubida[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  // Una lectura buena borra los archivos del bucket temporal: el campo se vuelve a montar vacío para no
  // quedarse con referencias que ya no existen. Si falla, se conservan y se puede reintentar.
  const [vuelta, setVuelta] = useState(0);
  const [leyendo, leer] = useTransition();

  function enviar() {
    if (archivos.length === 0) return;

    leer(async () => {
      const datos = new FormData();

      archivos.forEach((a) => datos.append("documento", codificarReferencia(a)));
      if (estudianteId) datos.set("estudiante_id", estudianteId);

      const r = await leerExpedienteEnPapelAction(datos).catch((): EstadoPapel => ({ estado: "error" }));

      if (r.estado === "ok") {
        setArchivos([]);
        setVuelta((v) => v + 1);
        alLeer(r);
      } else {
        alFallar(t(`errores.${r.estado}`));
      }
    });
  }

  return (
    <div className="space-y-2">
      <CampoArchivo
        key={vuelta}
        name="documento"
        tipo="documento"
        extensiones={["pdf", "jpg", "jpeg", "png", "webp"]}
        maxMb={MAXIMO_MB}
        multiple
        maxArchivos={MAXIMO_ARCHIVOS}
        deshabilitado={leyendo}
        onCambio={setArchivos}
        onSubiendoCambio={setSubiendo}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={enviar}
        disabled={leyendo || subiendo || archivos.length === 0}
      >
        {leyendo ? <Loader2 className="size-4 animate-spin" /> : <FileScan className="size-4" />}
        {leyendo ? t("leyendo") : t("boton")}
      </Button>
      <p className="text-meta text-tinta-2">{t("ayuda")}</p>
    </div>
  );
}

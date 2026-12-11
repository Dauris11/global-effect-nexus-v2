"use client";

import { useRef, useTransition } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { FileScan, Loader2 } from "@/components/ui/icon";
import { leerExpedienteEnPapelAction, type EstadoPapel } from "@/server/expedientes/acciones-papel";

type Lectura = Extract<EstadoPapel, { estado: "ok" }>;

/**
 * Botón «Llenar desde papel»: sube el PDF o las fotos de un expediente físico y devuelve lo
 * que leyó la IA. No es un `<form>`: vive dentro del formulario del expediente y un
 * formulario anidado no es HTML válido. Quien lo usa decide qué hacer con la lectura.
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
  const entrada = useRef<HTMLInputElement>(null);
  const [leyendo, leer] = useTransition();

  function subir(lista: FileList | null) {
    const archivos = Array.from(lista ?? []);

    if (archivos.length === 0) return;

    leer(async () => {
      const datos = new FormData();

      archivos.forEach((a) => datos.append("documento", a));
      if (estudianteId) datos.set("estudiante_id", estudianteId);

      const r = await leerExpedienteEnPapelAction(datos).catch((): EstadoPapel => ({ estado: "error" }));

      if (r.estado === "ok") alLeer(r);
      else alFallar(t(`errores.${r.estado}`));
      if (entrada.current) entrada.current.value = "";
    });
  }

  return (
    <div className="space-y-1.5">
      <input
        ref={entrada}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,application/pdf"
        hidden
        onChange={(e) => subir(e.target.files)}
      />
      <Button type="button" variant="outline" size="sm" onClick={() => entrada.current?.click()} disabled={leyendo}>
        {leyendo ? <Loader2 className="size-4 animate-spin" /> : <FileScan className="size-4" />}
        {leyendo ? t("leyendo") : t("boton")}
      </Button>
      <p className="text-meta text-tinta-2">{t("ayuda")}</p>
    </div>
  );
}

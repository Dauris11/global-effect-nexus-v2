"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { esSalida } from "@/lib/expedientes";
import { patrocinioAbierto } from "@/server/expedientes/patrocinio-acciones";

/** Al sacar a alguien del programa: ¿se cierra su patrocinio? Sin respuesta marcada de antemano, y nunca se cierra solo. */
export function PreguntaPatrocinio({ estudianteId, nuevo }: { estudianteId: string; nuevo: string }) {
  const t = useTranslations("entidades.form.patrocinio");
  const [abierto, setAbierto] = useState<Awaited<ReturnType<typeof patrocinioAbierto>>>(null);
  const sale = esSalida(nuevo);

  useEffect(() => {
    if (!sale) return;
    let vivo = true;

    void patrocinioAbierto(estudianteId).then((p) => vivo && setAbierto(p));

    return () => {
      vivo = false;
    };
  }, [estudianteId, sale]);

  if (!sale || !abierto) return null;
  if (!abierto.puedeCerrar) return <p className="text-sm text-tinta-2">{t("avisa", { patrocinador: abierto.patrocinador })}</p>;

  return (
    <fieldset className="space-y-1">
      <legend className="text-label font-medium">{t("pregunta", { patrocinador: abierto.patrocinador })}</legend>
      {(["cerrar", "mantener"] as const).map((o) => (
        <label key={o} className="flex min-h-11 items-center gap-2.5 text-sm text-tinta">
          <input type="radio" name="patrocinio" value={o} required className="size-4 accent-marca-500" />
          {t(o)}
        </label>
      ))}
    </fieldset>
  );
}

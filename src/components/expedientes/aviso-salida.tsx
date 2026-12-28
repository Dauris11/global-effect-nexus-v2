"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Info } from "@/components/ui/icon";
import { esSalida } from "@/lib/expedientes";
import { loQuePierdeAlSalir, type AlSalir } from "@/server/expedientes/salida-acciones";

/** Antes de sacar a alguien de la Fundación: qué patrocinio se cierra y cuántas clases se liberan al guardar. */
export function AvisoSalida({ estudianteId, actual, nuevo }: { estudianteId: string; actual?: string; nuevo: string }) {
  const t = useTranslations("entidades.form.salida");
  const [pierde, setPierde] = useState<AlSalir | null>(null);
  const sale = esSalida(nuevo) && !(actual && esSalida(actual));

  useEffect(() => {
    if (!sale) return;
    let vivo = true;

    void loQuePierdeAlSalir(estudianteId, nuevo).then((p) => vivo && setPierde(p));

    return () => {
      vivo = false;
    };
  }, [estudianteId, sale, nuevo]);

  if (!sale || !pierde || (!pierde.patrocinador && pierde.clases === 0)) return null;

  return (
    <p role="status" className="flex items-start gap-2 rounded-control bg-marca-50 px-3 py-2 text-sm text-marca-700">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        {[pierde.patrocinador && t(pierde.decide ? "patrocinioDecide" : "patrocinio", { patrocinador: pierde.patrocinador }), pierde.clases > 0 && t("clases", { n: pierde.clases })].filter(Boolean).join(" ")}
      </span>
    </p>
  );
}

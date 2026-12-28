import { getTranslations } from "next-intl/server";

import { enlaceDeDocumento } from "@/lib/supabase/almacen";
import type { FotoCarta } from "@/server/correos/fotos";

/**
 * Las fotos que venían con la carta. Ninguna llega marcada: sale solo la que una persona miró y eligió. Sin formulario
 * (la carta aún no se puede aprobar) se ven igual, para saber qué trae.
 */
export async function FotosCarta({ fotos, formulario }: { fotos: readonly FotoCarta[]; formulario: string | null }) {
  if (fotos.length === 0) return null;

  const [t, enlaces] = await Promise.all([getTranslations("sponsorMail.photos"), Promise.all(fotos.map((f) => enlaceDeDocumento(f.ruta, 1800)))]);

  return (
    <fieldset className="space-y-2">
      <legend className="text-label font-medium">{t(formulario ? "choose" : "title", { n: fotos.length })}</legend>
      <ul className="flex flex-wrap gap-3">
        {fotos.map((foto, i) => {
          const enlace = enlaces[i];

          return (
            <li key={foto.id} className="w-32 space-y-1.5">
              {enlace ? (
                <a href={enlace} target="_blank" rel="noreferrer" aria-label={t("open", { n: i + 1 })} className="block rounded-control">
                  {/* eslint-disable-next-line @next/next/no-img-element -- enlace firmado y con caducidad, no optimizable */}
                  <img src={enlace} alt={t("alt", { n: i + 1 })} className="size-32 rounded-control border border-linea object-cover" />
                </a>
              ) : (
                <span className="flex size-32 items-center justify-center rounded-control bg-muted p-2 text-center text-xs text-tinta-2">{t("missing")}</span>
              )}
              {/* Sin poder verla no se puede aprobar. */}
              {formulario && enlace && (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" name="foto" value={foto.id} form={formulario} className="size-4 accent-marca-500" />
                  {t("send", { n: i + 1 })}
                </label>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

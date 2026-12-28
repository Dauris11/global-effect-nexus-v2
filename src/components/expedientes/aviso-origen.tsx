import { getTranslations } from "next-intl/server";

import { Info } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";

/** Fichas cuyo liceo o profesor escrito a mano no coincide con el de la lista: el camino a revisarlas. Sin ninguna, no sale. */
export async function AvisoOrigen({ cuantos, viendo }: { cuantos: number; viendo: boolean }) {
  if (cuantos === 0) return null;
  const t = await getTranslations("records.origen");

  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control bg-marca-50 px-4 py-2.5 text-sm text-marca-700">
      <Info className="size-4 shrink-0" aria-hidden />
      {t("aviso", { n: cuantos })}
      <Link href={viendo ? "/estudiantes/expedientes" : "/estudiantes/expedientes?situacion=origen_por_confirmar"} className="font-semibold underline-offset-4 hover:underline">
        {t(viendo ? "verTodos" : "revisar")}
      </Link>
    </p>
  );
}

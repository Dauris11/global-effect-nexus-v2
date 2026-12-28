import { getTranslations } from "next-intl/server";

import { EntityLink } from "@/components/acciones/entity-link";
import { Paginado } from "@/components/app/paginado";
import { StatusBadge } from "@/components/app/status-badge";
import { Card } from "@/components/ui/card";
import type { BajoMinimo360 } from "@/server/global360/minimo";

/** A quién le faltan clases de 360 en el cuatrimestre. Sale siempre, haya ventana abierta o no: también se corrige inscribiéndolo aquí. */
export async function BajoMinimo({ periodo, becados }: { periodo: string; becados: readonly BajoMinimo360[] }) {
  const t = await getTranslations("global360.bajoMinimo");

  return (
    <Card className="space-y-3 p-4">
      <div>
        <h2 className="text-section">{t("titulo", { periodo })}</h2>
        <p className="text-meta">{becados.length === 0 ? t("vacio", { periodo }) : t("ayuda")}</p>
      </div>
      {becados.length > 0 && (
        <ul className="divide-y divide-linea">
          <Paginado como="item">
            {becados.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <EntityLink tipo="estudiante" id={b.id} className="font-medium">
                  {b.nombre}
                </EntityLink>
                <StatusBadge status="pendiente" label={t("lleva", { n: b.tomadas, min: b.minimo })} />
              </li>
            ))}
          </Paginado>
        </ul>
      )}
    </Card>
  );
}

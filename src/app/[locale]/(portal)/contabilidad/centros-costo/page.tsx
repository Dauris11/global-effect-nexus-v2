import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { DialogoCentroCosto } from "@/components/contabilidad/centros-costo/dialogo-centro-costo";
import { ListaCentrosCosto } from "@/components/contabilidad/centros-costo/lista-centros-costo";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarCentrosCosto } from "@/server/contabilidad/centros-costo/consultas";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("contab.centrosCosto");
  return { title: `${t("titulo")} | Portal GlobalEffect` };
}

export default async function PaginaCentrosCosto() {
  const usuario = await requerirPermiso("contabilidad.leer");
  const puedeConfigurar = usuarioTienePermiso(usuario, "contabilidad.configurar");
  const t = await getTranslations("contab.centrosCosto");
  const centros = await listarCentrosCosto();

  return (
    <div className="space-y-6 animate-entrada">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <EncabezadoPagina
          titulo={t("titulo")}
        />
        {puedeConfigurar && <DialogoCentroCosto />}
      </div>

      <ListaCentrosCosto centros={centros} />
    </div>
  );
}

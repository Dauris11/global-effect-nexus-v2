import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { VistaActivosFijos } from "@/components/contabilidad/activos-fijos/vista-activos-fijos";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import {
  listarActivosFijos,
  listarDepreciacionesMensuales,
  listarCategoriasActivos,
} from "@/server/contabilidad/activos-fijos/consultas";
import { listarCentrosCosto } from "@/server/contabilidad/centros-costo/consultas";
import { consultar } from "@/lib/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("contab.activosFijos");
  return { title: `${t("titulo")} | Portal GlobalEffect` };
}

export default async function PaginaActivosFijos() {
  const usuario = await requerirPermiso("contabilidad.leer");
  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");
  const t = await getTranslations("contab.activosFijos");

  const [activos, depreciaciones, categorias, centrosCosto, activosFisicos] = await Promise.all([
    listarActivosFijos(),
    listarDepreciacionesMensuales(),
    listarCategoriasActivos(),
    listarCentrosCosto(),
    consultar<{ id: string; codigo: string; nombre: string }>(
      `SELECT id, codigo, nombre FROM public.inventario_activo ORDER BY codigo ASC`,
    ),
  ]);

  const centrosFormateados = centrosCosto.map((c) => ({
    id: c.id,
    codigo: c.codigo,
    nombre: c.nombre,
  }));

  return (
    <div className="space-y-6 animate-entrada">
      <EncabezadoPagina
        titulo={t("titulo")}
      />

      <VistaActivosFijos
        activos={activos}
        depreciaciones={depreciaciones}
        categorias={categorias}
        centrosCosto={centrosFormateados}
        activosFisicos={activosFisicos}
        puedeRegistrar={puedeRegistrar}
        puedeAprobar={usuarioTienePermiso(usuario, "contabilidad.aprobar")}
      />
    </div>
  );
}

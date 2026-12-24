import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { TableroTareas } from "@/components/operaciones/tablero-tareas";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import {
  actividadesSimples,
  proyectosSimples,
  tareasDelTablero,
  usuariosAsignables,
} from "@/server/operaciones/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });

  return { title: t("tasks") };
}

/**
 * «Tareas»: mi tablero (solo lo que tengo asignado). Arranca en «Abiertas» —vencidas + hoy +
 * próximas, por vencimiento— y muestra el chip rojo «Vencidas N» cuando hay atraso. Crear tareas
 * sigue pidiendo `operaciones.escribir`; mover las propias, no.
 */
export default async function PaginaTareas({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ vista?: string }>;
}) {
  const [{ locale }, { vista }] = await Promise.all([params, searchParams]);
  const usuario = await requerirUsuario();
  const puedeEscribir = usuarioTienePermiso(usuario, "operaciones.escribir");
  // Repartir tareas es de quien tiene ese permiso; a los demás la segunda vista les saldría siempre vacía.
  const asignadas = puedeEscribir && vista === "asignadas";

  const [t, tTareas, tareas, proyectos, actividades, personas, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "admin.tasks" }),
    tareasDelTablero({ usuarioId: usuario.id, puedeTodo: puedeEscribir, soloMias: !asignadas, asignadasPorMi: asignadas }),
    puedeEscribir ? proyectosSimples() : Promise.resolve([]),
    puedeEscribir ? actividadesSimples() : Promise.resolve([]),
    puedeEscribir ? usuariosAsignables() : Promise.resolve([]),
    mensajesCliente(["admin"]),
  ]);

  return (
    <PageContainer ancho className="space-y-6">
      <PageHeader title={t("tasks")} />
      {puedeEscribir && (
        <nav aria-label={t("tasks")} className="flex flex-wrap gap-2">
          {([false, true] as const).map((v) => (
            <Link
              key={String(v)}
              href={v ? "/proyectos/mis-tareas?vista=asignadas" : "/proyectos/mis-tareas"}
              aria-current={asignadas === v ? "page" : undefined}
              className={cn(
                "text-label inline-flex h-9 items-center rounded-full border px-4 font-semibold transition-colors pointer-coarse:h-11",
                asignadas === v ? "border-primary bg-primary text-primary-foreground shadow-card" : "border-linea-fuerte bg-card text-tinta-2 hover:border-marca-300 hover:text-marca-700",
              )}
            >
              {tTareas(v ? "assignedByMe" : "mine")}
            </Link>
          ))}
        </nav>
      )}
      <NextIntlClientProvider messages={mensajes}>
        <TableroTareas tareas={tareas} proyectos={proyectos} actividades={actividades} personas={personas} puedeEscribir={puedeEscribir} soloMias={!asignadas} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}

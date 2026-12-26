import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { PermisosPorPersona } from "@/components/permisos/permisos-por-persona";
import { PermisosPorRol } from "@/components/permisos/permisos-por-rol";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requerirPermiso } from "@/lib/auth";
import { esRolTotal, usuarioTienePermiso } from "@/lib/rbac";
import {
  listarPermisosPorRol,
  listarPersonasConPermisos,
} from "@/server/configuracion/consultas-permisos";
import { consumoYLimitesPorUsuario } from "@/server/ia/consultas-admin";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "permisosAdmin" });
  return { title: t("title") };
}

/**
 * Permisos: owner, developer y quien tenga `usuarios.administrar` (el admin, desde el 20 dic 2026, la misma
 * puerta que el menú). Lo que un admin no puede guardar lo deciden `permisos-edicion.ts` y las acciones. Dos vistas de lo mismo: lo que trae cada rol
 * y los cambios personales sobre ese rol (la función fuera de lo nativo, como
 * el profesor de Habitudes que además da una clase de 360).
 */
export default async function PaginaPermisos({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("usuarios.administrar");
  // El tope de IA por persona lo guarda `requerirGestorCuotasIA`: a quien no pase esa puerta no se le
  // muestra (ni se le consulta) una tarjeta cuyo «Guardar» rebotaría.
  const gestionaCuotasIA =
    esRolTotal(usuario.rol) || usuarioTienePermiso(usuario, "tecnico.ia") || usuarioTienePermiso(usuario, "ia.administrar");
  const autor = { id: usuario.id, rol: usuario.rol, rolReal: usuario.rolReal, excepciones: usuario.excepciones, permisosRol: usuario.permisosRol };

  const [t, roles, personas, limitesIA, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "permisosAdmin" }),
    listarPermisosPorRol(),
    listarPersonasConPermisos(),
    gestionaCuotasIA ? consumoYLimitesPorUsuario() : Promise.resolve([]),
    // Los componentes de abajo son cliente: sin su espacio no tendrían textos.
    mensajesCliente(["permisosAdmin"]),
  ]);

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader title={t("title")} />
      {!esRolTotal(usuario.rol) && <p className="texto-meta">{t("adminLimits")}</p>}

      <Tabs defaultValue="rol" className="space-y-8">
        <TabsList className="grid w-full grid-cols-2 sm:w-72">
          <TabsTrigger value="rol">{t("byRole")}</TabsTrigger>
          <TabsTrigger value="persona">{t("byPerson")}</TabsTrigger>
        </TabsList>

        <NextIntlClientProvider messages={mensajes}>
          <TabsContent value="rol">
            <PermisosPorRol roles={roles} autor={autor} />
          </TabsContent>
          <TabsContent value="persona">
            <PermisosPorPersona personas={personas} roles={roles} limitesIA={limitesIA} autor={autor} />
          </TabsContent>
        </NextIntlClientProvider>
      </Tabs>
    </div>
  );
}

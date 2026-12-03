import { redirect } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";

export default async function PaginaHubHabitudes({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("habitudes.recursos.leer");
  const destino = usuarioTienePermiso(usuario, "habitudes.supervisar")
    ? "/habitudes/liceos"
    : "/habitudes/materiales";

  redirect({ href: destino, locale });
}

import { redirect } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";

export default async function RedireccionDetallePersonal({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  await requerirPermiso("usuarios.administrar");
  const { locale, id } = await params;
  redirect({ href: `/configuracion/usuarios/${id}`, locale });
}

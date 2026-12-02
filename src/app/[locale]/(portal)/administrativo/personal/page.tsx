import { redirect } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";

export default async function RedireccionPersonal({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  await requerirPermiso("usuarios.administrar");
  const { locale } = await params;
  redirect({ href: "/configuracion/personal", locale });
}

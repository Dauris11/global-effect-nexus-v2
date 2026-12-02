import { redirect } from "@/i18n/navigation";
import { requerirUsuario } from "@/lib/auth";

export default async function RedireccionPerfil({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  await requerirUsuario();
  const { locale } = await params;
  redirect({ href: "/configuracion/perfil", locale });
}

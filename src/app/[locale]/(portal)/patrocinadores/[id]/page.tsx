import { redirigir } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";

export default async function RedireccionPatrocinadorDetalle({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  await requerirPermiso("patrocinadores.leer");
  const { locale, id } = await params;

  redirigir(`/patrocinadores/lista/${id}`, locale);
}

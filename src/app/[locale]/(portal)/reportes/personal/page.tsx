import { redirigir } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";

/** «Personal» pasó a ser Reportes › Equipo (ronda 4). */
export default async function RedireccionPersonal({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requerirPermiso("usuarios.administrar");

  redirigir("/reportes/equipo", locale);
}

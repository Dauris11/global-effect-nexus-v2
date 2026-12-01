import { redirect } from "@/i18n/navigation";

/**
 * La configuración de la IA unifica parámetros, base de conocimiento y consumo
 * dentro de `/configuracion/ia`. Esta ruta redirige a la pestaña de
 * conocimiento para mantener compatibilidad con enlaces previos.
 */
export default async function PaginaConocimientoRedireccion({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: "/configuracion/ia?tab=conocimiento", locale });
}

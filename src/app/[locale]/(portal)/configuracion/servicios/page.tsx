import { redirect } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";

/** Servicios y pagos vive ahora en «IA y gastos». La dirección vieja sigue abriendo: está en avisos y marcadores. */
export default async function PaginaServicios({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  await requerirPermiso("servicios.leer");

  redirect({ href: "/configuracion/ia?tab=gastos", locale });
}

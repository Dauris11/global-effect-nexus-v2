import { redirect } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";

/**
 * Estudiantes › Reclutamiento ya no es una pestaña (20 dic 2026): el tablero y el paso en lote son vistas de
 * Expedientes. Los enlaces guardados y las notificaciones viejas llegan aquí y siguen funcionando.
 */
export default async function RedireccionReclutamiento({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ vista?: string }>;
}) {
  await requerirPermiso("expedientes.leer");
  const [{ locale }, { vista }] = await Promise.all([params, searchParams]);

  redirect({ href: `/estudiantes/expedientes?vista=${vista === "lote" ? "lote" : "tablero"}`, locale });
}

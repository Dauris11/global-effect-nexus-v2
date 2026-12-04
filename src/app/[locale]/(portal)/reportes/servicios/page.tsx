import { redirigir } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";

/** El reporte de servicios mensuales vive ahora dentro de Reportes › Estudiantes (ronda 4). */
export default async function RedireccionServicios({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ mes?: string }>;
}) {
  const [{ locale }, { mes }] = await Promise.all([params, searchParams]);
  await requerirPermiso("operaciones.leer");

  redirigir(`/reportes/estudiantes${mes ? `?mes=${encodeURIComponent(mes)}` : ""}`, locale);
}

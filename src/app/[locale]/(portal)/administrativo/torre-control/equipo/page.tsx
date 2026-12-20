import { redirigir } from "@/i18n/navigation";

/** La torre del equipo pasó a la vista «Equipo» de Inicio (regla 15). */
export default async function TorreEquipoAntigua({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  redirigir("/inicio?vista=equipo", locale);
}

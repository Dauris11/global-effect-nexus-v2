import {
  BookOpen,
  CalendarCheck,
  FileUp,
  HandCoins,
  Mail,
  MoreHorizontal,
  Pencil,
} from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";

/**
 * Atajos contextuales del expediente: una sola acción primaria y menú ⋯
 * para las acciones secundarias correlacionadas (subir reporte de grado, pénsum,
 * patrocinador, cartas o planilla mensual).
 */
export async function AccionesRapidasExpediente({
  id,
  puedeEditar,
  carreraId,
  pensumId,
  puedeVerCatalogo,
  patrocinador,
  puedeVerPatrocinadores,
  puedeEscribirPatrocinadores,
  puedeVerPlanilla,
}: {
  id: string;
  puedeEditar: boolean;
  carreraId: string | null;
  pensumId: string | null;
  puedeVerCatalogo: boolean;
  /** Patrocinador con la beca vigente, si lo hay. */
  patrocinador: { id: string; nombre: string } | null;
  puedeVerPatrocinadores: boolean;
  puedeEscribirPatrocinadores: boolean;
  puedeVerPlanilla: boolean;
}) {
  const t = await getTranslations("records.quick");

  const acciones: { href: string; texto: string; icono: typeof Pencil }[] = [
    ...(puedeEditar
      ? [
          { href: `/expedientes/${id}?seccion=edit`, texto: t("edit"), icono: Pencil },
          { href: `/expedientes/${id}?seccion=curriculum`, texto: t("uploadGradua"), icono: FileUp },
        ]
      : []),
    ...(puedeVerCatalogo && carreraId
      ? [{ href: `/academico/universidades/carreras/${carreraId}${pensumId ? `?pensum=${pensumId}` : ""}`, texto: t("careerCurriculum"), icono: BookOpen }]
      : []),
    ...(puedeVerPatrocinadores && patrocinador
      ? [{ href: `/patrocinadores/${patrocinador.id}`, texto: t("sponsor", { name: patrocinador.nombre }), icono: HandCoins }]
      : []),
    ...(puedeEscribirPatrocinadores && patrocinador
      ? [{ href: "/patrocinadores/correos", texto: t("letters"), icono: Mail }]
      : []),
    ...(puedeVerPlanilla ? [{ href: "/servicios-mensuales", texto: t("monthly"), icono: CalendarCheck }] : []),
  ];

  if (acciones.length === 0) return null;

  const primaria = acciones[0];
  const secundarias = acciones.slice(1);

  return (
    <nav aria-label={t("label")} className="flex items-center gap-2">
      <Button asChild size="sm" className="gap-1.5">
        <Link href={primaria.href}>
          <primaria.icono className="size-4" />
          {primaria.texto}
        </Link>
      </Button>

      {secundarias.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" aria-label={t("moreActions")}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {secundarias.map((s) => (
              <DropdownMenuItem key={s.href} asChild>
                <Link href={s.href} className="flex items-center gap-2">
                  <s.icono className="size-4 text-tinta-3" />
                  <span>{s.texto}</span>
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </nav>
  );
}

import {
  BookOpen,
  CalendarCheck,
  FilePlus2,
  FileUp,
  GraduationCap,
  HandCoins,
  Mail,
  MoreHorizontal,
  Pencil,
  Receipt,
  Sparkles,
} from "@/components/ui/icon";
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
  puedeCrearSolicitud = false,
  puedeRegistrarCostos = false,
  puedeVerAcademico = false,
  puedeVerHabitudes = false,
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
  puedeCrearSolicitud?: boolean;
  puedeRegistrarCostos?: boolean;
  puedeVerAcademico?: boolean;
  puedeVerHabitudes?: boolean;
}) {
  const t = await getTranslations("records.quick");

  const acciones: { href: string; texto: string; icono: typeof Pencil }[] = [
    ...(puedeEditar
      ? [
          { href: `/estudiantes/expedientes/${id}?seccion=edit`, texto: t("edit"), icono: Pencil },
          { href: `/estudiantes/expedientes/${id}?seccion=curriculum`, texto: t("uploadGradua"), icono: FileUp },
        ]
      : []),
    ...(puedeCrearSolicitud
      ? [{ href: "/solicitudes?nuevo=1", texto: t("newRequest"), icono: FilePlus2 }]
      : []),
    ...(puedeVerCatalogo && carreraId
      ? [{ href: `/academico/universidades/carreras/${carreraId}${pensumId ? `?pensum=${pensumId}` : ""}`, texto: t("careerCurriculum"), icono: BookOpen }]
      : []),
    ...(puedeVerAcademico
      ? [{ href: "/academico/global-effect-360", texto: t("classes360"), icono: GraduationCap }]
      : []),
    ...(puedeVerPatrocinadores && patrocinador
      ? [{ href: `/patrocinadores/${patrocinador.id}`, texto: t("sponsor", { name: patrocinador.nombre }), icono: HandCoins }]
      : []),
    ...(puedeEscribirPatrocinadores && !patrocinador
      ? [{ href: "/estudiantes/becas", texto: t("assignGrant"), icono: HandCoins }]
      : []),
    ...(puedeEscribirPatrocinadores && patrocinador
      ? [{ href: "/patrocinadores/cartas", texto: t("letters"), icono: Mail }]
      : []),
    ...(puedeRegistrarCostos
      ? [{ href: `/estudiantes/expedientes/${id}?seccion=costs`, texto: t("addCost"), icono: Receipt }]
      : []),
    ...(puedeVerPlanilla ? [{ href: "/operaciones/servicios-mensuales", texto: t("monthly"), icono: CalendarCheck }] : []),
    ...(puedeVerHabitudes ? [{ href: "/habitudes/liceos", texto: t("habitudes"), icono: Sparkles }] : []),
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

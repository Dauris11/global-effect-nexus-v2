import {
  ArrowLeftRight,
  CalendarCheck,
  CircleSlash,
  Download,
  FileWarning,
  Ellipsis,
  HandCoins,
  ListPlus,
  Maximize2,
  PanelRight,
  Pencil,
  Printer,
  Repeat,
  SlidersHorizontal,
  Trash2,
  Undo2,
  UserCheck,
  Wrench,
  ArrowLeft,
  type LucideIcon,
} from "@/components/ui/icon";

/**
 * Un icono = un significado, en todo el portal (ronda 4). Lo usan el registro de acciones, la vista rápida y
 * los encabezados; una pantalla no elige otro icono para «Editar» o «Exportar».
 */
export const ICONOS_DE_ACCION = {
  editar: Pencil,
  eliminar: Trash2,
  exportar: Download,
  imprimir: Printer,
  mas: Ellipsis,
  filtros: SlidersHorizontal,
  volver: ArrowLeft,
  abrirCompleto: Maximize2,
  vistaRapida: PanelRight,
  requisitos: CalendarCheck,
  situacion: Repeat,
  patrocinador: HandCoins,
  sancion: FileWarning,
  tarea: ListPlus,
  prestar: ArrowLeftRight,
  devolver: Undo2,
  custodio: UserCheck,
  mantenimiento: Wrench,
  baja: CircleSlash,
} satisfies Record<string, LucideIcon>;

export type IconoDeAccion = keyof typeof ICONOS_DE_ACCION;

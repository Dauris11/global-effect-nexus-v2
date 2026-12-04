/**
 * Los tipos de entidad que se enlazan, se ven en vista rápida y llevan acciones (ronda 4). Son los mismos
 * que admite `tarea.entidad_tipo` (migración 0185): agregar uno aquí exige agregarlo también allí.
 */
export const TIPOS_ENTIDAD = ["estudiante", "patrocinador", "activo", "persona", "proyecto", "solicitud", "liceo"] as const;

export type TipoEntidad = (typeof TIPOS_ENTIDAD)[number];

export const esTipoEntidad = (valor: string): valor is TipoEntidad => (TIPOS_ENTIDAD as readonly string[]).includes(valor);

/** La página completa de cada entidad («Abrir completo»). */
export function rutaDeEntidad(tipo: TipoEntidad, id: string): string {
  switch (tipo) {
    case "estudiante":
      return `/estudiantes/expedientes/${id}`;
    case "patrocinador":
      return `/patrocinadores/${id}`;
    case "activo":
      return `/operaciones/inventario/${id}`;
    case "persona":
      return `/configuracion/usuarios/${id}`;
    case "proyecto":
      return `/proyectos/tablero/${id}`;
    case "solicitud":
      return `/solicitudes?id=${id}`;
    case "liceo":
      return `/habitudes/liceos?liceo=${id}`;
  }
}

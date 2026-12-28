/** Reportes y mensajes sobre el portal. Las direcciones viven en Parámetros: el repositorio es público. */
export const TIPOS_REPORTE = ["error", "sugerencia", "consulta"] as const;
export type TipoReporte = (typeof TIPOS_REPORTE)[number];
export const esTipoReporte = (v: string): v is TipoReporte => (TIPOS_REPORTE as readonly string[]).includes(v);

export const DESTINOS_SOPORTE = ["principal", "segundo", "tercero"] as const;
export type DestinoSoporte = (typeof DESTINOS_SOPORTE)[number];
export const esDestinoSoporte = (v: string): v is DestinoSoporte => (DESTINOS_SOPORTE as readonly string[]).includes(v);

export const LARGO_REPORTE = 3000;

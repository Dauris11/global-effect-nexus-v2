import mensajes from "../../../messages/es.json";

/** El nombre de un rol en los documentos, que van siempre en español. */
export const ETIQUETA_ROL_ES = (rol: string): string => (mensajes.roles as Record<string, unknown>)[rol]?.toString() ?? rol;

import { consultar } from "@/lib/db";
import type { PrioridadItem } from "@/lib/prioridades/types";
import { viajesAbiertos } from "@/server/ia/herramientas/comunidad";
import type { Preparada } from "@/server/ia/preparar";
import { borradorDeRenovacion, renovacionesDe } from "@/server/patrocinadores/renovacion";

/** Cartas, patrocinadores y transporte. El plato libre del comedor no va aquí: pasa a media mañana (`plato-libre.ts`). */

const ids = (items: readonly PrioridadItem[], ...tipos: PrioridadItem["tipo"][]) => items.filter((i) => tipos.includes(i.tipo)).map((i) => i.id.split(":")[1] ?? "");
const palabras = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^a-z]+/).filter((p) => p.length > 1);

/** Con más texto que esto no cabe en la lista, y nadie debe aprobar una carta que no leyó entera. */
const CARTA_CORTA = 1500;

/**
 * Las cartas que el modelo dio por limpias y se retuvieron por algo que una persona ve de un vistazo. Las que piden
 * dinero, traen datos personales o fallaron la comprobación del remitente se deciden en su pantalla, con el original.
 */
export async function prepararCartas(items: readonly PrioridadItem[]): Promise<Preparada[]> {
  const pendientes = ids(items, "carta_mensual_pendiente");
  if (pendientes.length === 0) return [];
  const [cartas, becados] = await Promise.all([
    consultar<{ id: string; estado: string; remitente: string; huella: string | null; enviable: boolean; sin_traducir: boolean; ya_tiene: boolean }>(
      `SELECT c.id, c.estado, c.remitente::text AS remitente, md5(c.traduccion) AS huella,
              coalesce(c.veredicto = 'limpio' AND c.autenticacion <> 'fail' AND c.motivos <@ ARRAY['remitente_no_verificado', 'adjuntos'] AND length(c.traduccion) <= ${CARTA_CORTA}, false) AS enviable,
              c.traduccion IS NULL AS sin_traducir,
              EXISTS (SELECT 1 FROM asignacion_beca a JOIN patrocinador p ON p.id = a.patrocinador_id
                       WHERE a.estudiante_id = c.estudiante_id AND a.estado = 'activo' AND p.estado = 'activo' AND nullif(p.email::text, '') IS NOT NULL) AS ya_tiene
         FROM correo_patrocinador c WHERE c.id = ANY($1::uuid[]) ORDER BY c.recibido_en`,
      [pendientes],
    ),
    consultar<{ id: string; nombre: string }>("SELECT id, nombre FROM estudiante WHERE estado = 'activo' AND tipo = 'becado'"),
  ]);

  return cartas.flatMap((c): Preparada[] => {
    if (c.estado === "retenido" && c.enviable && c.huella) return [{ herramienta: "enviar_carta", clave: { carta_id: c.id, huella: c.huella }, argumentos: { carta_id: c.id, huella: c.huella }, descanso: 60 }];
    if ((c.estado === "retenido" && c.sin_traducir) || (c.estado === "sin_patrocinador" && c.ya_tiene)) return [{ herramienta: "revisar_carta", clave: { carta_id: c.id }, argumentos: { carta_id: c.id }, descanso: 7 }];
    if (c.estado !== "sin_identificar") return [];

    // Por el nombre que firma el correo, y solo si no puede ser de nadie más.
    const firma = palabras(c.remitente.replace(/<[^>]*>/, ""));
    const suyos = c.remitente.includes("<") && firma.length >= 2 ? becados.filter((b) => firma.every((p) => palabras(b.nombre).includes(p))) : [];
    return suyos.length === 1 ? [{ herramienta: "vincular_carta", clave: { carta_id: c.id }, argumentos: { carta_id: c.id, estudiante_id: suyos[0].id }, descanso: 60 }] : [];
  }).slice(0, 8);
}

/** Becas por vencer: el correo que pregunta al patrocinador si sigue, ya escrito en su idioma. */
export async function prepararRenovaciones(items: readonly PrioridadItem[], hoy: string): Promise<Preparada[]> {
  const asignaciones = [...new Set(ids(items, "compromiso_por_vencer", "renovacion_beca"))];
  if (asignaciones.length === 0) return [];

  return (await renovacionesDe(asignaciones)).slice(0, 6).flatMap((r): Preparada[] => {
    const { asunto, mensaje } = borradorDeRenovacion(r, hoy);
    // La herramienta corta en 900: antes que mandar un correo a medias, no se propone.
    return mensaje.length > 900 ? [] : [{ herramienta: "escribir_patrocinador", clave: { patrocinador_id: r.patrocinador_id, vence: r.vence }, argumentos: { patrocinador_id: r.patrocinador_id, vence: r.vence, asunto, mensaje }, descanso: 60 }];
  });
}

export async function prepararViajes(usuarioId: string, gestiona: boolean): Promise<Preparada[]> {
  return (await viajesAbiertos(usuarioId, gestiona)).map((v) => ({ herramienta: "cerrar_viaje", clave: { viaje_id: v.id }, argumentos: { viaje_id: v.id }, descanso: 14 }));
}

import { envolverPlantillaCorreo } from "@/lib/correos-plantillas";
import { consultar } from "@/lib/db";
import { fechaCorta } from "@/lib/fechas";

/** El correo que le pregunta a un patrocinador si sigue: Elly lo redacta y una persona lo lee entero antes de que salga. */
export type Renovacion = { patrocinador_id: string; vence: string; nombre: string; correo: string; idioma: "es" | "en"; becados: string[] };

/** Un solo correo por patrocinador y fecha, aunque patrocine a varios. Solo a quien se le puede escribir. */
export async function renovacionesDe(asignaciones: string[]): Promise<Renovacion[]> {
  return consultar<Renovacion>(
    `SELECT p.id AS patrocinador_id, a.fecha_fin::text AS vence, p.nombre, p.email::text AS correo, CASE WHEN p.idioma = 'en' THEN 'en' ELSE 'es' END AS idioma,
            array_agg(e.nombre ORDER BY e.nombre) AS becados
       FROM asignacion_beca a JOIN patrocinador p ON p.id = a.patrocinador_id JOIN estudiante e ON e.id = a.estudiante_id
      WHERE a.id = ANY($1::uuid[]) AND a.estado = 'activo' AND p.estado = 'activo' AND nullif(p.email::text, '') IS NOT NULL
      GROUP BY p.id, a.fecha_fin ORDER BY a.fecha_fin, p.nombre`,
    [asignaciones],
  );
}

export function borradorDeRenovacion(r: Renovacion, hoy: string): { asunto: string; mensaje: string } {
  const en = r.idioma === "en";
  const lista = new Intl.ListFormat(r.idioma, { type: "conjunction" }).format(r.becados);
  const fecha = fechaCorta(r.vence, r.idioma);
  const paso = r.vence < hoy;

  // Sin cifras ni cuentas: el monto y la forma de aporte se hablan con una persona.
  return en
    ? {
        asunto: "Your scholarship commitment",
        mensaje: `Thank you for supporting ${lista}.\n\nYour commitment ${paso ? "ended" : "ends"} on ${fecha}. Would you like to continue supporting ${r.becados.length === 1 ? "this student" : "these students"} for another period?\n\nReply to this email and we will arrange it with you.`,
      }
    : {
        asunto: "Su compromiso de beca",
        mensaje: `Gracias por apoyar a ${lista}.\n\nSu compromiso ${paso ? "terminó" : "termina"} el ${fecha}. ¿Desea seguir apoyando ${r.becados.length === 1 ? "a este estudiante" : "a estos estudiantes"} por otro período?\n\nResponda a este correo y lo coordinamos con usted.`,
      };
}

/** Lo deja en la cola, una sola vez por `clave`. Devuelve a quién va, o null si ya se mandó o no se le puede escribir. */
export async function encolarCorreoAPatrocinador(id: string, asunto: string, mensaje: string, clave: string): Promise<{ nombre: string; colaId: string } | null> {
  const [p] = await consultar<{ nombre: string; correo: string; idioma: "es" | "en" }>(
    "SELECT nombre, email::text AS correo, CASE WHEN idioma = 'en' THEN 'en' ELSE 'es' END AS idioma FROM patrocinador WHERE id = $1 AND estado = 'activo' AND nullif(email::text, '') IS NOT NULL",
    [id],
  );
  if (!p) return null;

  const en = p.idioma === "en";
  const { html, texto } = envolverPlantillaCorreo({
    idioma: p.idioma, titulo: asunto, saludo: en ? `Dear ${p.nombre},` : `Saludos, ${p.nombre}:`, parrafos: mensaje.split(/\n{2,}/),
    notaPie: en ? "Fundación Global Effect (La Vega, Dominican Republic)." : "Fundación Global Effect (La Vega, RD).",
  });
  const [fila] = await consultar<{ id: string }>(
    `INSERT INTO correo_cola (destinatario, asunto, cuerpo_html, cuerpo_texto, tipo, clave_idempotencia)
     SELECT $1, $2, $3, $4, 'patrocinador', $5 WHERE NOT EXISTS (SELECT 1 FROM correo_cola WHERE clave_idempotencia = $5) RETURNING id`,
    [p.correo, asunto, html, texto, clave],
  );

  return fila ? { nombre: p.nombre, colaId: fila.id } : null;
}

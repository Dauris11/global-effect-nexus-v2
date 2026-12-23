import { getTranslations } from "next-intl/server";

import { enTransaccion } from "@/lib/db";
import type { MotivoSancion } from "@/lib/sanciones";

/**
 * El núcleo de las sanciones, sin sesión ni permisos: lo llaman las acciones de servidor (que sí los comprueban) y la
 * prueba contra la base. La sanción y su aviso se guardan juntos: una sanción de la que el estudiante no se entera
 * no sirve, y un aviso sin sanción detrás tampoco.
 */

const RUTA_ESTUDIANTE = "/portal/estudiante/sanciones";

/** Los textos del aviso en el idioma de quien lo recibe. Se pasan desde fuera para poder probar sin Next. */
export type TextosAviso = (idioma: "es" | "en", clave: "nueva" | "anulada", motivo: MotivoSancion) => Promise<{ titulo: string; mensaje: string }>;

export const textosAviso: TextosAviso = async (idioma, clave, motivo) => {
  const t = await getTranslations({ locale: idioma, namespace: "sanciones" });

  return { titulo: t(`aviso.${clave}.titulo`), mensaje: t(`aviso.${clave}.mensaje`, { motivo: t(`motivo.${motivo}`) }) };
};

type Destino = { usuario_id: string | null; idioma: string | null };

export async function crearSancionEnBase(
  datos: { estudianteId: string; motivo: MotivoSancion; nota: string; autorId: string },
  textos: TextosAviso = textosAviso,
): Promise<{ id: string; avisado: boolean } | null> {
  return enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<{ id: string } & Destino>(
      `WITH nueva AS (
         INSERT INTO sancion (estudiante_id, motivo, nota, creada_por)
         SELECT id, $2, $3, $4 FROM estudiante WHERE id = $1 AND tipo = 'becado'
         RETURNING id, estudiante_id)
       SELECT n.id, u.id AS usuario_id, u.idioma FROM nueva n JOIN estudiante e ON e.id = n.estudiante_id LEFT JOIN usuario u ON u.id = e.usuario_id AND u.activo`,
      [datos.estudianteId, datos.motivo, datos.nota, datos.autorId],
    );
    const fila = rows[0];

    if (!fila) return null;
    if (!fila.usuario_id) return { id: fila.id, avisado: false };

    const { titulo, mensaje } = await textos(fila.idioma === "en" ? "en" : "es", "nueva", datos.motivo);
    // El mensaje no lleva la nota: el aviso sale en la pantalla bloqueada del teléfono, a la vista de cualquiera.
    await cliente.query(`INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace) VALUES ($1, $2, $3, 'sancion', $4)`, [fila.usuario_id, titulo, mensaje, RUTA_ESTUDIANTE]);

    return { id: fila.id, avisado: true };
  });
}

export async function anularSancionEnBase(
  datos: { id: string; motivo: string; autorId: string },
  textos: TextosAviso = textosAviso,
): Promise<{ estudiante_id: string } | null> {
  return enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<{ estudiante_id: string; motivo: MotivoSancion } & Destino>(
      `WITH a AS (
         UPDATE sancion SET anulada_en = now(), anulada_por = $2, anulada_motivo = $3 WHERE id = $1 AND anulada_en IS NULL
         RETURNING estudiante_id, motivo)
       SELECT a.estudiante_id, a.motivo, u.id AS usuario_id, u.idioma FROM a JOIN estudiante e ON e.id = a.estudiante_id LEFT JOIN usuario u ON u.id = e.usuario_id AND u.activo`,
      [datos.id, datos.autorId, datos.motivo],
    );
    const fila = rows[0];

    if (!fila) return null;
    if (fila.usuario_id) {
      const { titulo, mensaje } = await textos(fila.idioma === "en" ? "en" : "es", "anulada", fila.motivo);
      await cliente.query(`INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace) VALUES ($1, $2, $3, 'sancion', $4)`, [fila.usuario_id, titulo, mensaje, RUTA_ESTUDIANTE]);
    }

    return { estudiante_id: fila.estudiante_id };
  });
}

import { getTranslations } from "next-intl/server";

import { consultar } from "@/lib/db";
import { esPermisoContable, type Permiso } from "@/lib/rbac";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";
import { programarDespachoPush } from "@/server/push/despacho";

/**
 * Avisos de lo que otra persona hizo y le toca a alguien: van a la campana y, de ahí, al teléfono y a la app de escritorio.
 * Los textos están en `avisosPortal` y salen en el idioma de quien los recibe.
 *
 * Nunca lanza: la acción que lo llama ya se guardó, y un aviso que falla no puede hacerla pasar por fallida.
 */
export type Aviso = {
  /** Clave en `avisosPortal`, con `titulo` y `mensaje`. */
  clave: string;
  valores?: Record<string, string>;
  tipo: string;
  enlace: string;
  /** Quien lo hizo: no se le avisa de lo suyo. */
  excepto?: string | null;
};
export type TextosDeAviso = (idioma: "es" | "en", aviso: Aviso) => Promise<{ titulo: string; mensaje: string }>;

export const textosDelPortal: TextosDeAviso = async (idioma, { clave, valores }) => {
  const t = await getTranslations({ locale: idioma, namespace: "avisosPortal" });

  return { titulo: t(`${clave}.titulo` as never, valores as never), mensaje: t(`${clave}.mensaje` as never, valores as never) };
};

export async function avisar(para: readonly (string | null | undefined)[], aviso: Aviso, textos: TextosDeAviso = textosDelPortal): Promise<number> {
  const ids = [...new Set(para)].filter((id): id is string => Boolean(id) && id !== aviso.excepto);

  if (ids.length === 0) return 0;

  try {
    const personas = await consultar<{ id: string; en: boolean }>(`SELECT id, coalesce(idioma = 'en', false) AS en FROM usuario WHERE id = ANY($1::uuid[]) AND activo`, [ids]);

    for (const en of [false, true]) {
      const suyos = personas.filter((p) => p.en === en).map((p) => p.id);

      if (suyos.length === 0) continue;
      const { titulo, mensaje } = await textos(en ? "en" : "es", aviso);

      await consultar(`INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace) SELECT unnest($1::uuid[]), $2, $3, $4, $5`, [suyos, titulo, mensaje, aviso.tipo, aviso.enlace]);
    }
    programarDespachoCorreo();
    programarDespachoPush();

    return personas.length;
  } catch (error) {
    console.error(`[avisos] ${aviso.clave}`, error);

    return 0;
  }
}

/** Todas las cuentas activas: solo para lo que es de toda la Fundación, como la reunión mensual. */
export async function todasLasCuentas(): Promise<{ estudiantes: string[]; equipo: string[] }> {
  const filas = await consultar<{ id: string; estudiante: boolean }>(`SELECT u.id, r.nombre = 'estudiante' AS estudiante FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo`).catch(
    (error) => (console.error("[avisos] destinatarios", error), []),
  );

  return { estudiantes: filas.filter((f) => f.estudiante).map((f) => f.id), equipo: filas.filter((f) => !f.estudiante).map((f) => f.id) };
}

/** Las cuentas activas con ese permiso. Uno contable solo cuenta para contable y dueño, como en `usuarioTienePermiso`. */
export async function quienesPueden(permiso: Permiso): Promise<string[]> {
  const filas = await consultar<{ id: string }>(
    `SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id JOIN permiso p ON p.codigo = $1
      WHERE u.activo AND (NOT $2 OR r.nombre IN ('contabilidad', 'owner'))
        AND coalesce((SELECT up.concedido FROM usuario_permiso up WHERE up.usuario_id = u.id AND up.permiso_id = p.id),
                     EXISTS (SELECT 1 FROM rol_permiso rp WHERE rp.rol_id = u.rol_id AND rp.permiso_id = p.id))`,
    [permiso, esPermisoContable(permiso)],
  ).catch((error) => (console.error("[avisos] destinatarios", error), []));

  return filas.map((f) => f.id);
}

/** Las cuentas de estos expedientes. */
export async function cuentasDeEstudiantes(estudiantes: readonly string[]): Promise<string[]> {
  if (estudiantes.length === 0) return [];
  const filas = await consultar<{ id: string }>(`SELECT usuario_id AS id FROM estudiante WHERE id = ANY($1::uuid[]) AND usuario_id IS NOT NULL`, [[...estudiantes]]).catch(
    (error) => (console.error("[avisos] destinatarios", error), []),
  );

  return filas.map((f) => f.id);
}

/** Las cuentas de los becados activos: a quienes tocan la reunión y el servicio del mes. */
export async function cuentasDeBecados(): Promise<string[]> {
  const filas = await consultar<{ id: string }>(`SELECT usuario_id AS id FROM estudiante WHERE estado = 'activo' AND tipo = 'becado' AND usuario_id IS NOT NULL`).catch(
    (error) => (console.error("[avisos] destinatarios", error), []),
  );

  return filas.map((f) => f.id);
}

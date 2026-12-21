import { createHash } from "node:crypto";

import { consultarUna } from "@/lib/db";

/**
 * Limitador de frecuencia por ventana fija: login, recuperar contraseña, segundo
 * paso, formularios públicos (transporte, comida) y webhooks.
 *
 * La cuenta vive en la base (`limite_frecuencia`, migración 0208) porque Vercel
 * corre varias instancias y en memoria cada una llevaba la suya: el cupo real era
 * el tope por el número de instancias. Si la base no responde se usa la memoria de
 * la instancia, que es peor pero no deja la puerta abierta.
 */

type VentanaIp = {
  conteo: number;
  reiniciaEn: number;
};

const ventanas = new Map<string, VentanaIp>();
const MAX_CLAVES = 5000;

/**
 * Extrae la IP del cliente a partir de las cabeceras estándar del proxy
 * (`x-forwarded-for` o `x-real-ip`).
 */
export function ipDeCabeceras(cabeceras: Headers): string {
  const reenviada = cabeceras.get("x-forwarded-for");
  if (reenviada) {
    const primera = reenviada.split(",")[0]?.trim();
    if (primera) return primera;
  }
  return cabeceras.get("x-real-ip")?.trim() || "local";
}

/**
 * Devuelve `true` si la clave aún está dentro del cupo permitido en la ventana,
 * o `false` si ya alcanzó el tope.
 */
export async function permitirFrecuencia(clave: string, limite: number, ventanaMs: number): Promise<boolean> {
  try {
    // La clave lleva IP y correo: se guarda su hash, no el dato.
    const fila = await consultarUna<{ conteo: number }>(
      `INSERT INTO limite_frecuencia (clave, conteo, reinicia_en)
            VALUES ($1, 1, now() + make_interval(secs => $2::float8 / 1000))
       ON CONFLICT (clave) DO UPDATE SET
         conteo = CASE WHEN limite_frecuencia.reinicia_en <= now() THEN 1 ELSE limite_frecuencia.conteo + 1 END,
         reinicia_en = CASE WHEN limite_frecuencia.reinicia_en <= now() THEN EXCLUDED.reinicia_en
                            ELSE limite_frecuencia.reinicia_en END
       RETURNING conteo`,
      [createHash("sha256").update(clave).digest("hex"), ventanaMs],
    );

    // De vez en cuando se barren las vencidas; no hace falta un cron para una tabla así.
    if (Math.random() < 0.01) {
      void consultarUna(`DELETE FROM limite_frecuencia WHERE reinicia_en < now() - interval '1 hour'`).catch(() => undefined);
    }

    return (fila?.conteo ?? 1) <= limite;
  } catch (error) {
    console.error("[frecuencia] sin base, se usa la memoria de la instancia", error);

    return permitirEnMemoria(clave, limite, ventanaMs);
  }
}

/** Respaldo en memoria (también lo usan las pruebas, sin base). */
export function permitirEnMemoria(clave: string, limite: number, ventanaMs: number, ahora = Date.now()): boolean {
  if (ventanas.size > MAX_CLAVES) {
    for (const [k, v] of ventanas) {
      if (v.reiniciaEn <= ahora) ventanas.delete(k);
    }
  }

  const actual = ventanas.get(clave);
  if (!actual || actual.reiniciaEn <= ahora) {
    ventanas.set(clave, { conteo: 1, reiniciaEn: ahora + ventanaMs });
    return true;
  }

  if (actual.conteo >= limite) {
    return false;
  }

  actual.conteo += 1;
  return true;
}


import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";
import { cache } from "react";

import { consultar, consultarUna } from "@/lib/db";
import {
  COOKIE_DISPOSITIVO,
  COOKIE_SEGUNDO_PASO,
  INTENTOS_CODIGO,
  MINUTOS_CODIGO_CORREO,
  type MetodoSegundoPaso,
} from "@/lib/segundo-paso";

/**
 * Núcleo de la verificación en dos pasos (sin «use server»: no son acciones, las usan `auth.ts` y las
 * acciones de `acciones-segundo-paso.ts`). No importa `@/lib/auth` para que `auth.ts` pueda llamarlo.
 *
 * Una sesión cuenta como verificada si trae:
 *   · la cookie `ge_2p` FIRMADA (HMAC) con el id real de la cuenta y una caducidad de 12 h, puesta al pasar
 *     el segundo paso; es de sesión (sin `maxAge`), así que cerrar el navegador la borra; o
 *   · la cookie `ge_disp` de un dispositivo de confianza vigente (token aleatorio; en la base solo su hash).
 */

const HORAS_VERIFICACION = 12;

const OPCIONES = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

/** Secreto de la firma: uno propio si existe; si no, derivado de la clave de servicio (nunca sale del servidor). */
function secreto(): string {
  const propio = process.env.SEGUNDO_PASO_SECRETO;

  if (propio) return propio;

  const base = process.env.SUPABASE_SECRET_KEY;

  if (!base) throw new Error("Falta SEGUNDO_PASO_SECRETO o SUPABASE_SECRET_KEY para firmar el segundo paso.");

  return createHash("sha256").update(`segundo-paso:${base}`).digest("hex");
}

const firmar = (valor: string) => createHmac("sha256", secreto()).update(valor).digest("base64url");
const hash = (valor: string) => createHash("sha256").update(`${secreto()}:${valor}`).digest("hex");

function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);

  return x.length === y.length && timingSafeEqual(x, y);
}

/** El método configurado por la cuenta, o `null` si todavía no lo eligió. */
export const metodoDe = cache(async (usuarioId: string): Promise<MetodoSegundoPaso | null> => {
  const fila = await consultarUna<{ metodo: MetodoSegundoPaso }>(`SELECT metodo FROM segundo_factor WHERE usuario_id = $1`, [usuarioId]);

  return fila?.metodo ?? null;
});

/** ¿Esta sesión ya pasó el segundo paso? (una vez por petición: `cache`). */
export const sesionVerificada = cache(async (usuarioId: string): Promise<boolean> => {
  const almacen = await cookies();
  const firmada = almacen.get(COOKIE_SEGUNDO_PASO)?.value;

  if (firmada) {
    const [id, vence, firma] = firmada.split(".");

    if (id === usuarioId && Number(vence) > Date.now() && firma && iguales(firma, firmar(`${id}.${vence}`))) return true;
  }

  const token = almacen.get(COOKIE_DISPOSITIVO)?.value;

  if (!token) return false;

  // `ultimo_uso` es informativo (lista de dispositivos en Mi perfil): basta con anotarlo una vez por hora.
  // Antes cada página vista desde un dispositivo de confianza era una escritura.
  const fila = await consultarUna<{ id: string }>(
    `WITH d AS (
       SELECT id, ultimo_uso FROM dispositivo_confiable
        WHERE token_hash = $1 AND usuario_id = $2 AND revocado_en IS NULL
     ), u AS (
       UPDATE dispositivo_confiable SET ultimo_uso = now()
        WHERE id IN (SELECT id FROM d WHERE ultimo_uso IS NULL OR ultimo_uso < now() - interval '1 hour')
     )
     SELECT id FROM d`,
    [hash(token), usuarioId],
  );

  return Boolean(fila);
});

/** Marca la sesión como verificada y, si se pidió, deja este dispositivo como de confianza. */
export async function marcarVerificado(usuarioId: string, confiar: boolean, nombreDispositivo: string | null): Promise<void> {
  const almacen = await cookies();
  const vence = Date.now() + HORAS_VERIFICACION * 3_600_000;
  const valor = `${usuarioId}.${vence}`;

  almacen.set(COOKIE_SEGUNDO_PASO, `${valor}.${firmar(valor)}`, OPCIONES);

  if (confiar) {
    const token = randomBytes(32).toString("base64url");

    await consultar(
      `INSERT INTO dispositivo_confiable (usuario_id, token_hash, nombre) VALUES ($1, $2, $3)`,
      [usuarioId, hash(token), nombreDispositivo?.slice(0, 200) ?? null],
    );
    // «Hasta que cierre sesión» (decisión de la Fundación): la cookie dura lo máximo que admite el navegador
    // y se revoca al cerrar sesión en este dispositivo o desde Mi perfil.
    almacen.set(COOKIE_DISPOSITIVO, token, { ...OPCIONES, maxAge: 400 * 24 * 3600 });
  }
}

/** Al cerrar sesión: este dispositivo deja de ser de confianza y se borran las dos cookies. */
export async function olvidarEsteDispositivo(): Promise<void> {
  const almacen = await cookies();
  const token = almacen.get(COOKIE_DISPOSITIVO)?.value;

  if (token) {
    await consultar(`UPDATE dispositivo_confiable SET revocado_en = now() WHERE token_hash = $1 AND revocado_en IS NULL`, [hash(token)]);
  }

  almacen.delete(COOKIE_DISPOSITIVO);
  almacen.delete(COOKIE_SEGUNDO_PASO);
}

/** Revoca todos los dispositivos de confianza de una cuenta (Mi perfil o al cambiar de método). */
export async function revocarDispositivos(usuarioId: string): Promise<void> {
  await consultar(`UPDATE dispositivo_confiable SET revocado_en = now() WHERE usuario_id = $1 AND revocado_en IS NULL`, [usuarioId]);
}

/**
 * Al reiniciar el acceso de una cuenta: fuera los dispositivos de confianza y todas sus sesiones de Supabase. La API de
 * administración de Auth no cierra las sesiones de otra persona por su id, así que se borran en su tabla (los refrescos
 * caen en cascada). El token de acceso ya emitido sigue valiendo hasta que vence.
 */
export async function cerrarAccesosDe(usuarioId: string, authUserId: string): Promise<void> {
  await revocarDispositivos(usuarioId);
  await consultar(`DELETE FROM auth.sessions WHERE user_id = $1`, [authUserId]);
}

/** Crea un código de 6 dígitos para el correo; devuelve el código en claro solo para enviarlo. */
export async function nuevoCodigoCorreo(usuarioId: string): Promise<string | "espera"> {
  // Uno por minuto: evita llenar el buzón (y la cola) a fuerza de pulsar «Enviar».
  const reciente = await consultarUna<{ id: string }>(
    `SELECT id FROM codigo_verificacion WHERE usuario_id = $1 AND creado_en > now() - interval '1 minute'`,
    [usuarioId],
  );

  if (reciente) return "espera";

  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");

  await consultar(
    `INSERT INTO codigo_verificacion (usuario_id, codigo_hash, expira_en)
     VALUES ($1, $2, now() + make_interval(mins => $3))`,
    [usuarioId, hash(codigo), MINUTOS_CODIGO_CORREO],
  );

  return codigo;
}

/**
 * Comprueba un código del correo: el último vigente, con intentos contados. El intento se gasta ANTES de comparar y en la
 * misma sentencia: así varias peticiones a la vez no comparten el mismo intento.
 */
export async function comprobarCodigoCorreo(usuarioId: string, codigo: string): Promise<boolean> {
  const fila = await consultarUna<{ id: string; codigo_hash: string }>(
    `UPDATE codigo_verificacion SET intentos = intentos + 1
      WHERE id = (SELECT id FROM codigo_verificacion
                   WHERE usuario_id = $1 AND usado_en IS NULL AND expira_en > now()
                   ORDER BY creado_en DESC LIMIT 1)
        AND intentos < $2 AND usado_en IS NULL
      RETURNING id, codigo_hash`,
    [usuarioId, INTENTOS_CODIGO],
  );

  if (!fila || !iguales(fila.codigo_hash, hash(codigo.trim()))) return false;

  // Un código vale una sola vez, aunque lleguen dos peticiones con él.
  return Boolean(await consultarUna(`UPDATE codigo_verificacion SET usado_en = now() WHERE id = $1 AND usado_en IS NULL RETURNING id`, [fila.id]));
}

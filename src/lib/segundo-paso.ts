import type { Rol } from "@/lib/rbac";

/**
 * Verificación en dos pasos: valores compartidos (servidor y cliente).
 *
 * Roles que la exigen (decisión de la Fundación, dic 2026): owner y contabilidad por lo sensible de lo que
 * tocan, y developer porque tiene los mismos permisos que owner más lo técnico. Se mira el rol REAL de la
 * cuenta: «Ver como» no la salta.
 */
export const ROLES_SEGUNDO_PASO: readonly Rol[] = ["owner", "developer", "contabilidad"];

export const exigeSegundoPaso = (rolReal: Rol | string): boolean => (ROLES_SEGUNDO_PASO as readonly string[]).includes(rolReal);

export type MetodoSegundoPaso = "totp" | "correo";

/** Cookie firmada: «esta sesión del navegador ya pasó el segundo paso». Sin `maxAge`: muere al cerrarlo. */
export const COOKIE_SEGUNDO_PASO = "ge_2p";

/** Cookie del dispositivo de confianza (token aleatorio; en la base solo su hash). */
export const COOKIE_DISPOSITIVO = "ge_disp";

/** Lo que dura un código por correo. */
export const MINUTOS_CODIGO_CORREO = 10;

export const INTENTOS_CODIGO = 5;

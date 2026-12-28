"use server";

import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { getLocale } from "next-intl/server";

import { redirigir } from "@/i18n/navigation";
import { registrar } from "@/lib/auditoria";
import { obtenerUsuarioActual, type UsuarioSesion } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { ipDeCabeceras, permitirFrecuencia } from "@/lib/frecuencia";
import { exigeSegundoPaso, MINUTOS_CODIGO_CORREO } from "@/lib/segundo-paso";
import { crearClienteServidor } from "@/lib/supabase/server";
import {
  comprobarCodigoCorreo,
  marcarVerificado,
  metodoDe,
  nuevoCodigoCorreo,
  revocarDispositivos,
  sesionVerificada,
} from "@/server/auth/segundo-paso";
import { encolarCorreo, notificarUsuario } from "@/server/compartidos/notificaciones";
import { etiquetaDePrioridades } from "@/server/prioridades/motor";

/**
 * Acciones de la verificación en dos pasos. Usan `obtenerUsuarioActual()` y NO `requerirUsuario()`: esta es
 * justo la puerta que `requerirUsuario` exige, y pasar por él sería un bucle.
 *
 * TOTP (app de autenticación) va con el MFA de Supabase Auth: el secreto lo guarda Supabase y aquí solo se
 * anota que la cuenta eligió ese método. El código por correo es propio (`codigo_verificacion`, solo hash).
 */

const INTENTOS_POR_HORA = 30;
const HORA_MS = 60 * 60_000;

export type EstadoSegundoPaso = {
  estado: "inicial" | "ok" | "enviado" | "espera" | "codigo_invalido" | "sin_sesion" | "error" | "demasiados";
};

/** Quién está detrás (la cuenta real, aunque esté en «Ver como»), si le toca el segundo paso. */
async function cuenta(): Promise<UsuarioSesion | null> {
  const usuario = await obtenerUsuarioActual();

  return usuario && exigeSegundoPaso(usuario.rolReal) ? usuario : null;
}

async function nombreDispositivo(): Promise<string | null> {
  return (await headers()).get("user-agent");
}

async function frecuenciaOk(usuarioId: string): Promise<boolean> {
  const ip = ipDeCabeceras(await headers());

  if (!(await permitirFrecuencia(`2p:${ip}:${usuarioId}`, 8, 60_000))) return false;
  // Segundo tope, por cuenta: el de arriba se reparte entre direcciones. Quien llega aquí ya puso la contraseña buena.
  if (await permitirFrecuencia(`2p-cuenta:${usuarioId}`, INTENTOS_POR_HORA, HORA_MS)) return true;

  if (await permitirFrecuencia(`2p-aviso:${usuarioId}`, 1, HORA_MS)) {
    await notificarUsuario({
      usuarioId,
      titulo: "Demasiados códigos equivocados en tu cuenta",
      mensaje: "Alguien con tu contraseña falló muchas veces el segundo paso. Si no fuiste tú, cambia tu contraseña.",
      tipo: "alerta",
      enlace: "/configuracion/perfil",
    }).catch(() => undefined);
    await registrar({ usuarioId, accion: "seguridad.dos_pasos_agotado", entidad: "usuario", entidadId: usuarioId });
  }

  return false;
}

/** Al activar el segundo paso se avisa a la cuenta: si no fue su dueño, se entera. */
async function avisarActivacion(usuario: UsuarioSesion): Promise<void> {
  await notificarUsuario({
    usuarioId: usuario.realId,
    titulo: "Verificación en dos pasos activada",
    mensaje: "Se activó en tu cuenta. Si no fuiste tú, cambia tu contraseña y avísale a la Fundación.",
    tipo: "aviso",
    enlace: "/configuracion/perfil",
  }).catch(() => undefined);
}

const escaparHtml = (texto: string) =>
  texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function irAlInicio(): Promise<never> {
  redirigir("/inicio", await getLocale());
}

/** Primera vez con app: crea el factor TOTP en Supabase y devuelve el QR y la clave para teclearla a mano. */
export async function prepararTotp(): Promise<{ ok: true; factorId: string; qr: string; secreto: string } | { ok: false }> {
  const usuario = await cuenta();

  if (!usuario) return { ok: false };
  // Con un método ya activo, crear otro factor exige la sesión verificada: si no, quien solo tiene la
  // contraseña registraba SU app y con ella «verificaba» la sesión (dic 2026, guardián de seguridad).
  if ((await metodoDe(usuario.realId)) !== null && !(await sesionVerificada(usuario.realId))) return { ok: false };

  const supabase = await crearClienteServidor();

  // Un intento anterior sin terminar deja un factor «unverified»: se quita para no acumularlos.
  const { data: lista } = await supabase.auth.mfa.listFactors();

  for (const f of lista?.all ?? []) {
    if (f.factor_type === "totp" && f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `Portal GlobalEffect ${Date.now()}`,
    issuer: "Portal GlobalEffect",
  });

  if (error || !data) {
    console.error("[2p] no se pudo preparar TOTP", error);
    return { ok: false };
  }

  return { ok: true, factorId: data.id, qr: data.totp.qr_code, secreto: data.totp.secret };
}

/** Confirma el QR recién escaneado (primera vez) o verifica el código de la app al entrar. */
export async function verificarTotp(_previo: EstadoSegundoPaso, datos: FormData): Promise<EstadoSegundoPaso> {
  const usuario = await cuenta();

  if (!usuario) return { estado: "sin_sesion" };
  if (!(await frecuenciaOk(usuario.realId))) return { estado: "demasiados" };

  const codigo = String(datos.get("codigo") ?? "").replace(/\s/g, "");
  const confiar = datos.get("confiar") === "1";
  const supabase = await crearClienteServidor();
  const metodo = await metodoDe(usuario.realId);
  const configurando = metodo === null;

  if (!/^\d{6}$/.test(codigo)) return { estado: "codigo_invalido" };
  // Con el correo como método, un código de app no vale (y al revés, en `verificarCodigoCorreo`).
  if (metodo !== null && metodo !== "totp") return { estado: "codigo_invalido" };

  // El factor del formulario solo cuenta al CONFIGURAR (es el recién escaneado). Al entrar vale únicamente
  // el factor ya verificado de la cuenta: si no, cualquiera mandaba el id de un factor suyo.
  let factorId = configurando ? String(datos.get("factor") ?? "") : "";

  if (!factorId) {
    const { data } = await supabase.auth.mfa.listFactors();

    factorId = data?.totp.find((f) => f.status === "verified")?.id ?? "";
  }

  if (!factorId) return { estado: "error" };

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: codigo });

  if (error) return { estado: "codigo_invalido" };

  if (configurando) {
    await consultar(
      `INSERT INTO segundo_factor (usuario_id, metodo) VALUES ($1, 'totp')
       ON CONFLICT (usuario_id) DO UPDATE SET metodo = 'totp', activado_en = now()`,
      [usuario.realId],
    );
  }

  await marcarVerificado(usuario.realId, confiar, await nombreDispositivo());
  // Recién activada: la prioridad «Activar la verificación en dos pasos» del Inicio sale ya, no en 60 s.
  if (configurando) {
    updateTag(etiquetaDePrioridades(usuario.id));
    await avisarActivacion(usuario);
  }
  await registrar({
    usuarioId: usuario.realId,
    accion: configurando ? "seguridad.dos_pasos_activado" : "sesion.dos_pasos",
    entidad: "usuario",
    entidadId: usuario.realId,
    datos: { metodo: "totp", confiar },
  });

  return irAlInicio();
}

/** Envía un código de 6 dígitos al correo de la cuenta. */
export async function enviarCodigoCorreo(_previo: EstadoSegundoPaso, _datos: FormData): Promise<EstadoSegundoPaso> {
  void _datos;
  const usuario = await cuenta();

  if (!usuario) return { estado: "sin_sesion" };
  // Con la app como método el correo no es una salida alternativa: bajaría el segundo paso a «tener el correo».
  if ((await metodoDe(usuario.realId)) === "totp") return { estado: "error" };

  const codigo = await nuevoCodigoCorreo(usuario.realId);

  if (codigo === "espera") return { estado: "espera" };

  // Texto sencillo y sin enlaces: un código no se pulsa, se copia (y así no hay enlace que suplantar).
  await encolarCorreo({
    destinatario: usuario.email,
    // El código va solo en el cuerpo: el asunto se ve en listas de envíos y en la pantalla bloqueada del teléfono.
    asunto: "Tu código del Portal GlobalEffect",
    cuerpoHtml: `<p>Hola ${escaparHtml(usuario.nombre)}:</p><p>Tu código para entrar al Portal GlobalEffect es</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${codigo}</p><p>Vence en ${MINUTOS_CODIGO_CORREO} minutos. Si no fuiste tú, cambia tu contraseña y avísale a la Fundación.</p>`,
    cuerpoTexto: `Tu código para entrar al Portal GlobalEffect es ${codigo}. Vence en ${MINUTOS_CODIGO_CORREO} minutos.`,
    tipo: "segundo_paso",
  });

  return { estado: "enviado" };
}

/** Verifica el código del correo (al entrar o al configurarlo por primera vez). */
export async function verificarCodigoCorreo(_previo: EstadoSegundoPaso, datos: FormData): Promise<EstadoSegundoPaso> {
  const usuario = await cuenta();

  if (!usuario) return { estado: "sin_sesion" };
  if (!(await frecuenciaOk(usuario.realId))) return { estado: "demasiados" };

  const codigo = String(datos.get("codigo") ?? "").replace(/\s/g, "");
  const confiar = datos.get("confiar") === "1";

  const metodo = await metodoDe(usuario.realId);
  const configurando = metodo === null;

  if (metodo !== null && metodo !== "correo") return { estado: "codigo_invalido" };
  if (!/^\d{6}$/.test(codigo) || !(await comprobarCodigoCorreo(usuario.realId, codigo))) {
    return { estado: "codigo_invalido" };
  }

  if (configurando) {
    await consultar(
      `INSERT INTO segundo_factor (usuario_id, metodo) VALUES ($1, 'correo')
       ON CONFLICT (usuario_id) DO UPDATE SET metodo = 'correo', activado_en = now()`,
      [usuario.realId],
    );
  }

  await marcarVerificado(usuario.realId, confiar, await nombreDispositivo());
  // Recién activada: la prioridad «Activar la verificación en dos pasos» del Inicio sale ya, no en 60 s.
  if (configurando) {
    updateTag(etiquetaDePrioridades(usuario.id));
    await avisarActivacion(usuario);
  }
  await registrar({
    usuarioId: usuario.realId,
    accion: configurando ? "seguridad.dos_pasos_activado" : "sesion.dos_pasos",
    entidad: "usuario",
    entidadId: usuario.realId,
    datos: { metodo: "correo", confiar },
  });

  return irAlInicio();
}

/**
 * Cambiar de método (desde Mi perfil): solo con la sesión ya verificada. Quita el método y el factor TOTP,
 * revoca los dispositivos de confianza y manda a configurar de nuevo.
 */
export async function cambiarMetodoSegundoPaso(): Promise<void> {
  const usuario = await cuenta();

  if (!usuario || !(await sesionVerificada(usuario.realId))) return;

  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.mfa.listFactors();

  for (const f of data?.all ?? []) await supabase.auth.mfa.unenroll({ factorId: f.id });

  await consultar(`DELETE FROM segundo_factor WHERE usuario_id = $1`, [usuario.realId]);
  await revocarDispositivos(usuario.realId);
  await registrar({ usuarioId: usuario.realId, accion: "seguridad.dos_pasos_reiniciado", entidad: "usuario", entidadId: usuario.realId });

  redirigir("/verificacion/configurar", await getLocale());
}

/**
 * Tras elegir una contraseña nueva: se olvidan los dispositivos de confianza y se cierran las demás sesiones de la cuenta,
 * para que solo quede abierta la de quien acaba de cambiarla. Vale para cualquier rol y solo toca la cuenta propia.
 */
export async function cerrarOtrosAccesos(): Promise<{ ok: boolean }> {
  const usuario = await obtenerUsuarioActual();

  if (!usuario) return { ok: false };

  await revocarDispositivos(usuario.realId);
  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signOut({ scope: "others" });

  if (error) console.error("[auth] no se pudieron cerrar las otras sesiones", error.message);
  await registrar({ usuarioId: usuario.realId, accion: "seguridad.clave_cambiada", entidad: "usuario", entidadId: usuario.realId, datos: { otras_sesiones_cerradas: !error } });

  return { ok: !error };
}

/** Olvida todos los dispositivos de confianza (Mi perfil): en el próximo acceso se pedirá el código. */
export async function olvidarDispositivos(): Promise<void> {
  const usuario = await cuenta();

  // Desde Mi perfil, que ya exige la sesión verificada; aquí se repite porque la acción se puede invocar sola.
  if (!usuario || ((await metodoDe(usuario.realId)) !== null && !(await sesionVerificada(usuario.realId)))) return;

  await revocarDispositivos(usuario.realId);
  await registrar({ usuarioId: usuario.realId, accion: "seguridad.dispositivos_olvidados", entidad: "usuario", entidadId: usuario.realId });
}

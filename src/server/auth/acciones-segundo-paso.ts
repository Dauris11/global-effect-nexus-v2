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
import { encolarCorreo } from "@/server/compartidos/notificaciones";
import { etiquetaDePrioridades } from "@/server/prioridades/motor";

/**
 * Acciones de la verificación en dos pasos. Usan `obtenerUsuarioActual()` y NO `requerirUsuario()`: esta es
 * justo la puerta que `requerirUsuario` exige, y pasar por él sería un bucle.
 *
 * TOTP (app de autenticación) va con el MFA de Supabase Auth: el secreto lo guarda Supabase y aquí solo se
 * anota que la cuenta eligió ese método. El código por correo es propio (`codigo_verificacion`, solo hash).
 */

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

  return permitirFrecuencia(`2p:${ip}:${usuarioId}`, 8, 60_000);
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
  let factorId = String(datos.get("factor") ?? "");

  if (!/^\d{6}$/.test(codigo)) return { estado: "codigo_invalido" };

  if (!factorId) {
    const { data } = await supabase.auth.mfa.listFactors();

    factorId = data?.totp.find((f) => f.status === "verified")?.id ?? "";
  }

  if (!factorId) return { estado: "error" };

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: codigo });

  if (error) return { estado: "codigo_invalido" };

  const configurando = (await metodoDe(usuario.realId)) === null;

  if (configurando) {
    await consultar(
      `INSERT INTO segundo_factor (usuario_id, metodo) VALUES ($1, 'totp')
       ON CONFLICT (usuario_id) DO UPDATE SET metodo = 'totp', activado_en = now()`,
      [usuario.realId],
    );
  }

  await marcarVerificado(usuario.realId, confiar, await nombreDispositivo());
  // Recién activada: la prioridad «Activar la verificación en dos pasos» del Inicio sale ya, no en 60 s.
  if (configurando) updateTag(etiquetaDePrioridades(usuario.id));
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

  const codigo = await nuevoCodigoCorreo(usuario.realId);

  if (codigo === "espera") return { estado: "espera" };

  // Texto sencillo y sin enlaces: un código no se pulsa, se copia (y así no hay enlace que suplantar).
  await encolarCorreo({
    destinatario: usuario.email,
    asunto: `Tu código del Portal GlobalEffect: ${codigo}`,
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

  if (!/^\d{6}$/.test(codigo) || !(await comprobarCodigoCorreo(usuario.realId, codigo))) {
    return { estado: "codigo_invalido" };
  }

  const configurando = (await metodoDe(usuario.realId)) === null;

  if (configurando) {
    await consultar(
      `INSERT INTO segundo_factor (usuario_id, metodo) VALUES ($1, 'correo')
       ON CONFLICT (usuario_id) DO UPDATE SET metodo = 'correo', activado_en = now()`,
      [usuario.realId],
    );
  }

  await marcarVerificado(usuario.realId, confiar, await nombreDispositivo());
  // Recién activada: la prioridad «Activar la verificación en dos pasos» del Inicio sale ya, no en 60 s.
  if (configurando) updateTag(etiquetaDePrioridades(usuario.id));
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

/** Olvida todos los dispositivos de confianza (Mi perfil): en el próximo acceso se pedirá el código. */
export async function olvidarDispositivos(): Promise<void> {
  const usuario = await cuenta();

  if (!usuario) return;

  await revocarDispositivos(usuario.realId);
  await registrar({ usuarioId: usuario.realId, accion: "seguridad.dispositivos_olvidados", entidad: "usuario", entidadId: usuario.realId });
}

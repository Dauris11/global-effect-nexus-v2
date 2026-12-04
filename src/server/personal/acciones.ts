"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import {
  armarCorreoBienvenida,
  armarCorreoRecuperacion,
  armarCorreoReinicioAcceso,
  origenDelSitio,
  urlConIdioma,
  urlLogoCorreo,
} from "@/lib/correos-plantillas";
import { consultarUna, enTransaccion } from "@/lib/db";
import { esRol, ROLES_ASIGNABLES } from "@/lib/rbac";
import { rolesAsignablesPor, validarCambioDeCuenta, type CambioDeCuenta, type ErrorAsignacionRol } from "@/lib/roles";
import {
  actualizarIdentidad,
  crearIdentidad,
  eliminarIdentidad,
  enlaceYCodigoParaEstablecerClave,
  reiniciarContrasena,
} from "@/lib/supabase/admin";
import { borrarAvatar } from "@/lib/supabase/almacen";
import { encolarCorreo } from "@/server/compartidos/notificaciones";

/**
 * Gestión de cuentas del equipo. Solo `usuarios.administrar`, que en la base lo
 * tiene únicamente `owner`.
 *
 * El permiso se exige con `requerirPermiso` y no con una lista de roles: si
 * mañana se crea otro rol de administración, basta con darle el permiso en la
 * base y esto lo respeta sin tocar código. Es además lo que el usuario pidió: un
 * solo portal capaz de crear cuentas.
 *
 * Crear una cuenta son DOS escrituras en dos sistemas: la fila en `usuario` —el
 * perfil y el rol, que es nuestro— y la identidad en Supabase Auth —el correo y
 * la contraseña, que es de ellos—. El orden importa: primero la fila, después la
 * identidad, porque el trigger `handle_new_auth_user` de la 0016 enlaza por
 * correo y solo enlaza si el usuario ya existe. Al revés, la identidad quedaría
 * suelta y su dueño autenticado pero sin acceso a nada.
 *
 * Si la segunda escritura falla, se deshace la primera. Media cuenta creada es
 * peor que ninguna: aparece en la lista, no puede entrar, y nadie sabe por qué.
 */

export type EstadoCuenta = {
  estado:
    | "inicial"
    | "ok"
    | "no_permitido"
    | "correo_invalido"
    | "correo_repetido"
    | "nombre_vacio"
    | "rol_invalido"
    // Reglas de asignación (src/lib/roles.ts → validarCambioDeCuenta).
    | "solo_developer"
    | "solo_owner"
    | "ultimo_owner"
    | "tiene_historial"
    | "no_encontrada"
    // Suspender pide un motivo: queda en la cuenta y en la auditoría (0184).
    | "motivo_vacio"
    | "error";
  /**
   * Contraseña temporal, solo al crear y solo esta vez.
   *
   * No se guarda ni se vuelve a mostrar: la tiene Supabase Auth cifrada y aquí
   * no queda copia. Quien crea la cuenta se la pasa a su dueño por donde
   * corresponda, y esa persona la cambia al entrar.
   */
  contrasena?: string;
};

/**
 * Contraseña temporal legible: cuatro grupos de cuatro caracteres.
 *
 * Legible porque hay que dictarla o pegarla en un mensaje, y `randomBytes` para
 * que no sea adivinable: `Math.random()` no sirve para una credencial. Sin
 * caracteres que se confundan al leerlos en voz alta (l/1, O/0).
 */
function contrasenaTemporal(): string {
  const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(16);
  const cuerpo = [...bytes].map((b) => alfabeto[b % alfabeto.length]).join("");

  return cuerpo.match(/.{1,4}/g)!.join("-");
}

/**
 * Valida en el SERVIDOR las reglas de asignación de roles (developer, owner y último owner) contra el estado real
 * de la base. Devuelve el estado de error o `null` si el cambio procede. Esconder un botón en la UI no cuenta.
 */
async function reglaDeAsignacion(
  actorRol: string,
  objetivoId: string,
  cambio: CambioDeCuenta,
): Promise<{ error: ErrorAsignacionRol | null; objetivo: { rol: string; activo: boolean; email: string } | null }> {
  const objetivo = await consultarUna<{ rol: string; activo: boolean; email: string }>(
    `SELECT r.nombre AS rol, u.activo, u.email::text AS email
       FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE u.id = $1`,
    [objetivoId],
  );

  if (!objetivo) return { error: null, objetivo: null };

  const total = await consultarUna<{ n: number }>(
    `SELECT count(*)::int AS n
       FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE r.nombre = 'owner' AND u.activo`,
  );

  return {
    error: validarCambioDeCuenta({
      actorRol,
      objetivoRol: objetivo.rol,
      objetivoActivo: objetivo.activo,
      cambio,
      propietariosActivos: total?.n ?? 0,
    }),
    objetivo,
  };
}

/** El trigger `proteger_ultimo_owner` (0144) es el respaldo si dos cambios se cruzan: se traduce igual. */
const esUltimoOwner = (error: unknown): boolean => error instanceof Error && error.message.includes("ultimo_owner");

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function crearCuenta(
  _previo: EstadoCuenta,
  datos: FormData,
): Promise<EstadoCuenta> {
  const admin = await requerirPermiso("usuarios.administrar");

  const email = String(datos.get("email") ?? "").trim().toLowerCase();
  const nombre = String(datos.get("nombre") ?? "").trim().slice(0, 120);
  // Estudiante externo (0184): toma clases de Global Effect 360 sin ser becado. Su rol es `estudiante`, que no
  // está en ROLES_ASIGNABLES a propósito: los becados reciben la cuenta desde su expediente, nunca desde aquí.
  const externo = String(datos.get("tipo") ?? "") === "externo";
  const rol = externo ? "estudiante" : String(datos.get("rol") ?? "");
  const idioma = String(datos.get("idioma") ?? "es") === "en" ? "en" : "es";
  const descripcionRaw = String(datos.get("descripcion") ?? "").trim().slice(0, 280);
  const descripcion = descripcionRaw || null;

  if (!CORREO.test(email)) return { estado: "correo_invalido" };
  if (!nombre) return { estado: "nombre_vacio" };
  if (!esRol(rol) || (!externo && !ROLES_ASIGNABLES.includes(rol))) {
    return { estado: "rol_invalido" };
  }
  if (!externo && !rolesAsignablesPor(admin.rolReal).includes(rol)) {
    return { estado: rol === "developer" ? "solo_developer" : "solo_owner" };
  }

  const contrasena = contrasenaTemporal();

  try {
    // 1. El perfil (y, para un externo, su ficha mínima de estudiante en la MISMA transacción: la
    //    inscripción a 360 y las entregas van por `estudiante_id`). `ON CONFLICT DO NOTHING` en vez de
    //    UPSERT: si el correo ya existe se responde "repetido" en lugar de cambiarle el rol a alguien
    //    por error al teclear un correo que ya estaba.
    const creado = await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query<{ id: string }>(
        `INSERT INTO usuario (email, nombre, idioma, descripcion, activo, rol_id)
         VALUES ($1, $2, $3, $4, TRUE, (SELECT id FROM rol WHERE nombre = $5))
         ON CONFLICT (email) DO NOTHING
         RETURNING id`,
        [email, nombre, idioma, descripcion, rol],
      );

      if (!rows[0]) return null;

      if (externo) {
        await cliente.query(
          `INSERT INTO estudiante (nombre, email, tipo, estado, usuario_id)
           VALUES ($1, $2, 'externo'::tipo_estudiante, 'activo'::estado_estudiante, $3)`,
          [nombre, email, rows[0].id],
        );
      }

      return rows[0];
    });

    if (!creado) return { estado: "correo_repetido" };

    // 2. La identidad de acceso.
    const identidad = await crearIdentidad(email, nombre, contrasena);

    if (!identidad.ok) {
      // Deshacer el perfil (y la ficha del externo): sin identidad no puede entrar, y dejarlo en la
      // lista solo confunde a quien la mire.
      await enTransaccion(async (cliente) => {
        await cliente.query(`DELETE FROM estudiante WHERE usuario_id = $1 AND tipo::text = 'externo'`, [creado.id]);
        await cliente.query(`DELETE FROM usuario WHERE id = $1`, [creado.id]);
      });

      return {
        estado: identidad.motivo === "existe" ? "correo_repetido" : "error",
      };
    }

    await consultarUna(
      `UPDATE usuario SET auth_user_id = $2 WHERE id = $1 RETURNING id`,
      [creado.id, identidad.id],
    );

    await registrar({
      usuarioId: admin.id,
      accion: "cuenta.creada",
      entidad: "usuario",
      entidadId: creado.id,
      // Nunca la contraseña. Que la cuenta se creó y con qué rol es auditoría;
      // la credencial, no.
      datos: { email, rol, externo },
    });

    // Envío de bienvenida en segundo plano (un fallo de correo nunca revierte la cuenta).
    try {
      const cabeceras = await headers();
      const origen = origenDelSitio(cabeceras);
      const tRoles = await getTranslations({ locale: "es", namespace: "roles" });
      const generado = await enlaceYCodigoParaEstablecerClave(
        email,
        urlConIdioma("/establecer-clave", "es", origen),
      ).catch(() => null);
      const enlaceCodigo = generado?.codigo
        ? `${urlConIdioma("/establecer-clave", "es", origen)}?modo=codigo&email=${encodeURIComponent(email)}`
        : null;
      const correo = armarCorreoBienvenida({
        nombre,
        correo: email,
        rolEtiqueta: tRoles(rol),
        enlaceAcceso: urlConIdioma("/login", "es", origen),
        enlaceClave: generado?.enlace ?? null,
        codigoOtp: generado?.codigo ?? null,
        enlaceCodigo,
        logoUrl: urlLogoCorreo(origen),
        idioma: "es",
      });
      await encolarCorreo({
        destinatario: email,
        asunto: correo.asunto,
        cuerpoHtml: correo.html,
        cuerpoTexto: correo.texto,
        tipo: "bienvenida",
      });
    } catch (errCorreo) {
      console.error("[personal] no se pudo encolar bienvenida", errCorreo);
    }
  } catch (error) {
    console.error("[personal] no se pudo crear la cuenta", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok", contrasena };
}

/**
 * Cambia el rol de una cuenta.
 *
 * No se puede cambiar el propio rol, y es a propósito: quitarse sin querer
 * `usuarios.administrar` deja el sistema sin nadie capaz de devolvérselo.
 */
export async function cambiarRol(
  _previo: EstadoCuenta,
  datos: FormData,
): Promise<EstadoCuenta> {
  const admin = await requerirPermiso("usuarios.administrar");

  const id = String(datos.get("id") ?? "");
  const rol = String(datos.get("rol") ?? "");

  if (!esUuid(id)) return { estado: "no_encontrada" };
  if (!esRol(rol) || !ROLES_ASIGNABLES.includes(rol)) {
    return { estado: "rol_invalido" };
  }
  if (id === admin.id) return { estado: "no_permitido" };

  const regla = await reglaDeAsignacion(admin.rolReal, id, { tipo: "rol", nuevoRol: rol });

  if (regla.error) return { estado: regla.error };

  try {
    const cambiado = await consultarUna<{ id: string; antes: string }>(
      `UPDATE usuario u
          SET rol_id = (SELECT id FROM rol WHERE nombre = $2)
        FROM rol viejo
        WHERE u.id = $1
          AND viejo.id = u.rol_id
          AND viejo.nombre <> $2
      RETURNING u.id, viejo.nombre AS antes`,
      [id, rol],
    );

    if (!cambiado) return { estado: "no_encontrada" };

    await registrar({
      usuarioId: admin.id,
      accion: "cuenta.rol_cambiado",
      entidad: "usuario",
      entidadId: cambiado.id,
      // Quién (usuario_id), cuándo (created_at), valor anterior y nuevo.
      datos: { antes: cambiado.antes, despues: rol, email: regla.objetivo?.email },
    });
  } catch (error) {
    if (esUltimoOwner(error)) return { estado: "ultimo_owner" };
    console.error("[personal] no se pudo cambiar el rol", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

/**
 * Activa o desactiva una cuenta.
 *
 * Desactivar y no borrar: `obtenerUsuarioActual` deja fuera a quien tenga
 * `activo = false`, así que la persona no entra, pero sus tareas, sus notas y su
 * rastro en `audit_log` siguen apuntando a alguien con nombre. Borrar la fila
 * dejaría huérfano todo lo que hizo.
 */
export async function alternarCuenta(
  _previo: EstadoCuenta,
  datos: FormData,
): Promise<EstadoCuenta> {
  const admin = await requerirPermiso("usuarios.administrar");

  const id = String(datos.get("id") ?? "");
  const activar = String(datos.get("activar") ?? "") === "1";
  const motivo = String(datos.get("motivo") ?? "").trim().slice(0, 500);

  if (!esUuid(id)) return { estado: "no_encontrada" };
  if (id === admin.id) return { estado: "no_permitido" };
  // Sin motivo, nadie sabe meses después por qué alguien no puede entrar.
  if (!activar && motivo.length < 3) return { estado: "motivo_vacio" };

  const regla = await reglaDeAsignacion(admin.rolReal, id, activar ? { tipo: "activar" } : { tipo: "desactivar" });

  if (regla.error) return { estado: regla.error };

  try {
    // Suspender ES `activo = false` (lo respetan el login, el trigger del último owner y las reglas de roles);
    // las tres columnas solo dicen por qué, quién y cuándo, y reactivar las vacía.
    const cambiada = await consultarUna<{ id: string; email: string }>(
      `UPDATE usuario
          SET activo = $2,
              suspendido_motivo = CASE WHEN $2 THEN NULL ELSE $3 END,
              suspendido_por    = CASE WHEN $2 THEN NULL ELSE $4::uuid END,
              suspendido_en     = CASE WHEN $2 THEN NULL ELSE now() END
        WHERE id = $1
          AND activo <> $2
      RETURNING id, email::text AS email`,
      [id, activar, motivo || null, admin.realId],
    );

    if (!cambiada) return { estado: "no_encontrada" };

    await registrar({
      usuarioId: admin.realId,
      accion: activar ? "cuenta.activada" : "cuenta.desactivada",
      entidad: "usuario",
      entidadId: cambiada.id,
      datos: activar ? { email: cambiada.email } : { email: cambiada.email, motivo },
    });
  } catch (error) {
    if (esUltimoOwner(error)) return { estado: "ultimo_owner" };
    console.error("[personal] no se pudo alternar la cuenta", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

/**
 * Genera una contraseña temporal nueva para una cuenta que ya existe y envía
 * además un enlace de un solo uso por correo para que el usuario elija la suya.
 */
export async function reiniciarAcceso(
  _previo: EstadoCuenta,
  datos: FormData,
): Promise<EstadoCuenta> {
  const admin = await requerirPermiso("usuarios.administrar");

  const id = String(datos.get("id") ?? "");

  if (!esUuid(id)) return { estado: "no_encontrada" };

  // Reiniciar el acceso es poder entrar como esa persona: a un developer solo lo hace otro developer.
  const regla = await reglaDeAsignacion(admin.rolReal, id, { tipo: "reiniciar_acceso" });

  if (regla.error) return { estado: regla.error };

  const cuenta = await consultarUna<{
    auth_user_id: string | null;
    email: string;
    nombre: string;
    idioma: string;
  }>(
    `SELECT auth_user_id, email::text AS email, nombre, idioma FROM usuario WHERE id = $1`,
    [id],
  );

  if (!cuenta?.auth_user_id) return { estado: "no_encontrada" };

  const contrasena = contrasenaTemporal();

  if (!(await reiniciarContrasena(cuenta.auth_user_id, contrasena))) {
    return { estado: "error" };
  }

  try {
    const cabeceras = await headers();
    const origen = origenDelSitio(cabeceras);
    const idioma = cuenta.idioma === "en" ? "en" : "es";
    const destino = urlConIdioma("/recuperar/nueva", idioma, origen);
    const generado = await enlaceYCodigoParaEstablecerClave(
      cuenta.email,
      destino,
    ).catch(() => null);

    if (generado) {
      const correo = armarCorreoReinicioAcceso({
        nombre: cuenta.nombre,
        enlace: generado.enlace,
        codigoOtp: generado.codigo,
        enlaceCodigo: generado.codigo
          ? `${destino}?modo=codigo&email=${encodeURIComponent(cuenta.email)}`
          : null,
        logoUrl: urlLogoCorreo(origen),
        idioma,
      });
      await encolarCorreo({
        destinatario: cuenta.email,
        asunto: correo.asunto,
        cuerpoHtml: correo.html,
        cuerpoTexto: correo.texto,
        tipo: "reinicio_acceso",
      });
    }
  } catch (errCorreo) {
    console.error("[personal] no se pudo encolar reinicio de acceso", errCorreo);
  }

  await registrar({
    usuarioId: admin.id,
    accion: "cuenta.acceso_reiniciado",
    entidad: "usuario",
    entidadId: id,
    datos: { email: cuenta.email },
  });

  refrescar();

  return { estado: "ok", contrasena };
}

export type EstadoRecuperacion = {
  estado:
    | "inicial"
    | "ok"
    | "no_encontrada"
    | "sin_acceso"
    | "solo_developer"
    | "error";
  correo?: string;
};

/**
 * Envía un correo de recuperación de contraseña a una cuenta activa existente
 * sin modificar su contraseña actual hasta que el usuario abra el enlace.
 */
export async function enviarCorreoRecuperacion(
  _previo: EstadoRecuperacion,
  datos: FormData,
): Promise<EstadoRecuperacion> {
  const admin = await requerirPermiso("usuarios.administrar");

  const id = String(datos.get("id") ?? "").trim();

  if (!esUuid(id)) return { estado: "no_encontrada" };

  const regla = await reglaDeAsignacion(admin.rolReal, id, { tipo: "reiniciar_acceso" });

  if (regla.error === "solo_developer") return { estado: "solo_developer" };

  const cuenta = await consultarUna<{
    id: string;
    nombre: string;
    email: string;
    idioma: string;
    activo: boolean;
    auth_user_id: string | null;
  }>(
    `SELECT id, nombre, email::text AS email, idioma, activo, auth_user_id
       FROM public.usuario
      WHERE id = $1`,
    [id],
  );

  if (!cuenta) return { estado: "no_encontrada" };
  if (!cuenta.activo || !cuenta.auth_user_id) return { estado: "sin_acceso" };

  try {
    const cabeceras = await headers();
    const origen = origenDelSitio(cabeceras);
    const idioma = cuenta.idioma === "en" ? "en" : "es";
    const destino = urlConIdioma("/recuperar/nueva", idioma, origen);
    const generado = await enlaceYCodigoParaEstablecerClave(
      cuenta.email,
      destino,
    );

    if (!generado) return { estado: "error" };

    const correo = armarCorreoRecuperacion({
      nombre: cuenta.nombre,
      enlace: generado.enlace,
      codigoOtp: generado.codigo,
      enlaceCodigo: generado.codigo
        ? `${destino}?modo=codigo&email=${encodeURIComponent(cuenta.email)}`
        : null,
      logoUrl: urlLogoCorreo(origen),
      idioma,
    });

    await encolarCorreo({
      destinatario: cuenta.email,
      asunto: correo.asunto,
      cuerpoHtml: correo.html,
      cuerpoTexto: correo.texto,
      tipo: "recuperacion",
    });

    await registrar({
      usuarioId: admin.id,
      accion: "cuenta.recuperacion_enviada",
      entidad: "usuario",
      entidadId: id,
      datos: { email: cuenta.email },
    });

    return { estado: "ok", correo: cuenta.email };
  } catch (error) {
    console.error("[personal] no se pudo enviar correo de recuperación", error);
    return { estado: "error" };
  }
}

/** Actualiza datos básicos, idioma, rol y estado de una cuenta existente desde Personal. */
export async function editarCuenta(
  _previo: EstadoCuenta,
  datos: FormData,
): Promise<EstadoCuenta> {
  const admin = await requerirPermiso("usuarios.administrar");

  const id = String(datos.get("id") ?? "").trim();
  const nombre = String(datos.get("nombre") ?? "").trim().slice(0, 120);
  const email = String(datos.get("email") ?? "").trim().toLowerCase();
  const idioma = String(datos.get("idioma") ?? "es") === "en" ? "en" : "es";
  const descripcionRaw = String(datos.get("descripcion") ?? "").trim().slice(0, 280);
  const descripcion = descripcionRaw || null;
  const rolSolicitado = datos.has("rol") ? String(datos.get("rol") ?? "") : null;
  const activoSolicitado = datos.has("activo") ? String(datos.get("activo") ?? "") === "1" : null;

  if (!esUuid(id)) return { estado: "no_encontrada" };
  if (!nombre) return { estado: "nombre_vacio" };
  if (!CORREO.test(email)) return { estado: "correo_invalido" };

  const actual = await consultarUna<{
    id: string;
    email: string;
    nombre: string;
    idioma: string;
    descripcion: string | null;
    activo: boolean;
    auth_user_id: string | null;
    rol: string;
  }>(
    `SELECT u.id,
            u.email::text AS email,
            u.nombre,
            u.idioma,
            u.descripcion,
            u.activo,
            u.auth_user_id,
            r.nombre AS rol
       FROM usuario u
       JOIN rol r ON r.id = u.rol_id
      WHERE u.id = $1`,
    [id],
  );

  if (!actual) return { estado: "no_encontrada" };
  if (actual.rol === "developer" && admin.rolReal !== "developer") {
    return { estado: "solo_developer" };
  }

  const nuevoRol = rolSolicitado ?? actual.rol;
  const nuevoActivo = activoSolicitado ?? actual.activo;
  const motivoSuspension = String(datos.get("motivo") ?? "").trim().slice(0, 500) || null;

  if (actual.activo && !nuevoActivo && !motivoSuspension) return { estado: "motivo_vacio" };

  if (nuevoRol !== actual.rol) {
    if (id === admin.id) return { estado: "no_permitido" };
    if (!esRol(nuevoRol) || !ROLES_ASIGNABLES.includes(nuevoRol)) {
      return { estado: "rol_invalido" };
    }
    const reglaRol = await reglaDeAsignacion(admin.rolReal, id, { tipo: "rol", nuevoRol });
    if (reglaRol.error) return { estado: reglaRol.error };
  }

  if (nuevoActivo !== actual.activo) {
    if (id === admin.id) return { estado: "no_permitido" };
    const reglaActivo = await reglaDeAsignacion(
      admin.rolReal,
      id,
      nuevoActivo ? { tipo: "activar" } : { tipo: "desactivar" },
    );
    if (reglaActivo.error) return { estado: reglaActivo.error };
  }

  if (email !== actual.email.toLowerCase()) {
    const repetido = await consultarUna<{ id: string }>(
      `SELECT id FROM usuario WHERE lower(email::text) = lower($1) AND id <> $2`,
      [email, id],
    );
    if (repetido) return { estado: "correo_repetido" };
  }

  // Sincronizar Auth antes para no dejar el login con un correo distinto al del perfil.
  if (actual.auth_user_id && (email !== actual.email.toLowerCase() || nombre !== actual.nombre)) {
    const sync = await actualizarIdentidad(actual.auth_user_id, {
      email: email !== actual.email.toLowerCase() ? email : undefined,
      nombre: nombre !== actual.nombre ? nombre : undefined,
    });
    if (!sync.ok) {
      return { estado: sync.motivo === "existe" ? "correo_repetido" : "error" };
    }
  }

  try {
    await consultarUna(
      `UPDATE usuario
          SET nombre = $2,
              email = $3,
              idioma = $4,
              descripcion = $5,
              rol_id = (SELECT id FROM rol WHERE nombre = $6),
              activo = $7,
              -- Reactivar vacía la suspensión; suspender desde aquí deja constancia de quién y cuándo.
              suspendido_motivo = CASE WHEN $7 THEN NULL WHEN activo THEN $8 ELSE suspendido_motivo END,
              suspendido_por    = CASE WHEN $7 THEN NULL WHEN activo THEN $9::uuid ELSE suspendido_por END,
              suspendido_en     = CASE WHEN $7 THEN NULL WHEN activo THEN now() ELSE suspendido_en END
        WHERE id = $1
      RETURNING id`,
      [id, nombre, email, idioma, descripcion, nuevoRol, nuevoActivo, motivoSuspension, admin.realId],
    );

    // La ficha de un externo es solo su nombre y correo: se mantiene igual que la cuenta. La de un becado
    // es el expediente y la edita administración allí.
    await consultarUna(
      `UPDATE estudiante SET nombre = $2, email = $3
        WHERE usuario_id = $1 AND tipo::text = 'externo'
      RETURNING id`,
      [id, nombre, email],
    );

    await registrar({
      usuarioId: admin.id,
      accion: "cuenta.actualizada",
      entidad: "usuario",
      entidadId: id,
      datos: {
        antes: {
          nombre: actual.nombre,
          email: actual.email,
          rol: actual.rol,
          idioma: actual.idioma,
          activo: actual.activo,
        },
        despues: {
          nombre,
          email,
          rol: nuevoRol,
          idioma,
          activo: nuevoActivo,
        },
      },
    });
  } catch (error) {
    if (esUltimoOwner(error)) return { estado: "ultimo_owner" };
    if (error instanceof Error && error.message.includes("usuario_email_key")) {
      return { estado: "correo_repetido" };
    }
    console.error("[personal] no se pudo editar la cuenta", error);
    return { estado: "error" };
  }

  refrescar(id);
  return { estado: "ok" };
}

/**
 * Elimina una cuenta del equipo cuando todavía no tiene historial operativo enlazado.
 * Si Postgres bloquea el borrado por llave foránea (`23503`), responde `tiene_historial`
 * para sugerir desactivarla sin perder trazabilidad.
 */
export async function eliminarCuenta(
  _previo: EstadoCuenta,
  datos: FormData,
): Promise<EstadoCuenta> {
  const admin = await requerirPermiso("usuarios.administrar");
  const id = String(datos.get("id") ?? "").trim();

  if (!esUuid(id)) return { estado: "no_encontrada" };
  if (id === admin.id) return { estado: "no_permitido" };

  const regla = await reglaDeAsignacion(admin.rolReal, id, { tipo: "borrar" });
  if (regla.error) return { estado: regla.error };

  // Evitar borrado silencioso si el usuario tiene vínculos activos o trazabilidad (`SET NULL` / `CASCADE`).
  const vinculos = await consultarUna<{ total: number }>(
    `SELECT (
       (SELECT count(*)::int FROM estudiante WHERE usuario_id = $1)
       + (SELECT count(*)::int FROM materia_360 WHERE docente_id = $1)
       + (SELECT count(*)::int FROM materia WHERE profesor_usuario_id = $1)
       + (SELECT count(*)::int FROM curso WHERE docente_usuario_id = $1)
       + (SELECT count(*)::int FROM habitudes_visita_evidencia WHERE facilitador_id = $1)
       + (SELECT count(*)::int FROM habitudes_liceo_profesor WHERE profesor_id = $1)
       + (SELECT count(*)::int FROM habitudes_recurso WHERE subido_por_id = $1)
       + (SELECT count(*)::int FROM tarea_asignado WHERE usuario_id = $1)
       + (SELECT count(*)::int FROM reunion_participante WHERE usuario_id = $1)
       + (SELECT count(*)::int FROM audit_log WHERE usuario_id = $1)
     ) AS total`,
    [id],
  );
  if ((vinculos?.total ?? 0) > 0) return { estado: "tiene_historial" };

  try {
    const eliminada = await enTransaccion(async (cliente) => {
      const res = await cliente.query<{
        id: string;
        auth_user_id: string | null;
        email: string;
        nombre: string;
        foto_url: string | null;
      }>(
        `DELETE FROM usuario
          WHERE id = $1
      RETURNING id, auth_user_id, email::text AS email, nombre, foto_url`,
        [id],
      );

      const fila = res.rows[0];
      if (!fila) return null;

      if (fila.auth_user_id) {
        const authOk = await eliminarIdentidad(fila.auth_user_id);
        if (!authOk) {
          throw new Error("auth_delete_failed");
        }
      }

      return fila;
    });

    if (!eliminada) return { estado: "no_encontrada" };

    await borrarAvatar(eliminada.foto_url);

    await registrar({
      usuarioId: admin.id,
      accion: "cuenta.eliminada",
      entidad: "usuario",
      entidadId: eliminada.id,
      datos: { email: eliminada.email, nombre: eliminada.nombre },
    });
  } catch (error) {
    const pgCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (pgCode === "23503") return { estado: "tiene_historial" };
    if (esUltimoOwner(error)) return { estado: "ultimo_owner" };
    console.error("[personal] no se pudo eliminar la cuenta", error);
    return { estado: "error" };
  }

  refrescar(id);
  return { estado: "ok" };
}

function refrescar(personaId?: string) {
  revalidatePath("/[locale]/configuracion/usuarios", "page");
  revalidatePath("/[locale]/administrativo/personal", "page");
  revalidatePath("/[locale]/configuracion", "page");
  if (personaId) {
    revalidatePath(`/[locale]/configuracion/usuarios/${personaId}`, "page");
    revalidatePath(`/[locale]/administrativo/personal/${personaId}`, "page");
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esUuid(valor: string): boolean {
  return UUID.test(valor);
}

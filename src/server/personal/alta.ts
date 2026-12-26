import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import type { PoolClient } from "pg";

import { registrar } from "@/lib/auditoria";
import { armarCorreoBienvenida, origenDelSitio, urlConIdioma, urlLogoCorreo } from "@/lib/correos-plantillas";
import { consultarUna, enTransaccion } from "@/lib/db";
import type { Rol } from "@/lib/rbac";
import { crearIdentidad, enlaceYCodigoParaEstablecerClave } from "@/lib/supabase/admin";
import { encolarCorreo } from "@/server/compartidos/notificaciones";

/**
 * Crear una cuenta, sin comprobar permisos: eso lo hace quien llama (`crearCuenta` de Usuarios y el equipo contable).
 */

export const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Contraseña temporal legible: cuatro grupos de cuatro caracteres.
 *
 * Legible porque hay que dictarla o pegarla en un mensaje, y `randomBytes` para
 * que no sea adivinable: `Math.random()` no sirve para una credencial. Sin
 * caracteres que se confundan al leerlos en voz alta (l/1, O/0).
 */
export function contrasenaTemporal(): string {
  const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(16);
  const cuerpo = [...bytes].map((b) => alfabeto[b % alfabeto.length]).join("");

  return cuerpo.match(/.{1,4}/g)!.join("-");
}

export type DatosAlta = {
  email: string;
  nombre: string;
  idioma: "es" | "en";
  descripcion: string | null;
  rol: Rol;
  externo?: boolean;
  autorId: string;
  /** Lo que tiene que nacer con la cuenta (p. ej. sus límites), en la misma transacción. */
  alCrear?: (cliente: PoolClient, usuarioId: string) => Promise<void>;
};

export async function darDeAlta({ email, nombre, idioma, descripcion, rol, externo = false, autorId, alCrear }: DatosAlta): Promise<
  { estado: "ok"; id: string; contrasena: string } | { estado: "correo_repetido" | "error" }
> {
  const contrasena = contrasenaTemporal();
  let creadoId = "";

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

      await alCrear?.(cliente, rows[0].id);

      return rows[0];
    });

    if (!creado) return { estado: "correo_repetido" };
    creadoId = creado.id;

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
      usuarioId: autorId,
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

  return { estado: "ok", contrasena, id: creadoId };
}

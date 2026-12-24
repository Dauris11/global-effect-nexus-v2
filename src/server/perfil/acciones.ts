"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario, usuarioVerificado } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { subirAvatar } from "@/lib/supabase/almacen";
import { leerArchivo } from "@/server/subidas/leer";

/**
 * El perfil propio. Cualquier rol, y solo el suyo.
 *
 * No hay parámetro de "de quién": el id sale de la sesión con
 * `requerirUsuario()`. Aceptarlo del formulario permitiría editar el perfil de
 * otra persona cambiando un campo oculto, y con él su foto y su presentación.
 *
 * Tampoco se toca el rol ni el correo. El rol lo asigna el super admin en
 * `/administrativo/personal`; poder cambiárselo uno mismo desde su propio perfil
 * sería una escalada de privilegios en un formulario. El correo es la identidad
 * con la que se entra, y cambiarlo aquí dejaría la fila y Supabase Auth
 * apuntando a sitios distintos.
 */

export type EstadoPerfil = {
  estado:
    | "inicial"
    | "ok"
    | "nombre_vacio"
    | "descripcion_larga"
    | "foto_invalida"
    | "foto_grande"
    | "error";
};

/** Lo mismo que impone el bucket: solo imágenes y 2 MB. */
const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"];
const MAXIMO_FOTO = 2 * 1024 * 1024;
/**
 * Lado del avatar guardado. La foto sale en la barra lateral y en cada lista de TODAS las pantallas: a 360 px
 * pesa 30–50 KB, mientras que la que llega del navegador (reducida a 1600 px para subirla) ronda los 300 KB.
 */
const LADO_AVATAR = 360;
const MAXIMO_DESCRIPCION = 280;

/**
 * El idioma elegido en el menú de la cuenta, para que correos y avisos salgan en el mismo. Con «Ver como usuario» no se
 * guarda: cambiaría el de la persona que se está mirando. No redirige: la pantalla cambia igual si esto falla.
 */
export async function guardarIdioma(idioma: string): Promise<void> {
  const usuario = await usuarioVerificado();

  if (!usuario || usuario.suplantando || (idioma !== "es" && idioma !== "en")) return;
  await consultarUna("UPDATE usuario SET idioma = $2 WHERE id = $1 RETURNING id", [usuario.realId, idioma]);
}

export async function guardarPerfil(
  _previo: EstadoPerfil,
  datos: FormData,
): Promise<EstadoPerfil> {
  const usuario = await requerirUsuario();

  const nombre = String(datos.get("nombre") ?? "").trim().slice(0, 120);
  const descripcion = String(datos.get("descripcion") ?? "").trim();
  const idioma = String(datos.get("idioma") ?? "");

  if (!nombre) return { estado: "nombre_vacio" };
  if (descripcion.length > MAXIMO_DESCRIPCION) {
    return { estado: "descripcion_larga" };
  }

  let rutaFoto: string | null = null;

  // Subida directa (`CampoArchivo`) o `File` de los de antes: `leerArchivo` acepta los dos.
  const leida = await leerArchivo(datos, "foto", usuario.id);

  if (leida.invalido && !leida.archivo) return { estado: "error" };

  const foto = leida.archivo;

  if (foto) {
    if (!TIPOS_FOTO.includes(foto.type)) return { estado: "foto_invalida" };
    if (foto.size > MAXIMO_FOTO) return { estado: "foto_grande" };

    // El recorte a 360 px se hace aquí y no en el navegador: el campo de subida directa manda la foto tal
    // cual la eligió (reducida a 1600 px). `rotate()` aplica la orientación EXIF, que el JPEG nuevo ya no lleva.
    let normalizada: Buffer;

    try {
      normalizada = await sharp(Buffer.from(await foto.arrayBuffer()))
        .rotate()
        .resize(LADO_AVATAR, LADO_AVATAR, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 86 })
        .toBuffer();
    } catch {
      return { estado: "foto_invalida" };
    }

    const subida = await subirAvatar(
      `${usuario.id}.jpg`,
      new File([new Uint8Array(normalizada)], `${usuario.id}.jpg`, { type: "image/jpeg" }),
    );

    // Si el bucket falla, la foto pequeña queda como respaldo en la base (data URL de unos 50 KB): mejor eso
    // que perder la foto que la persona acaba de elegir.
    rutaFoto = subida.ok
      ? `${subida.ruta}?v=${Date.now()}`
      : `data:image/jpeg;base64,${normalizada.toString("base64")}`;
  }

  try {
    await consultarUna(
      `UPDATE usuario
          SET nombre = $2,
              descripcion = NULLIF($3, ''),
              idioma = CASE WHEN $4 IN ('es', 'en') THEN $4 ELSE idioma END,
              foto_url = coalesce($5, foto_url)
        WHERE id = $1
      RETURNING id`,
      [usuario.id, nombre, descripcion, idioma, rutaFoto],
    );

    if (rutaFoto) {
      await consultarUna(
        `UPDATE estudiante
            SET foto_url = $2
          WHERE usuario_id = $1
        RETURNING id`,
        [usuario.id, rutaFoto],
      );
    }
  } catch (error) {
    console.error("[perfil] no se pudo guardar", error);
    return { estado: "error" };
  }

  await leida.soltar();
  await registrar({
    usuarioId: usuario.id,
    accion: "perfil.editado",
    entidad: "usuario",
    entidadId: usuario.id,
    datos: { foto: rutaFoto !== null },
  });

  // El nombre y la foto salen en la barra lateral de todas las pantallas, así
  // que se refresca el armazón entero y no solo esta ruta.
  revalidatePath("/[locale]", "layout");

  return { estado: "ok" };
}

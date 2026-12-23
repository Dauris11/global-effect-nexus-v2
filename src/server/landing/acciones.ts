"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { enlaceValido, medioPorBytes, type TipoMedio } from "@/lib/landing";
import { usuarioTienePermiso } from "@/lib/rbac";
import { TIPOS_SUBIDA } from "@/lib/subidas";
import { borrarPortada, subirPortada } from "@/lib/supabase/almacen";
import { TAG_LANDING } from "@/server/landing/consultas";
import { leerArchivo } from "@/server/subidas/leer";

/**
 * Anuncios del hero de la portada, desde administración.
 *
 * Todas comparten la misma puerta: el permiso `landing.administrar`. Hasta la 0222 pedían además el rol admin u
 * owner, así que concederlo a otro rol en Permisos abría la pantalla pero nada se guardaba.
 *
 * Todas devuelven estado en vez de lanzar: "ese anuncio ya no existe" es una
 * respuesta normal cuando dos personas editan la portada a la vez, no un fallo.
 *
 * Y todas tiran la caché pública con `updateTag`. Sin eso, publicar un anuncio
 * no se vería en la portada hasta cinco minutos después, que es lo que dura la
 * caché, y quien acaba de pulsar "Publicar" pensaría que no funcionó.
 *
 * Queda rastro en `audit_log`: la portada es lo único que ve cualquiera sin
 * cuenta, así que quién publicó qué y cuándo importa.
 */

export type EstadoAnuncio = {
  estado:
    | "inicial"
    | "ok"
    | "eliminado"
    | "no_permitido"
    | "no_encontrado"
    | "invalido"
    | "error";
  /** Qué campo hay que marcar en rojo cuando el estado es `invalido`. */
  campo?: "titulo" | "medio" | "enlace" | "video" | "foto";
};

/** Topes de longitud, para que un pegado accidental no rompa el hero. */
const LARGO = { titulo: 160, texto: 400, cta: 40, url: 500 };

/** `soltar` borra la copia temporal: solo después de guardar, o un segundo intento ya no encontraría el archivo. */
type MedioNuevo = { ruta: string; tipo: TipoMedio; soltar: () => Promise<void> };

/**
 * Sube al bucket de la portada lo que venga en `campo`. `null`: no venía nada. Se mira por sus bytes: el nombre y el
 * tipo los escribe el navegador.
 */
async function subirMedio(datos: FormData, campo: string, usuarioId: string, admite: readonly TipoMedio[]): Promise<MedioNuevo | "invalido" | null> {
  const { archivo, invalido, soltar } = await leerArchivo(datos, campo, usuarioId);

  if (invalido) return "invalido";
  if (!archivo) return null;
  const medio = medioPorBytes(new Uint8Array(await archivo.slice(0, 16).arrayBuffer()));

  if (!medio || !admite.includes(medio.tipo) || archivo.size > TIPOS_SUBIDA.portada.maxMb * 1024 * 1024) return "invalido";
  const ruta = `${randomUUID()}.${medio.extension}`;

  if (!(await subirPortada(ruta, archivo, medio.mime))) return "invalido";

  return { ruta, tipo: medio.tipo, soltar };
}

/** Un mismo formulario crea y edita: con `id` vacío, es un alta. */
export async function guardarAnuncio(
  _previo: EstadoAnuncio,
  datos: FormData,
): Promise<EstadoAnuncio> {
  const permiso = await comprobarPermiso();
  if (permiso) return permiso;

  const usuario = await requerirUsuario();

  const id = String(datos.get("id") ?? "").trim();
  const titulo = recortar(datos.get("titulo"), LARGO.titulo);
  const texto = recortar(datos.get("texto"), LARGO.texto);
  const ctaTexto = recortar(datos.get("cta_texto"), LARGO.cta);
  const ctaEnlace = recortar(datos.get("cta_enlace"), LARGO.url);
  const mostrarTexto = datos.get("mostrar_texto") !== "0";
  const quitar = datos.get("quitar_medio") === "1";

  if (!titulo) return { estado: "invalido", campo: "titulo" };
  if (ctaEnlace && !enlaceValido(ctaEnlace)) return { estado: "invalido", campo: "enlace" };
  // Un botón sin destino, o un destino sin nada que tocar, no hace nada en la portada.
  if (mostrarTexto ? Boolean(ctaTexto) !== Boolean(ctaEnlace) : Boolean(ctaTexto) && !ctaEnlace) return { estado: "invalido", campo: "enlace" };
  if (id && !esUuid(id)) return { estado: "invalido" };

  let nuevo: MedioNuevo | null = null;

  try {
    const antes = id
      ? await consultarUna<{ medio_ruta: string | null; medio_tipo: TipoMedio | null }>("SELECT medio_ruta, medio_tipo FROM landing_slide WHERE id = $1", [id])
      : null;

    if (id && !antes) return { estado: "no_encontrado" };

    const subido = await subirMedio(datos, "medio", usuario.id, ["imagen", "video"]);
    if (subido === "invalido") return { estado: "invalido", campo: "medio" };
    nuevo = subido;

    const ruta = nuevo?.ruta ?? (quitar ? null : (antes?.medio_ruta ?? null));
    const tipo = nuevo?.tipo ?? (quitar ? null : (antes?.medio_tipo ?? null));

    // No puede traer archivo nuevo: con uno, `ruta` existe.
    if (!mostrarTexto && !ruta) return { estado: "invalido", campo: "medio" };

    // Un alta entra al final. `orden` sale del máximo que haya, no del DEFAULT 0: se colaría delante de los demás.
    const guardado = id
      ? await consultarUna<{ id: string }>(
          `UPDATE landing_slide
              SET titulo = $2, texto = $3, cta_texto = $4, cta_enlace = $5, medio_ruta = $6, medio_tipo = $7, mostrar_texto = $8
            WHERE id = $1
            RETURNING id`,
          [id, titulo, texto, ctaTexto, ctaEnlace, ruta, tipo, mostrarTexto],
        )
      : await consultarUna<{ id: string }>(
          `INSERT INTO landing_slide (titulo, texto, cta_texto, cta_enlace, medio_ruta, medio_tipo, mostrar_texto, activo, orden)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, coalesce((SELECT max(orden) + 1 FROM landing_slide), 0))
           RETURNING id`,
          [titulo, texto, ctaTexto, ctaEnlace, ruta, tipo, mostrarTexto, datos.get("activo") === "1"],
        );

    if (!guardado) {
      await borrarPortada(nuevo?.ruta ?? null);
      return { estado: id ? "no_encontrado" : "error" };
    }

    await nuevo?.soltar();
    if (antes && antes.medio_ruta !== ruta) await borrarPortada(antes.medio_ruta);
    await anotar(usuario.id, id ? "anuncio.editado" : "anuncio.creado", guardado.id, { titulo });
  } catch (error) {
    console.error("[landing] no se pudo guardar el anuncio", error);
    await borrarPortada(nuevo?.ruta ?? null);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

/** El fondo que se ve debajo de los anuncios: video o foto, propios o los originales del portal. */
export async function guardarFondo(_previo: EstadoAnuncio, datos: FormData): Promise<EstadoAnuncio> {
  const permiso = await comprobarPermiso();
  if (permiso) return permiso;

  const usuario = await requerirUsuario();
  const original = datos.get("original") === "1";
  const tipo = original || datos.get("tipo") !== "foto" ? "video" : "foto";
  const subidos: string[] = [];
  const temporales: (() => Promise<void>)[] = [];

  try {
    const antes = await consultarUna<{ video_ruta: string | null; foto_ruta: string | null }>("SELECT video_ruta, foto_ruta FROM landing_fondo");
    let video = original ? null : (antes?.video_ruta ?? null);
    let foto = original ? null : (antes?.foto_ruta ?? null);

    if (!original) {
      const nuevoVideo = await subirMedio(datos, "video", usuario.id, ["video"]);
      if (nuevoVideo === "invalido") return { estado: "invalido", campo: "video" };
      if (nuevoVideo) {
        subidos.push((video = nuevoVideo.ruta));
        temporales.push(nuevoVideo.soltar);
      }

      const nuevaFoto = await subirMedio(datos, "foto", usuario.id, ["imagen"]);
      if (nuevaFoto && nuevaFoto !== "invalido") {
        subidos.push((foto = nuevaFoto.ruta));
        temporales.push(nuevaFoto.soltar);
      }

      // La foto se ve mientras carga el video y donde el video no se reproduce: un video propio exige la suya.
      if (nuevaFoto === "invalido" || (video && !foto)) {
        await Promise.all(subidos.map(borrarPortada));
        return { estado: "invalido", campo: "foto" };
      }
    }

    await consultarUna(
      `INSERT INTO landing_fondo (id, tipo, video_ruta, foto_ruta, actualizado_por) VALUES (true, $1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE
         SET tipo = EXCLUDED.tipo, video_ruta = EXCLUDED.video_ruta, foto_ruta = EXCLUDED.foto_ruta,
             actualizado_por = EXCLUDED.actualizado_por, actualizado_en = now()
       RETURNING id`,
      [tipo, video, foto, usuario.id],
    );

    await Promise.all(temporales.map((soltar) => soltar()));
    if (antes?.video_ruta !== video) await borrarPortada(antes?.video_ruta ?? null);
    if (antes?.foto_ruta !== foto) await borrarPortada(antes?.foto_ruta ?? null);
    await registrar({ usuarioId: usuario.id, accion: original ? "portada.fondo_original" : "portada.fondo", entidad: "landing_fondo", datos: { tipo } });
  } catch (error) {
    console.error("[landing] no se pudo guardar el fondo", error);
    await Promise.all(subidos.map(borrarPortada));
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

/** Activa u oculta. El destino viaja en el formulario, no se deduce. */
export async function alternarAnuncio(
  _previo: EstadoAnuncio,
  datos: FormData,
): Promise<EstadoAnuncio> {
  const permiso = await comprobarPermiso();
  if (permiso) return permiso;

  const usuario = await requerirUsuario();

  const id = String(datos.get("id") ?? "");
  const activar = String(datos.get("activar") ?? "") === "1";

  if (!esUuid(id)) return { estado: "invalido" };

  try {
    /*
     * `activo <> $2` en el WHERE: si otra persona ya lo dejó en ese estado entre
     * que se pintó la pantalla y se pulsó el botón, esta escritura no encuentra
     * fila y se dice; no se sobreescribe su decisión en silencio.
     */
    const cambiado = await consultarUna<{ id: string }>(
      `UPDATE landing_slide
          SET activo = $2
        WHERE id = $1
          AND activo <> $2
        RETURNING id`,
      [id, activar],
    );

    if (!cambiado) return { estado: "no_encontrado" };

    await anotar(
      usuario.id,
      activar ? "anuncio.activado" : "anuncio.oculto",
      cambiado.id,
    );
  } catch (error) {
    console.error("[landing] no se pudo alternar el anuncio", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

/**
 * Sube o baja un anuncio dentro de su grupo.
 *
 * Renumera antes de intercambiar, en la misma transacción. Hace falta porque
 * `orden` tiene DEFAULT 0 y cualquier fila creada por fuera del panel —el seed
 * de la 0015, una inserción a mano— puede compartir número con otra: sobre dos
 * ceros, un intercambio no cambia nada y el botón parecería roto.
 *
 * El grupo es el estado `activo`, que es como se ve la lista: mover un anuncio
 * oculto entre los visibles no significaría nada en la portada.
 */
export async function moverAnuncio(
  _previo: EstadoAnuncio,
  datos: FormData,
): Promise<EstadoAnuncio> {
  const permiso = await comprobarPermiso();
  if (permiso) return permiso;

  const usuario = await requerirUsuario();

  const id = String(datos.get("id") ?? "");
  const direccion = String(datos.get("direccion") ?? "");

  if (!esUuid(id) || (direccion !== "arriba" && direccion !== "abajo")) {
    return { estado: "invalido" };
  }

  try {
    const movido = await enTransaccion(async (cliente) => {
      const fila = await cliente.query<{ activo: boolean }>(
        "SELECT activo FROM landing_slide WHERE id = $1 FOR UPDATE",
        [id],
      );

      if (fila.rowCount === 0) return null;

      const hermanas = await cliente.query<{ id: string }>(
        `SELECT id FROM landing_slide
          WHERE activo = $1
          ORDER BY orden, created_at`,
        [fila.rows[0].activo],
      );

      const ids = hermanas.rows.map((h) => h.id);
      const desde = ids.indexOf(id);
      const hasta = direccion === "arriba" ? desde - 1 : desde + 1;

      // Ya está en el extremo: no es un error, simplemente no hay nada que hacer.
      if (hasta < 0 || hasta >= ids.length) return "sin_cambio";

      [ids[desde], ids[hasta]] = [ids[hasta], ids[desde]];

      // Un UPDATE con la posición nueva de cada id, en un solo viaje.
      await cliente.query(
        `UPDATE landing_slide AS s
            SET orden = nuevo.orden
           FROM (SELECT * FROM unnest($1::uuid[], $2::int[]) AS t(id, orden)) AS nuevo
          WHERE s.id = nuevo.id`,
        [ids, ids.map((_, indice) => indice)],
      );

      return "movido";
    });

    if (movido === null) return { estado: "no_encontrado" };

    if (movido === "movido") {
      await anotar(usuario.id, "anuncio.movido", id, { direccion });
      refrescar();
    }
  } catch (error) {
    console.error("[landing] no se pudo mover el anuncio", error);
    return { estado: "error" };
  }

  return { estado: "ok" };
}

/** Borra de verdad: para quitarlo de la portada sin perderlo está "Ocultar". */
export async function eliminarAnuncio(
  _previo: EstadoAnuncio,
  datos: FormData,
): Promise<EstadoAnuncio> {
  const permiso = await comprobarPermiso();
  if (permiso) return permiso;

  const usuario = await requerirUsuario();

  const id = String(datos.get("id") ?? "");

  if (!esUuid(id)) return { estado: "invalido" };

  try {
    const borrado = await consultarUna<{ id: string; titulo: string; medio_ruta: string | null }>(
      "DELETE FROM landing_slide WHERE id = $1 RETURNING id, titulo, medio_ruta",
      [id],
    );

    if (!borrado) return { estado: "no_encontrado" };

    await borrarPortada(borrado.medio_ruta);
    // El título va al registro porque la fila ya no existe para consultarlo.
    await anotar(usuario.id, "anuncio.eliminado", borrado.id, {
      titulo: borrado.titulo,
    });
  } catch (error) {
    console.error("[landing] no se pudo eliminar el anuncio", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "eliminado" };
}

/**
 * La puerta común de todas las acciones.
 *
 * Devuelve `null` cuando se puede pasar, para que quien llama haga
 * `if (permiso) return permiso;` y no se olvide de comprobarlo.
 */
async function comprobarPermiso(): Promise<EstadoAnuncio | null> {
  const usuario = await requerirUsuario();

  return usuarioTienePermiso(usuario, "landing.administrar")
    ? null
    : { estado: "no_permitido" };
}

/** Texto de un campo del formulario: recortado, y `null` si queda vacío. */
function recortar(valor: FormDataEntryValue | null, tope: number): string | null {
  const texto = String(valor ?? "").trim().slice(0, tope);

  return texto === "" ? null : texto;
}

function anotar(
  usuarioId: string,
  accion: string,
  entidadId: string,
  extra?: Record<string, unknown>,
) {
  return registrar({
    usuarioId,
    accion,
    entidad: "landing_slide",
    entidadId,
    datos: extra,
  });
}

/**
 * Tira la caché pública y la pantalla del panel.
 *
 * La etiqueta es lo que de verdad importa: las consultas de la portada están
 * envueltas en `unstable_cache` con `TAG_LANDING`, y sin este aviso el cambio
 * tardaría en verse lo que dure su `revalidate`.
 *
 * `updateTag` y no `revalidateTag`: el primero es el que Next 16 reserva para
 * las acciones, y vacía la entrada al momento en lugar de marcarla como vieja
 * para la siguiente petición. Es la diferencia entre pulsar "Publicar" y verlo,
 * o pulsar y tener que recargar.
 */
function refrescar() {
  updateTag(TAG_LANDING);
  revalidatePath("/[locale]/configuracion/anuncios", "page");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esUuid(valor: string): boolean {
  return UUID.test(valor);
}

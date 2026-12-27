/**
 * Subidas a Supabase Storage, desde el servidor.
 *
 * Por REST y con la clave de servicio, igual que la API de cuentas: así la
 * subida no depende de que el navegador tenga una sesión válida en Storage, y
 * las reglas de qué se admite se comprueban en el servidor y no en el cliente,
 * donde se pueden saltar.
 *
 * NUNCA importar desde un componente cliente: usa `SUPABASE_SECRET_KEY`.
 */

/** Fotos de perfil. Público: un estudiante ve la foto de quien lleva su trámite. */
const AVATARES = "avatares";

/**
 * Documentos: entregas de tareas y fichas escaneadas del expediente.
 *
 * PRIVADO, y no es un detalle. Aquí acaba el trabajo de menores de edad y las
 * fichas de sus expedientes: un bucket público significaría que cualquiera con
 * la URL —o que la adivine— lo descarga sin sesión. Se sirve con enlaces
 * firmados y de vida corta.
 */
const DOCUMENTOS = "documentos";

function credenciales() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secreto = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secreto) {
    throw new Error("Faltan SUPABASE_URL o SUPABASE_SECRET_KEY para subir archivos.");
  }

  return { url, secreto };
}

/**
 * La dirección de un objeto. Toda subida, firma, lectura y borrado pasa por aquí: `fetch` resuelve los `../` y corta en
 * `?` o `#`, así que una ruta con esos trozos llegaría con la clave de servicio a OTRO sitio de Supabase. Se rechaza en
 * vez de limpiarse: una ruta así nunca la compone el servidor.
 */
export function rutaSegura(ruta: string): string {
  const tramos = ruta.split("/");

  if (/[\\?#%\u0000-\u001f]/.test(ruta) || tramos.some((t) => t.trim() === "" || t === "." || t === "..")) {
    throw new Error("ruta_no_valida");
  }

  return tramos.map(encodeURIComponent).join("/");
}

/**
 * El POST a Storage, uno para las tres subidas de arriba.
 *
 * Estaba escrito tres veces con la misma cabecera y el mismo manejo de error, y
 * repetido es como una de las tres se queda sin el `x-upsert` que necesita o
 * sin el `console.error` que dice por qué falló.
 *
 * `upsert` no es un detalle de rendimiento: con la foto de perfil y con la
 * entrega la ruta la manda el id de la fila, así que subir de nuevo tiene que
 * SUSTITUIR; un material de academia, en cambio, estrena ruta cada vez y no
 * debe poder pisar a otro.
 */
async function subir(
  bucket: string,
  ruta: string,
  archivo: File,
  upsert: boolean,
  contentType?: string,
  /** Segundos en la caché del navegador; solo para lo público que nunca cambia de ruta. */
  cache?: number,
): Promise<{ ok: true; ruta: string } | { ok: false }> {
  const { url, secreto } = credenciales();

  const res = await fetch(`${url}/storage/v1/object/${bucket}/${rutaSegura(ruta)}`, {
    method: "POST",
    headers: {
      apikey: secreto,
      Authorization: `Bearer ${secreto}`,
      "Content-Type": contentType || archivo.type || "application/octet-stream",
      "x-upsert": upsert ? "true" : "false",
      ...(cache ? { "cache-control": `max-age=${cache}` } : {}),
    },
    body: await archivo.arrayBuffer(),
  });

  if (!res.ok) {
    console.error(
      `[almacen] no se pudo subir a ${bucket}:`,
      res.status,
      await res.text(),
    );
    return { ok: false };
  }

  return { ok: true, ruta };
}

/**
 * Sube (o reemplaza) la foto de perfil y devuelve su ruta dentro del bucket.
 *
 * `x-upsert: true` porque el nombre del archivo es el id de la cuenta: subir una
 * foto nueva sustituye la anterior en lugar de dejar basura acumulada. Se guarda
 * la RUTA y no la URL completa: el host cambia si el proyecto se recrea, y una
 * URL guardada quedaría muerta.
 */
export async function subirAvatar(
  ruta: string,
  archivo: File,
): Promise<{ ok: true; ruta: string } | { ok: false }> {
  return subir(AVATARES, ruta, archivo, true);
}

/**
 * URL pública de una foto de perfil.
 *
 * Se construye al mostrar y no se guarda, por lo dicho arriba. Devuelve `null`
 * si la cuenta no tiene foto, para que quien la use dibuje la inicial.
 */
export function urlDeAvatar(ruta: string | null): string | null {
  if (!ruta) return null;

  if (
    ruta.startsWith("data:image/") ||
    ruta.startsWith("http://") ||
    ruta.startsWith("https://")
  ) {
    return ruta;
  }

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  return base ? `${base}/storage/v1/object/public/${AVATARES}/${ruta}` : null;
}

/** Lo que se admite como entrega. Se vuelve a comprobar en el servidor. */
export const TIPOS_ENTREGA = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export const MAXIMO_ENTREGA = 10 * 1024 * 1024;

/**
 * Sube la entrega de un estudiante y devuelve su ruta.
 *
 * La ruta la compone quien llama con ids de la base —nunca con el nombre del
 * archivo que subió—: un nombre de archivo es texto que elige el estudiante y
 * acabaría formando parte de una URL.
 *
 * `x-upsert` va en TRUE: volver a entregar sustituye la entrega anterior en vez
 * de acumular archivos que nadie va a mirar. Lo que sí queda es el rastro de la
 * fecha en `entrega_estudiante.fecha_entrega`.
 */
export async function subirEntrega(
  ruta: string,
  archivo: File,
  contentType?: string,
): Promise<{ ok: true; ruta: string } | { ok: false }> {
  return subir(DOCUMENTOS, ruta, archivo, true, contentType);
}

/**
 * Lo que se admite como material de una academia.
 *
 * Más tipos que una entrega —una academia reparte guías, presentaciones y
 * hojas de trabajo— pero la lista sigue siendo cerrada: un bucket donde se
 * pueda subir cualquier cosa es un bucket donde alguien sube un ejecutable.
 */
export const TIPOS_MATERIAL = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const MAXIMO_MATERIAL = 20 * 1024 * 1024;

/**
 * Sube un material de academia y devuelve su ruta.
 *
 * SIN upsert, al contrario que la foto y la entrega: aquí la ruta la compone
 * quien llama con un id nuevo por archivo, así que un `x-upsert: true` no
 * ahorraría basura —no hay archivo anterior que sustituir— y en cambio dejaría
 * que una ruta repetida por error pisara un material que ya estaba.
 */
export async function subirMaterial(
  ruta: string,
  archivo: File,
  /** El tipo ya revisado; sin él vale el del navegador (que en un ZIP de Windows llega vacío). */
  contentType?: string,
): Promise<{ ok: true; ruta: string } | { ok: false }> {
  return subir(DOCUMENTOS, ruta, archivo, false, contentType);
}

/**
 * Enlace firmado para descargar un objeto del bucket privado.
 *
 * El bucket es privado, así que no hay URL pública que valga: se pide a Supabase
 * un enlace con caducidad. Diez minutos, que es de sobra para abrir un PDF y
 * poco para que el enlace circule por ahí y siga sirviendo.
 *
 * Se llamaba `enlaceDeEntrega` cuando las entregas del aula virtual eran lo
 * único que vivía ahí. Firma cualquier clave de `documentos` —entregas, fichas
 * escaneadas y materiales de academia—, así que el nombre dice ahora lo que
 * hace, no quién fue su primer usuario.
 *
 * Devuelve `null` si algo falla, y quien llama dibuja la fila sin botón de
 * descarga: mejor eso que un enlace roto.
 */
export async function enlaceDeDocumento(
  ruta: string | null,
  segundos = 600,
): Promise<string | null> {
  if (!ruta) return null;

  try {
    const { url, secreto } = credenciales();

    const res = await fetch(
      `${url}/storage/v1/object/sign/${DOCUMENTOS}/${rutaSegura(ruta)}`,
      {
        method: "POST",
        headers: {
          apikey: secreto,
          Authorization: `Bearer ${secreto}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ expiresIn: segundos }),
        cache: "no-store",
      },
    );

    if (!res.ok) {
      // 400/404 suele ser un archivo de semilla o ya borrado del bucket: devolvemos null sin disparar el overlay de error.
      if (res.status >= 500) {
        console.error("[almacen] no se pudo firmar el enlace:", res.status);
      } else {
        console.warn("[almacen] objeto no disponible para firmar:", res.status);
      }
      return null;
    }

    const { signedURL } = (await res.json()) as { signedURL: string };

    return `${url}/storage/v1${signedURL}`;
  } catch (error) {
    console.error("[almacen] error al firmar enlace de documento:", error);
    return null;
  }
}

/**
 * Borra un objeto del bucket privado.
 *
 * Se usa al eliminar un material de academia: la fila de `material` desaparece
 * de la base y el archivo tiene que irse con ella. Sin esto, el bucket acumula
 * archivos que ninguna fila nombra —imposibles de encontrar por la interfaz y
 * imposibles de justificar en un bucket donde hay trabajo de menores—.
 *
 * No lanza. Si el borrado del archivo falla, la fila ya se fue y devolver un
 * error dejaría al usuario creyendo que el material sigue ahí; se anota en el
 * servidor y se sigue.
 */
/** `true` si el objeto ya no está, también cuando no existía: así se puede reintentar un borrado a medias. */
async function borrarObjeto(bucket: string, ruta: string | null): Promise<boolean> {
  if (!ruta) return true;

  try {
    const { url, secreto } = credenciales();

    const res = await fetch(`${url}/storage/v1/object/${bucket}/${rutaSegura(ruta)}`, {
      method: "DELETE",
      headers: { apikey: secreto, Authorization: `Bearer ${secreto}` },
    });

    if (res.ok) return true;
    // Storage contesta 400 con «statusCode: "404"» en el cuerpo cuando el objeto no existe.
    if (res.status === 404 || /"statusCode"\s*:\s*"?404/.test(await res.text())) return true;
    console.error(`[almacen] no se pudo borrar en ${bucket}:`, res.status);
  } catch (error) {
    console.error(`[almacen] no se pudo borrar en ${bucket}`, error);
  }

  return false;
}

/** Devuelve si quedó borrado; quien promete «se borró» tiene que mirarlo. */
export async function borrarDocumento(ruta: string | null): Promise<boolean> {
  return borrarObjeto(DOCUMENTOS, ruta);
}

/** Elimina la foto de perfil del bucket público `avatares` cuando se borra una cuenta sin historial. */
export async function borrarAvatar(ruta: string | null): Promise<void> {
  if (!ruta || ruta.startsWith("http://") || ruta.startsWith("https://") || ruta.startsWith("data:")) {
    return;
  }
  await borrarObjeto(AVATARES, ruta);
}

/**
 * Contabilidad: comprobantes, facturas y estados de cuenta (migración 0036).
 *
 * Bucket propio y privado, aparte de `documentos`: lo que hay aquí lo pide
 * un auditor, y mezclarlo con entregas de estudiantes haría imposible decir
 * quién pudo tocar qué. Sin upsert: un comprobante no se sustituye, se
 * archiva y se sube otro (la fila guarda su sha256 para detectar cambios).
 */
const CONTABILIDAD = "contabilidad";

export async function subirContable(
  ruta: string,
  archivo: File,
): Promise<{ ok: true; ruta: string } | { ok: false }> {
  return subir(CONTABILIDAD, ruta, archivo, false);
}

/**
 * La foto de un registro hecho en la app sin internet (`server/escritorio/adjuntos.ts`). Reemplaza porque la ruta lleva la
 * huella del contenido: si la respuesta se perdió, el segundo intento escribe los mismos bytes en vez de fallar.
 */
export async function subirDesdeApp(bucket: "contabilidad" | "documentos", ruta: string, archivo: File): Promise<{ ok: true; ruta: string } | { ok: false }> {
  return subir(bucket === "contabilidad" ? CONTABILIDAD : DOCUMENTOS, ruta, archivo, true);
}

/** Página de un expediente en papel (0244). Sin upsert: cada una estrena ruta. */
export async function subirOriginal(ruta: string, archivo: File): Promise<{ ok: true; ruta: string } | { ok: false }> {
  return subir(DOCUMENTOS, ruta, archivo, false);
}

/** Un objeto de `documentos` en memoria, para volver a leerlo en el servidor. `null` si ya no está. */
export async function leerDocumentoGuardado(ruta: string): Promise<Blob | null> {
  const { url, secreto } = credenciales();
  const res = await fetch(`${url}/storage/v1/object/${DOCUMENTOS}/${rutaSegura(ruta)}`, {
    headers: { apikey: secreto, Authorization: `Bearer ${secreto}` },
    cache: "no-store",
  });

  return res.ok ? res.blob() : null;
}

/**
 * Enlace firmado de CINCO minutos (§4.11), la mitad que el de `documentos`:
 * el enlace se pide al pulsar "descargar", no al pintar la pantalla, así
 * que no hace falta más.
 */
export async function enlaceContable(ruta: string): Promise<string | null> {
  const { url, secreto } = credenciales();

  const res = await fetch(`${url}/storage/v1/object/sign/${CONTABILIDAD}/${rutaSegura(ruta)}`, {
    method: "POST",
    headers: {
      apikey: secreto,
      Authorization: `Bearer ${secreto}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ expiresIn: 300 }),
    cache: "no-store",
  });

  if (!res.ok) {
    console.error("[almacen] no se pudo firmar el enlace contable:", res.status);
    return null;
  }

  const { signedURL } = (await res.json()) as { signedURL: string };

  return `${url}/storage/v1${signedURL}`;
}

/*
 * Bucket temporal de la subida directa (`src/lib/subidas.ts`, migración 0203). El navegador sube con un token
 * firmado aquí; la acción que consume el archivo lo lee, lo valida y lo guarda en su bucket final.
 */
const SUBIDAS = "subidas";

/** URL firmada de un solo uso (un segundo PUT da 409) y dos horas de vida, para subir a `subidas/<ruta>`. */
export async function firmarSubida(ruta: string): Promise<string | null> {
  const { url, secreto } = credenciales();
  const res = await fetch(`${url}/storage/v1/object/upload/sign/${SUBIDAS}/${rutaSegura(ruta)}`, {
    method: "POST",
    headers: { apikey: secreto, Authorization: `Bearer ${secreto}`, "Content-Type": "application/json" },
    body: "{}",
    cache: "no-store",
  });
  if (!res.ok) {
    console.error("[almacen] no se pudo firmar la subida:", res.status, await res.text());
    return null;
  }
  const { url: relativa } = (await res.json()) as { url: string };
  return `${url}/storage/v1${relativa}`;
}

/** Lo subido, en memoria. `null` si no existe (caducado, borrado o nunca terminó de subir). */
export async function leerSubida(ruta: string): Promise<Blob | null> {
  const { url, secreto } = credenciales();
  const res = await fetch(`${url}/storage/v1/object/${SUBIDAS}/${rutaSegura(ruta)}`, {
    headers: { apikey: secreto, Authorization: `Bearer ${secreto}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  return res.blob();
}

/** Borra objetos del bucket temporal. Nunca falla hacia fuera: lo que quede lo barre el cron. */
export async function borrarSubidas(rutas: readonly string[]): Promise<void> {
  if (rutas.length === 0) return;
  try {
    const { url, secreto } = credenciales();
    const res = await fetch(`${url}/storage/v1/object/${SUBIDAS}`, {
      method: "DELETE",
      headers: { apikey: secreto, Authorization: `Bearer ${secreto}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: rutas }),
    });
    if (!res.ok) console.error("[almacen] no se pudieron borrar subidas:", res.status);
  } catch (error) {
    console.error("[almacen] no se pudieron borrar subidas", error);
  }
}

/** Imágenes y videos de la portada (0229). Público: los ve cualquiera sin cuenta. */
const PORTADA = "portada";

/** Ruta nueva por archivo, nunca se pisa: por eso puede quedarse un año en la caché del visitante. */
export async function subirPortada(ruta: string, archivo: File, mime: string): Promise<boolean> {
  return (await subir(PORTADA, ruta, archivo, false, mime, 31_536_000)).ok;
}

export function urlDePortada(ruta: string | null): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  return ruta && base ? `${base}/storage/v1/object/public/${PORTADA}/${ruta}` : null;
}

export async function borrarPortada(ruta: string | null): Promise<void> {
  await borrarObjeto(PORTADA, ruta);
}

/** Grabaciones de reuniones (0219). PRIVADO: salen voces e imágenes de estudiantes, algunos menores. */
const GRABACIONES = "grabaciones";

export async function subirParteGrabacion(ruta: string, parte: Blob, mime: string): Promise<boolean> {
  return (await subir(GRABACIONES, ruta, new File([parte], "parte", { type: mime }), true, mime)).ok;
}

/** Enlaces firmados de las partes, en el mismo orden. Una hora: lo que tarda en bajar una grabación larga. */
export async function firmarGrabacion(rutas: readonly string[]): Promise<string[] | null> {
  const { url, secreto } = credenciales();
  const res = await fetch(`${url}/storage/v1/object/sign/${GRABACIONES}`, {
    method: "POST",
    headers: { apikey: secreto, Authorization: `Bearer ${secreto}`, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 3600, paths: rutas }),
    cache: "no-store",
  });

  if (!res.ok) {
    console.error("[almacen] no se pudo firmar la grabación:", res.status, await res.text());
    return null;
  }
  const firmadas = (await res.json()) as { signedURL: string | null }[];

  if (firmadas.length !== rutas.length || firmadas.some((f) => !f.signedURL)) return null;

  return firmadas.map((f) => `${url}/storage/v1${f.signedURL}`);
}

export async function borrarGrabacion(rutas: readonly string[]): Promise<boolean> {
  if (rutas.length === 0) return true;
  const { url, secreto } = credenciales();
  const res = await fetch(`${url}/storage/v1/object/${GRABACIONES}`, {
    method: "DELETE",
    headers: { apikey: secreto, Authorization: `Bearer ${secreto}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: rutas }),
  });

  if (!res.ok) console.error("[almacen] no se pudo borrar la grabación:", res.status);

  return res.ok;
}

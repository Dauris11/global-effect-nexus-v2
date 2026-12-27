"use server";

import { revalidatePath, updateTag } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { estaEnLaVega } from "@/lib/la-vega-geografia";
import {
  esRolTotal,
  usuarioTienePermiso,
} from "@/lib/rbac";
import { borrarDocumento, MAXIMO_MATERIAL, subirMaterial } from "@/lib/supabase/almacen";
import { leerArchivo, leerArchivos } from "@/server/subidas/leer";
import { vistaPreviaDeArchivo } from "@/server/habitudes/vista-previa";
import { guardarVisitaPropia, MAXIMO_FOTOS_VISITA, visitaPropiaAbierta, type DatosVisita } from "@/server/habitudes/visita-propia";
import { etiquetaDePrioridades } from "@/server/prioridades/motor";
import { notificarUsuario } from "@/server/compartidos/notificaciones";
import { fechaHoyRD } from "@/lib/transporte";
import { avisar } from "@/server/compartidos/avisar";

export type AccionHabitudesResultado = {
  ok: boolean;
  mensaje?: string;
  id?: string;
};

/**
 * Sube o registra un recurso pedagógico (diapositivas, manual, hoja de trabajo).
 */
export async function subirRecursoHabitudesAction(
  datos: FormData,
): Promise<AccionHabitudesResultado> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "habitudes.recursos.subir")) {
    return { ok: false, mensaje: "No tienes permiso para subir recursos a Habitudes." };
  }

  const titulo = String(datos.get("titulo") ?? "").trim().slice(0, 160);
  const descripcion = String(datos.get("descripcion") ?? "").trim().slice(0, 800);
  const categoria = String(datos.get("categoria") ?? "diapositiva");
  const formato = String(datos.get("formato") ?? "pdf").toLowerCase().trim();
  const archivoNombre = String(datos.get("archivo_nombre") ?? "").trim();
  const tamanoMb = parseFloat(String(datos.get("tamano_mb") ?? "0")) || 1.0;

  if (!titulo) return { ok: false, mensaje: "El título del recurso es obligatorio." };
  // Un título de dos letras («xvc bc») llegó a la galería de los facilitadores: no
  // dice qué es el recurso ni se puede buscar.
  if (titulo.length < 5) {
    return { ok: false, mensaje: "El título debe tener al menos 5 caracteres." };
  }
  if (!archivoNombre) return { ok: false, mensaje: "Debes adjuntar un archivo válido." };
  // La categoría forma parte de la ruta del archivo: se comprueba antes de subir nada.
  if (!(CATEGORIAS_RECURSO as readonly string[]).includes(categoria)) return { ok: false, mensaje: "Categoría no válida." };

  // Subida directa (`CampoArchivo`) o `File` de los de antes: `leerArchivo` acepta los dos.
  const leido = await leerArchivo(datos, "archivo", usuario.id);
  if (leido.invalido) {
    return { ok: false, mensaje: "No se pudo subir el archivo al almacén. Inténtalo de nuevo." };
  }
  const archivo = leido.archivo;
  // La ruta sale solo de la subida: una que llegara del formulario se firmaría y se borraría con la clave de servicio.
  let urlFinal = "";
  let portadaRuta: string | null = null;
  let vistazo: unknown = null;

  if (archivo) {
    if (archivo.size > MAXIMO_MATERIAL) {
      return { ok: false, mensaje: "El archivo supera el tamaño máximo permitido de 20 MB." };
    }
    const extension = archivoNombre.split(".").pop()?.toLowerCase() ?? "";
    const formatosValidos = ["pdf", "png", "jpg", "jpeg", "pptx", "docx", "xlsx", "zip"];
    if (!formatosValidos.includes(extension)) {
      return { ok: false, mensaje: "Formato de archivo no admitido (.pdf, .png, .jpg, .pptx, .docx, .xlsx, .zip)." };
    }
    const nombreLimpio = archivoNombre.replace(/[^a-zA-Z0-9._-]/g, "_");
    const ruta = `habitudes/${categoria}/${Date.now()}_${nombreLimpio}`;
    const subida = await subirMaterial(ruta, archivo);
    // Antes, si el almacén rechazaba el archivo, se guardaba una URL inventada
    // y el recurso aparecía en el Hub con un enlace que no descargaba nada.
    if (!subida.ok) {
      return { ok: false, mensaje: "No se pudo subir el archivo al almacén. Inténtalo de nuevo." };
    }
    urlFinal = subida.ruta;

    // Portada y vistazo del contenido, para reconocer el material sin abrirlo. Si no se
    // pueden generar, el recurso se guarda igual y la tarjeta se dibuja con su título.
    const vista = await vistaPreviaDeArchivo(new Uint8Array(await archivo.arrayBuffer()), extension);

    vistazo = vista.vistazo;

    if (vista.portada) {
      const rutaPortada = `habitudes/portadas/${Date.now()}_${nombreLimpio.replace(/\.[^.]+$/, "")}.webp`;
      const portada = await subirMaterial(rutaPortada, new File([new Uint8Array(vista.portada)], "portada.webp", { type: "image/webp" }));

      if (portada.ok) portadaRuta = portada.ruta;
    }
  }

  if (!urlFinal) return { ok: false, mensaje: "Debes adjuntar un archivo válido." };

  try {
    const res = await consultarUna<{ id: string }>(
      `INSERT INTO public.habitudes_recurso (
         titulo, descripcion, categoria, formato, archivo_url, archivo_nombre, tamano_mb, subido_por_id,
         portada_ruta, vistazo
       ) VALUES ($1, NULLIF($2, ''), $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       RETURNING id`,
      [titulo, descripcion, categoria, formato, urlFinal, archivoNombre, tamanoMb, usuario.id, portadaRuta, vistazo ? JSON.stringify(vistazo) : null],
    );

    if (!res) return { ok: false, mensaje: "No se pudo registrar el recurso." };

    await registrar({
      usuarioId: usuario.id,
      accion: "habitudes.recurso.creado",
      entidad: "habitudes_recurso",
      entidadId: res.id,
      datos: { titulo, categoria, formato },
    });

    revalidatePath("/habitudes");
    await leido.soltar();
    return { ok: true, mensaje: "Recurso compartido exitosamente en el Hub.", id: res.id };
  } catch (err) {
    console.error("[habitudes] Error al registrar recurso:", err);
    return { ok: false, mensaje: "Error de servidor al guardar el recurso." };
  }
}

/**
 * Incrementa el contador de descargas de un recurso didáctico.
 */
export async function incrementarDescargaRecursoAction(
  recursoId: string,
): Promise<{ ok: boolean }> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "habitudes.recursos.leer")) return { ok: false };
  try {
    await consultarUna(
      `UPDATE public.habitudes_recurso
          SET descargas_conteo = descargas_conteo + 1
        WHERE id = $1
       RETURNING id`,
      [recursoId],
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

const UUID_HAB = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORIAS_RECURSO = [
  "diapositiva",
  "guia_facilitador",
  "infografia_didactica",
  "dinamica_taller",
  "evaluacion",
] as const;

async function borrarArchivosDeRecurso(archivoUrl: string | null, portadaRuta: string | null) {
  await Promise.all([
    archivoUrl?.startsWith("habitudes/") ? borrarDocumento(archivoUrl) : Promise.resolve(),
    portadaRuta?.startsWith("habitudes/") ? borrarDocumento(portadaRuta) : Promise.resolve(),
  ]);
}

/**
 * Elimina un recurso puntual del Hub junto con sus archivos en Storage.
 * Lo puede hacer quien lo subió (si conserva `habitudes.recursos.subir`) o
 * supervisión/dirección (`habitudes.supervisar` / `esRolTotal`).
 */
export async function eliminarRecursoHabitudesAction(
  recursoId: string,
): Promise<AccionHabitudesResultado> {
  const usuario = await requerirUsuario();
  if (!UUID_HAB.test(recursoId)) {
    return { ok: false, mensaje: "Identificador de recurso inválido." };
  }

  try {
    const fila = await consultarUna<{
      id: string;
      titulo: string;
      categoria: string;
      subido_por_id: string | null;
      archivo_url: string | null;
      portada_ruta: string | null;
    }>(
      `SELECT id, titulo, categoria, subido_por_id, archivo_url, portada_ruta
         FROM public.habitudes_recurso
        WHERE id = $1`,
      [recursoId],
    );

    if (!fila) return { ok: false, mensaje: "El recurso ya no existe." };

    const esAutor =
      fila.subido_por_id === usuario.id &&
      usuarioTienePermiso(usuario, "habitudes.recursos.subir");
    const esSupervisor =
      esRolTotal(usuario.rol) || usuarioTienePermiso(usuario, "habitudes.supervisar");

    if (!esAutor && !esSupervisor) {
      return { ok: false, mensaje: "No tienes permiso para eliminar este recurso." };
    }

    await consultarUna(
      `DELETE FROM public.habitudes_recurso WHERE id = $1 RETURNING id`,
      [recursoId],
    );

    await borrarArchivosDeRecurso(fila.archivo_url, fila.portada_ruta);

    await registrar({
      usuarioId: usuario.realId,
      accion: "habitudes.recurso.eliminado",
      entidad: "habitudes_recurso",
      entidadId: fila.id,
      datos: { titulo: fila.titulo, categoria: fila.categoria },
    });

    revalidatePath("/habitudes");
    revalidatePath("/habitudes/materiales");
    return { ok: true, id: fila.id };
  } catch (err) {
    console.error("[habitudes] Error al eliminar recurso:", err);
    return { ok: false, mensaje: "No se pudo eliminar el recurso." };
  }
}

/**
 * Limpia en lote los materiales del Hub (todos o de una categoría concreta) y
 * borra sus archivos del bucket privado. Exclusivo de supervisión/dirección.
 */
export async function limpiarRecursosHabitudesAction(
  categoria?: string,
): Promise<AccionHabitudesResultado & { eliminados?: number }> {
  const usuario = await requerirUsuario();
  const puede =
    esRolTotal(usuario.rol) || usuarioTienePermiso(usuario, "habitudes.supervisar");

  if (!puede) {
    return { ok: false, mensaje: "No tienes permiso para limpiar los recursos del Hub." };
  }

  const cat =
    categoria && (CATEGORIAS_RECURSO as readonly string[]).includes(categoria)
      ? categoria
      : null;

  try {
    const eliminadas = await consultar<{
      id: string;
      archivo_url: string | null;
      portada_ruta: string | null;
    }>(
      `DELETE FROM public.habitudes_recurso
        WHERE ($1::text IS NULL OR categoria = $1)
       RETURNING id, archivo_url, portada_ruta`,
      [cat],
    );

    await Promise.all(
      eliminadas.map((f) => borrarArchivosDeRecurso(f.archivo_url, f.portada_ruta)),
    );

    await registrar({
      usuarioId: usuario.realId,
      accion: "habitudes.recurso.limpieza",
      entidad: "habitudes_recurso",
      datos: { categoria: cat ?? "todas", eliminados: eliminadas.length },
    });

    revalidatePath("/habitudes");
    revalidatePath("/habitudes/materiales");
    return { ok: true, eliminados: eliminadas.length };
  } catch (err) {
    console.error("[habitudes] Error al limpiar recursos:", err);
    return { ok: false, mensaje: "No se pudo limpiar el repositorio del Hub." };
  }
}

// Lo que admite el bucket `documentos` para imágenes (ver TIPOS_MATERIAL).
const TIPOS_FOTO_VISITA = ["image/jpeg", "image/png"];

/** Comprueba y guarda las fotos de una visita en el almacén privado. Si una falla, no deja las anteriores sueltas. */
async function subirFotosDeVisita(fotos: File[], usuarioId: string): Promise<{ rutas: string[] } | { mensaje: string }> {
  if (fotos.length > MAXIMO_FOTOS_VISITA) {
    return { mensaje: `Puedes adjuntar hasta ${MAXIMO_FOTOS_VISITA} fotos por visita.` };
  }
  for (const foto of fotos) {
    if (!TIPOS_FOTO_VISITA.includes(foto.type)) return { mensaje: "Las evidencias deben ser fotos JPG o PNG." };
    if (foto.size > MAXIMO_MATERIAL) return { mensaje: "Una de las fotos supera el tamaño máximo de 20 MB." };
  }
  const lote = Date.now();
  const rutas: string[] = [];
  for (const [indice, foto] of fotos.entries()) {
    const extension = foto.type === "image/png" ? "png" : "jpg";
    const subida = await subirMaterial(`habitudes/evidencias/${usuarioId}/${lote}_${indice + 1}.${extension}`, foto);
    if (!subida.ok) {
      await Promise.all(rutas.map((ruta) => borrarDocumento(ruta)));
      return { mensaje: "No se pudieron subir las fotos de evidencia. Inténtalo de nuevo." };
    }
    rutas.push(subida.ruta);
  }

  return { rutas };
}

/**
 * Registra una visita presencial a un liceo con fotografías de evidencia.
 */
export async function registrarVisitaLiceoAction(
  datos: FormData,
): Promise<AccionHabitudesResultado> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "habitudes.evidencias.subir")) {
    return { ok: false, mensaje: "No tienes permiso para registrar visitas a liceos." };
  }

  const liceoId = String(datos.get("liceo_id") ?? "").trim();
  // "Hoy" en La Vega: con la fecha UTC, una visita de la tanda nocturna caía
  // en el día siguiente.
  const fechaVisita = String(datos.get("fecha_visita") ?? "").trim() || fechaHoyRD();
  // El tema es opcional en el formulario de 4 campos del celular: sin él queda el
  // nombre del programa, que es lo que `tema_impartido NOT NULL` necesita.
  const temaImpartido =
    String(datos.get("tema_impartido") ?? "").trim().slice(0, 180) || "Habitudes";
  const tanda = String(datos.get("tanda") ?? "matutina");
  const estudiantes = parseInt(String(datos.get("estudiantes_impactados") ?? "0"), 10) || 0;
  const observaciones = String(datos.get("observaciones") ?? "").trim().slice(0, 1200);
  const fotosRaw = String(datos.get("fotos_urls") ?? "").trim();
  const latitudRaw = datos.get("latitud");
  const longitudRaw = datos.get("longitud");
  const latitud = latitudRaw ? parseFloat(String(latitudRaw)) : null;
  const longitud = longitudRaw ? parseFloat(String(longitudRaw)) : null;

  if (!liceoId) return { ok: false, mensaje: "Debes seleccionar el centro educativo visitado." };
  if (estudiantes <= 0) return { ok: false, mensaje: "Indica la cantidad estimada de estudiantes asistentes." };

  const fotosUrls = fotosRaw
    ? fotosRaw.split(",").map((u) => u.trim()).filter((u) => u.startsWith("https://"))
    : [];

  // Las fotos viajan como archivos y se guardan en el bucket privado: antes el
  // cliente mandaba URLs inventadas y quien auditaba veía imágenes rotas.
  // Subida directa (`CampoArchivo`) o `File` de los de antes: `leerArchivos` acepta los dos.
  const leidas = await leerArchivos(datos, "fotos", usuario.id);
  if (leidas.invalido) {
    return { ok: false, mensaje: "No se pudieron subir las fotos de evidencia. Inténtalo de nuevo." };
  }
  const fotos = leidas.archivos;
  const subidas = await subirFotosDeVisita(fotos, usuario.id);
  if ("mensaje" in subidas) return { ok: false, mensaje: subidas.mensaje };
  fotosUrls.push(...subidas.rutas);

  try {
    const res = await consultarUna<{ id: string }>(
      `INSERT INTO public.habitudes_visita_evidencia (
         liceo_id, facilitador_id, fecha_visita, tema_impartido, tanda, estudiantes_impactados, observaciones, fotos_urls, estado, latitud, longitud
       ) VALUES ($1, $2, $3::date, $4, $5, $6, NULLIF($7, ''), $8, 'completada', $9, $10)
       RETURNING id`,
      [liceoId, usuario.id, fechaVisita, temaImpartido, tanda, estudiantes, observaciones, fotosUrls, latitud, longitud],
    );

    if (!res) return { ok: false, mensaje: "No se pudo registrar la visita." };

    await registrar({
      usuarioId: usuario.id,
      accion: "habitudes.visita.creada",
      entidad: "habitudes_visita_evidencia",
      entidadId: res.id,
      datos: { liceoId, estudiantes, temaImpartido },
    });

    revalidatePath("/habitudes");
    await leidas.soltar();
    return {
      ok: true,
      mensaje: "Visita y evidencias registradas exitosamente.",
      id: res.id,
    };
  } catch (err) {
    console.error("[habitudes] Error al registrar visita:", err);
    return { ok: false, mensaje: "Error de servidor al guardar la visita." };
  }
}

/**
 * Termina un borrador propio o añade fotos a una visita propia ya registrada, mientras no se haya auditado. Usa el mismo
 * formulario y las mismas reglas de fotos que registrar una nueva.
 */
export async function completarVisitaLiceoAction(datos: FormData): Promise<AccionHabitudesResultado> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "habitudes.evidencias.subir")) {
    return { ok: false, mensaje: "No tienes permiso para registrar visitas a liceos." };
  }

  const id = String(datos.get("visita_id") ?? "");
  const noDisponible = { ok: false, mensaje: "Esta visita ya no se puede cambiar." };
  const visita = /^[0-9a-f-]{36}$/i.test(id) ? await visitaPropiaAbierta(id, usuario.id) : null;

  if (!visita) return noDisponible;

  const coordenada = (campo: string) => {
    const valor = parseFloat(String(datos.get(campo) ?? ""));
    return Number.isFinite(valor) ? valor : null;
  };
  const cambios: DatosVisita | null =
    visita.estado === "borrador"
      ? {
          liceoId: String(datos.get("liceo_id") ?? "").trim(),
          fecha: String(datos.get("fecha_visita") ?? "").trim() || visita.fecha,
          tema: String(datos.get("tema_impartido") ?? "").trim().slice(0, 180) || "Habitudes",
          tanda: String(datos.get("tanda") ?? visita.tanda),
          estudiantes: parseInt(String(datos.get("estudiantes_impactados") ?? "0"), 10) || 0,
          observaciones: String(datos.get("observaciones") ?? "").trim().slice(0, 1200),
          latitud: coordenada("latitud"),
          longitud: coordenada("longitud"),
        }
      : null;

  if (cambios && !cambios.liceoId) return { ok: false, mensaje: "Debes seleccionar el centro educativo visitado." };
  if (cambios && cambios.estudiantes <= 0) return { ok: false, mensaje: "Indica la cantidad estimada de estudiantes asistentes." };

  const leidas = await leerArchivos(datos, "fotos", usuario.id);
  if (leidas.invalido) {
    return { ok: false, mensaje: "No se pudieron subir las fotos de evidencia. Inténtalo de nuevo." };
  }
  if (!cambios && leidas.archivos.length === 0) return { ok: false, mensaje: "Añade al menos una foto." };
  if (visita.fotos + leidas.archivos.length > MAXIMO_FOTOS_VISITA) {
    return { ok: false, mensaje: `Puedes adjuntar hasta ${MAXIMO_FOTOS_VISITA} fotos por visita.` };
  }
  const subidas = await subirFotosDeVisita(leidas.archivos, usuario.id);
  if ("mensaje" in subidas) return { ok: false, mensaje: subidas.mensaje };

  try {
    if (!(await guardarVisitaPropia(id, usuario.id, subidas.rutas, cambios))) {
      await Promise.all(subidas.rutas.map((ruta) => borrarDocumento(ruta)));
      return noDisponible;
    }
  } catch (err) {
    console.error("[habitudes] Error al completar la visita:", err);
    await Promise.all(subidas.rutas.map((ruta) => borrarDocumento(ruta)));
    return { ok: false, mensaje: "Error de servidor al guardar la visita." };
  }

  await registrar({
    usuarioId: usuario.id,
    accion: cambios ? "habitudes.visita.completada" : "habitudes.visita.fotos_agregadas",
    entidad: "habitudes_visita_evidencia",
    entidadId: id,
    datos: { fotos: subidas.rutas.length },
  });
  revalidatePath("/habitudes");
  // La tarjeta de Inicio que trajo hasta aquí ya está resuelta.
  updateTag(etiquetaDePrioridades(usuario.id));
  await leidas.soltar();

  return { ok: true, id };
}

/**
 * Da por auditada una visita: la dirección de Habitudes revisa la evidencia
 * que subió el facilitador. Sin esta acción el estado `auditada` existía en la
 * base pero nadie podía ponerlo.
 */
export async function auditarVisitaHabitudesAction(
  visitaId: string,
): Promise<AccionHabitudesResultado> {
  const usuario = await requerirPermiso("habitudes.evidencias.auditar");

  try {
    const fila = await consultarUna<{ id: string; facilitador_id: string }>(
      `UPDATE public.habitudes_visita_evidencia
          SET estado = 'auditada'
        WHERE id = $1
          AND estado = 'completada'
       RETURNING id, facilitador_id`,
      [visitaId],
    );

    if (!fila) return { ok: false, mensaje: "La visita ya estaba auditada o no existe." };

    if (fila.facilitador_id !== usuario.id) {
      await notificarUsuario({
        usuarioId: fila.facilitador_id,
        titulo: "Visita de Habitudes auditada",
        mensaje: "La dirección revisó y auditó tu evidencia de visita al liceo.",
        tipo: "aviso",
        enlace: "/habitudes/evidencias",
      }).catch(() => {});
    }

    await registrar({
      usuarioId: usuario.id,
      accion: "habitudes.visita.auditada",
      entidad: "habitudes_visita_evidencia",
      entidadId: fila.id,
      datos: { facilitadorId: fila.facilitador_id },
    });

    revalidatePath("/habitudes");
    return { ok: true, id: fila.id };
  } catch (err) {
    console.error("[habitudes] Error al auditar visita:", err);
    return { ok: false, mensaje: "Error de servidor al auditar la visita." };
  }
}

/**
 * Asigna un profesor de Habitudes a un liceo en La Vega con su tanda correspondiente.
 * Exclusivo de Director de Habitudes (DH), Admin o Superadmin.
 */
export async function asignarProfesorLiceoAction({
  liceoId,
  profesorId,
  tanda,
  materiaTaller,
}: {
  liceoId: string;
  profesorId: string;
  tanda: string;
  materiaTaller?: string;
}): Promise<AccionHabitudesResultado> {
  const usuario = await requerirPermiso("habitudes.supervisar");

  try {
    const res = await consultarUna<{ id: string }>(
      `INSERT INTO public.habitudes_liceo_profesor (
         liceo_id, profesor_id, tanda, materia_taller, asignado_por
       ) VALUES ($1, $2, $3, COALESCE($4, 'Liderazgo Habitudes'), $5)
       ON CONFLICT (liceo_id, profesor_id, tanda)
       DO UPDATE SET activo = true,
                     materia_taller = EXCLUDED.materia_taller
       RETURNING id`,
      [liceoId, profesorId, tanda, materiaTaller || null, usuario.id],
    );

    if (!res) return { ok: false, mensaje: "No se pudo asignar el profesor al liceo." };

    await registrar({
      usuarioId: usuario.id,
      accion: "habitudes.liceo.profesor_asignado",
      entidad: "habitudes_liceo_profesor",
      entidadId: res.id,
      datos: { liceoId, profesorId, tanda },
    });

    const liceo = await consultarUna<{ nombre: string }>(`SELECT nombre FROM public.habitudes_liceo WHERE id = $1`, [liceoId]);
    await avisar([profesorId], { clave: "liceoAsignado", valores: { liceo: liceo?.nombre ?? "" }, tipo: "habitudes", enlace: "/inicio", excepto: usuario.id });
    revalidatePath("/habitudes");
    return { ok: true, mensaje: "Profesor asignado al liceo exitosamente.", id: res.id };
  } catch (err) {
    console.error("[habitudes] Error al asignar profesor:", err);
    return { ok: false, mensaje: "Error al registrar la asignación del docente." };
  }
}

/**
 * Vincula un estudiante de la Fundación a un liceo de Habitudes.
 */
export async function asignarEstudianteLiceoAction({
  liceoId,
  estudianteId,
  grado,
  seccion,
}: {
  liceoId: string;
  estudianteId: string;
  grado?: string;
  seccion?: string;
}): Promise<AccionHabitudesResultado> {
  const usuario = await requerirPermiso("habitudes.supervisar");

  try {
    const res = await consultarUna<{ id: string }>(
      `INSERT INTO public.habitudes_liceo_estudiante (
         liceo_id, estudiante_id, grado, seccion, registrado_por
       ) VALUES ($1, $2, COALESCE($3, '5to Secundaria'), COALESCE($4, 'A'), $5)
       ON CONFLICT (liceo_id, estudiante_id)
       DO UPDATE SET activo = true, grado = EXCLUDED.grado, seccion = EXCLUDED.seccion
       RETURNING id`,
      [liceoId, estudianteId, grado || null, seccion || null, usuario.id],
    );

    if (!res) return { ok: false, mensaje: "No se pudo registrar al estudiante en el liceo." };

    await registrar({
      usuarioId: usuario.id,
      accion: "habitudes.liceo.estudiante_asignado",
      entidad: "habitudes_liceo_estudiante",
      entidadId: res.id,
      datos: { liceoId, estudianteId },
    });

    revalidatePath("/habitudes");
    return { ok: true, mensaje: "Estudiante vinculado al liceo con éxito.", id: res.id };
  } catch (err) {
    console.error("[habitudes] Error al vincular estudiante:", err);
    return { ok: false, mensaje: "Error al registrar vinculación del estudiante." };
  }
}

/**
 * Guarda las coordenadas y dirección de un liceo, verificando la regla estricta de La Vega.
 */
export async function guardarUbicacionLiceoAction({
  liceoId,
  latitud,
  longitud,
  municipio,
  distritoMunicipal,
  sector,
  calle,
}: {
  liceoId: string;
  latitud: number;
  longitud: number;
  municipio: string;
  distritoMunicipal?: string;
  sector?: string;
  calle?: string;
}): Promise<AccionHabitudesResultado> {
  const usuario = await requerirPermiso("habitudes.supervisar");

  // Regla estricta: debe estar dentro de la provincia de La Vega
  if (!estaEnLaVega(latitud, longitud)) {
    return {
      ok: false,
      mensaje: "Error: La ubicación debe estar estrictamente dentro de la provincia de La Vega.",
    };
  }

  try {
    await consultarUna(
      `UPDATE public.habitudes_liceo
          SET latitud = $1,
              longitud = $2,
              municipio = $3,
              distrito_municipal = $4,
              sector = $5,
              calle = $6
        WHERE id = $7
       RETURNING id`,
      [
        latitud,
        longitud,
        municipio,
        distritoMunicipal || null,
        sector || null,
        calle || null,
        liceoId,
      ],
    );

    await registrar({
      usuarioId: usuario.id,
      accion: "habitudes.liceo.geolocalizado",
      entidad: "habitudes_liceo",
      entidadId: liceoId,
      datos: { latitud, longitud, municipio },
    });

    revalidatePath("/habitudes");
    return { ok: true, mensaje: "Ubicación del liceo guardada correctamente en La Vega." };
  } catch (err) {
    console.error("[habitudes] Error al guardar geolocalización de liceo:", err);
    return { ok: false, mensaje: "Error al actualizar coordenadas del liceo." };
  }
}

/**
 * Guarda la ubicación de vivienda de un estudiante en su expediente,
 * validando que caiga estrictamente dentro de la provincia de La Vega.
 */
export async function guardarUbicacionViviendaEstudianteAction({
  estudianteId,
  latitud,
  longitud,
  municipio,
  distritoMunicipal,
  sector,
  calle,
  numeroCasa,
  referenciaUbicacion,
}: {
  estudianteId: string;
  latitud: number;
  longitud: number;
  municipio: string;
  distritoMunicipal?: string;
  sector?: string;
  calle?: string;
  numeroCasa?: string;
  referenciaUbicacion?: string;
}): Promise<AccionHabitudesResultado> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "expedientes.escribir")) {
    return { ok: false, mensaje: "No tienes permiso para actualizar expedientes de estudiantes." };
  }

  // Regla estricta: debe pertenecer a la provincia de La Vega
  if (!estaEnLaVega(latitud, longitud)) {
    return {
      ok: false,
      mensaje: "La vivienda del estudiante debe ubicarse estrictamente en la provincia de La Vega.",
    };
  }

  try {
    await consultarUna(
      `INSERT INTO public.perfil_vivienda (
         estudiante_id, municipio, distrito_municipal, sector, calle, numero_casa, referencia_ubicacion, latitud, longitud, ciudad_residencia
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'La Vega')
       ON CONFLICT (estudiante_id)
       DO UPDATE SET municipio = EXCLUDED.municipio,
                     distrito_municipal = EXCLUDED.distrito_municipal,
                     sector = EXCLUDED.sector,
                     calle = EXCLUDED.calle,
                     numero_casa = EXCLUDED.numero_casa,
                     referencia_ubicacion = EXCLUDED.referencia_ubicacion,
                     latitud = EXCLUDED.latitud,
                     longitud = EXCLUDED.longitud,
                     ciudad_residencia = 'La Vega'
       RETURNING estudiante_id`,
      [
        estudianteId,
        municipio,
        distritoMunicipal || null,
        sector || null,
        calle || null,
        numeroCasa || null,
        referenciaUbicacion || null,
        latitud,
        longitud,
      ],
    );

    await registrar({
      usuarioId: usuario.id,
      accion: "expediente.vivienda.geolocalizada",
      entidad: "perfil_vivienda",
      entidadId: estudianteId,
      datos: { latitud, longitud, municipio, sector },
    });

    revalidatePath(`/estudiantes/expedientes/${estudianteId}`);
    return { ok: true, mensaje: "Ubicación de vivienda guardada exitosamente en el expediente." };
  } catch (err) {
    console.error("[expedientes] Error al guardar vivienda:", err);
    return { ok: false, mensaje: "Error de servidor al guardar la ubicación de vivienda." };
  }
}

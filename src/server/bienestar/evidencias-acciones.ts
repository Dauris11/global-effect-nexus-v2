"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirBeneficiosBeca, requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { MAXIMO_EVIDENCIA, MES_SERVICIO, TIPOS_EVIDENCIA } from "@/lib/servicio-mensual";
import { borrarDocumento, subirEntrega } from "@/lib/supabase/almacen";
import { mesesParaSubir, revisarEvidenciaEnBase } from "@/server/bienestar/evidencias-nucleo";
import { notificarUsuario } from "@/server/compartidos/notificaciones";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { leerArchivo } from "@/server/subidas/leer";
import { claveDia } from "@/lib/fechas";
import { avisar, cuentasDeBecados, quienesPueden } from "@/server/compartidos/avisar";

/**
 * Escrituras del servicio mensual con evidencia.
 *
 * El estudiante sube una foto o PDF de su servicio; alguien con
 * `operaciones.escribir` (el mismo permiso que marca la planilla) la aprueba o la
 * rechaza con motivo. Aprobar marca `registro_servicio.hizo_servicio` y NADA más:
 * la asistencia a la reunión es otra casilla y no se toca.
 */

export type EstadoAccionServicio = {
  estado: "inicial" | "ok" | "no_permitido" | "sin_expediente" | "invalido" | "archivo" | "ya_revisada" | "error";
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function refrescar() {
  revalidatePath("/[locale]/portal/estudiante/servicio-mensual", "page");
  revalidatePath("/[locale]/operaciones/servicios-mensuales", "page");
  revalidatePath("/[locale]/inicio", "page");
}

/**
 * El estudiante sube la evidencia de su servicio.
 *
 * El mes del formulario solo vale si la base lo acepta hoy (`mesesParaSubir`), así
 * nadie sube en diciembre una evidencia «de octubre». El estudiante se resuelve
 * de la sesión, nunca de un campo.
 */
export async function subirEvidenciaServicio(
  _previo: EstadoAccionServicio,
  datos: FormData,
): Promise<EstadoAccionServicio> {
  const usuario = await requerirBeneficiosBeca();
  const estudiante = await estudianteDeUsuario(usuario.id);

  if (!estudiante.id) return { estado: "sin_expediente" };

  // Subida directa (`CampoArchivo`) o `File` de los de antes: `leerArchivo` acepta los dos.
  const leido = await leerArchivo(datos, "archivo", usuario.id);
  const archivo = leido.archivo;
  const descripcion = String(datos.get("descripcion") ?? "").trim().slice(0, 500) || null;

  if (leido.invalido) return { estado: "error" };
  if (!archivo) return { estado: "archivo" };
  if (archivo.size > MAXIMO_EVIDENCIA) return { estado: "archivo" };
  if (!(TIPOS_EVIDENCIA as readonly string[]).includes(archivo.type)) return { estado: "archivo" };

  const mes = (await mesesParaSubir(estudiante.id)).find((m) => m === datos.get("mes"));

  if (!mes) return { estado: "invalido" };

  // La ruta la arman ids y la hora, nunca el nombre que trae el archivo.
  const ruta = `servicio/${estudiante.id}/${mes}/${Date.now()}.${EXTENSION[archivo.type]}`;
  const subida = await subirEntrega(ruta, archivo, archivo.type);

  if (!subida.ok) return { estado: "error" };

  try {
    const fila = await consultarUna<{ id: string }>(
      `INSERT INTO evidencia_servicio (estudiante_id, mes, archivo_ruta, archivo_tipo, descripcion)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [estudiante.id, mes, ruta, archivo.type, descripcion],
    );

    await registrar({
      usuarioId: usuario.id,
      accion: "servicio.evidencia_subida",
      entidad: "evidencia_servicio",
      entidadId: fila?.id ?? null,
      datos: { mes },
    });
  } catch (error) {
    console.error("[servicio] no se pudo guardar la evidencia", error);
    // Sin fila no hay quien la encuentre: el archivo sobraría en el bucket.
    await borrarDocumento(ruta);
    return { estado: "error" };
  }

  await avisar(await quienesPueden("operaciones.escribir"), { clave: "evidenciaSubida", valores: { estudiante: usuario.nombre, mes }, tipo: "servicio", enlace: "/operaciones/servicios-mensuales", excepto: usuario.id });
  refrescar();

  await leido.soltar();
  return { estado: "ok" };
}

/** Aprobar o rechazar una evidencia pendiente (el núcleo, en `evidencias-nucleo.ts`). */
export async function revisarEvidenciaServicio(
  _previo: EstadoAccionServicio,
  datos: FormData,
): Promise<EstadoAccionServicio> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "operaciones.escribir")) return { estado: "no_permitido" };

  const id = String(datos.get("id") ?? "");
  const decision = String(datos.get("decision") ?? "");
  const motivo = String(datos.get("motivo") ?? "").trim().slice(0, 500);

  if (!UUID.test(id) || (decision !== "aprobada" && decision !== "rechazada")) return { estado: "invalido" };
  // El estudiante tiene que saber qué corregir.
  if (decision === "rechazada" && !motivo) return { estado: "invalido" };

  try {
    const revisada = await revisarEvidenciaEnBase(id, decision, motivo || null, usuario.id);

    if (!revisada) return { estado: "ya_revisada" };

    await registrar({
      usuarioId: usuario.id,
      accion: `servicio.evidencia_${decision}`,
      entidad: "evidencia_servicio",
      entidadId: id,
      datos: { mes: revisada.mes, estudianteId: revisada.estudiante_id, motivo: motivo || undefined },
    });
    const cuenta = await consultarUna<{ usuario_id: string | null }>(`SELECT usuario_id FROM estudiante WHERE id = $1`, [revisada.estudiante_id]);

    if (cuenta?.usuario_id) {
      await notificarUsuario({
        usuarioId: cuenta.usuario_id,
        titulo: decision === "aprobada" ? "Aprobaron tu servicio mensual" : "Tu evidencia del servicio no fue aprobada",
        mensaje: decision === "aprobada" ? `Tu servicio de ${revisada.mes} queda cumplido.` : `${motivo} Puedes subir otra.`,
        tipo: decision === "aprobada" ? "aviso" : "alerta",
        enlace: "/portal/estudiante/servicio-mensual",
      }).catch((error) => console.error("[servicio] no se pudo avisar de la revisión", error));
    }
  } catch (error) {
    console.error("[servicio] no se pudo revisar la evidencia", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Administración fija la reunión del mes y el límite del servicio.
 *
 * Los campos vacíos se guardan como `NULL` («sin fijar»), no se rechazan: es
 * normal conocer la fecha de la reunión antes que el lugar.
 */
export async function guardarFechasDelMes(
  _previo: EstadoAccionServicio,
  datos: FormData,
): Promise<EstadoAccionServicio> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "operaciones.escribir")) return { estado: "no_permitido" };

  const mes = String(datos.get("mes") ?? "");
  const opcional = (campo: string, formato: RegExp) => {
    const valor = String(datos.get(campo) ?? "").trim();

    if (!valor) return null;

    return formato.test(valor) ? valor : undefined;
  };
  const reunionFecha = opcional("reunion_fecha", FECHA);
  const reunionHora = opcional("reunion_hora", HORA);
  const servicioLimite = opcional("servicio_limite", FECHA);
  const lugar = String(datos.get("reunion_lugar") ?? "").trim().slice(0, 200) || null;

  if (!MES_SERVICIO.test(mes) || [reunionFecha, reunionHora, servicioLimite].includes(undefined)) {
    return { estado: "invalido" };
  }

  try {
    const antes = await consultarUna<{ fechas: string }>(
      `SELECT concat_ws('|', reunion_fecha, to_char(reunion_hora, 'HH24:MI'), reunion_lugar, servicio_limite) AS fechas FROM servicio_mensual_fecha WHERE mes = $1`,
      [mes],
    );
    const fechas = [reunionFecha, reunionHora, lugar, servicioLimite].filter(Boolean).join("|");

    await consultarUna(
      `INSERT INTO servicio_mensual_fecha
              (mes, reunion_fecha, reunion_hora, reunion_lugar, servicio_limite, actualizado_por, actualizado_en)
       VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (mes) DO UPDATE
          SET reunion_fecha = EXCLUDED.reunion_fecha,
              reunion_hora = EXCLUDED.reunion_hora,
              reunion_lugar = EXCLUDED.reunion_lugar,
              servicio_limite = EXCLUDED.servicio_limite,
              actualizado_por = EXCLUDED.actualizado_por,
              actualizado_en = now()`,
      [mes, reunionFecha, reunionHora, lugar, servicioLimite, usuario.id],
    );

    await registrar({
      usuarioId: usuario.id,
      accion: "servicio.fechas_guardadas",
      entidad: "servicio_mensual_fecha",
      datos: { mes, reunionFecha, reunionHora, servicioLimite },
    });
    // Guardar sin cambiar nada, o corregir un mes que ya pasó, no es noticia.
    if (fechas && fechas !== (antes?.fechas ?? "") && mes >= claveDia().slice(0, 7)) {
      await avisar(await cuentasDeBecados(), { clave: "fechasDelMes", valores: { mes }, tipo: "servicio", enlace: "/portal/estudiante/servicio-mensual", excepto: usuario.id });
    }
  } catch (error) {
    console.error("[servicio] no se pudieron guardar las fechas", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

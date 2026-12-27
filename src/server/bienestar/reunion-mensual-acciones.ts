"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { medioPorBytes } from "@/lib/landing";
import { usuarioTienePermiso } from "@/lib/rbac";
import { codigoDelPase, fechaValidaParaMes, MAXIMO_REUNION, MES_SERVICIO, type FechasDelMes } from "@/lib/servicio-mensual";
import { TIPOS_SUBIDA } from "@/lib/subidas";
import { borrarPortada, subirPortada } from "@/lib/supabase/almacen";
import { fechasDelMes } from "@/server/bienestar/evidencias";
import { listaDeReunion, marcarEnLista, registrarPase, type Convocado, type ResultadoEscaneo } from "@/server/bienestar/reunion-mensual";
import { avisoDeCambio, guardarReunionEnBase } from "@/server/bienestar/reunion-mensual-configurar";
import { avisar, cuentasDeBecados, textosDelPortal, todasLasCuentas } from "@/server/compartidos/avisar";
import { TAG_LANDING } from "@/server/landing/consultas";
import { leerArchivo } from "@/server/subidas/leer";

/**
 * Escrituras de la reunión mensual. Configurarla pide `operaciones.escribir`; pasar lista, `reuniones.pasar_lista`, que
 * tiene todo el equipo y ningún estudiante: nadie puede marcarse solo llamando a estas acciones.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

function refrescar() {
  for (const ruta of ["/calendario", "/calendario/reunion-mensual", "/portal/estudiante/calendario", "/portal/estudiante/servicio-mensual", "/operaciones/servicios-mensuales", "/inicio"]) {
    revalidatePath(`/[locale]${ruta}`, "page");
  }
}

/** Un pase leído por la cámara. Lo que no sea un pase de reunión no llega a la base. */
export async function escanearPase(texto: string): Promise<ResultadoEscaneo | { estado: "no_permitido" | "error" }> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "reuniones.pasar_lista")) return { estado: "no_permitido" };
  const codigo = codigoDelPase(String(texto ?? "").trim());

  if (!codigo) return { estado: "desconocido" };

  try {
    const r = await registrarPase(codigo, usuario.id);

    if (r.estado === "ok") {
      await registrar({ usuarioId: usuario.id, accion: "reunion_mensual.asistencia", entidad: "estudiante", entidadId: r.estudianteId, datos: { mes: r.mes, via: "qr" } });
      revalidatePath("/[locale]/operaciones/servicios-mensuales", "page");
    }

    return r;
  } catch (error) {
    console.error("[reunión mensual] no se pudo registrar el pase", error);

    return { estado: "error" };
  }
}

/** Marcar o quitar a mano: para quien no trae el teléfono o todavía no tiene cuenta. */
export async function marcarAsistencia(estudianteId: string, mes: string, asistio: boolean): Promise<"ok" | "no_convocado" | "aun_no" | "no_permitido" | "error"> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "reuniones.pasar_lista")) return "no_permitido";
  if (!UUID.test(estudianteId) || !MES_SERVICIO.test(mes)) return "error";

  try {
    const r = await marcarEnLista(estudianteId, mes, asistio === true, usuario.id);

    if (r === "ok") {
      await registrar({ usuarioId: usuario.id, accion: asistio ? "reunion_mensual.asistencia" : "reunion_mensual.asistencia_quitada", entidad: "estudiante", entidadId: estudianteId, datos: { mes, via: "lista" } });
      revalidatePath("/[locale]/operaciones/servicios-mensuales", "page");
    }

    return r;
  } catch (error) {
    console.error("[reunión mensual] no se pudo marcar", error);

    return "error";
  }
}

/** La lista al momento: puede haber varias personas escaneando a la vez. */
export async function asistenciaAlMomento(mes: string): Promise<Convocado[] | null> {
  const usuario = await requerirUsuario();

  return usuarioTienePermiso(usuario, "reuniones.pasar_lista") && MES_SERVICIO.test(mes) ? listaDeReunion(mes) : null;
}

export async function configuracionDelMes(mes: string): Promise<FechasDelMes | null> {
  const usuario = await requerirUsuario();

  return usuarioTienePermiso(usuario, "operaciones.escribir") && MES_SERVICIO.test(mes) ? fechasDelMes(mes) : null;
}

export type EstadoReunionMensual = { estado: "inicial" | "ok" | "no_permitido" | "invalido" | "fecha" | "flyer" | "error" };

/** El flyer se mira por sus bytes: el nombre y el tipo los escribe el navegador. */
async function subirFlyer(datos: FormData, usuarioId: string): Promise<{ ruta: string; soltar: () => Promise<void> } | "invalido" | null> {
  const { archivo, invalido, soltar } = await leerArchivo(datos, "flyer", usuarioId);

  if (invalido) return "invalido";
  if (!archivo) return null;
  const medio = medioPorBytes(new Uint8Array(await archivo.slice(0, 16).arrayBuffer()));

  if (medio?.tipo !== "imagen" || archivo.size > TIPOS_SUBIDA.imagen.maxMb * 1024 * 1024) return "invalido";
  const ruta = `${randomUUID()}.${medio.extension}`;

  return (await subirPortada(ruta, archivo, medio.mime)) ? { ruta, soltar } : "invalido";
}

/**
 * Configura UN mes: si hay reunión, cuándo, dónde, el flyer de la portada y el límite del servicio. Es el único sitio
 * que escribe `servicio_mensual_fecha`, así la agenda y la planilla no se pisan lo que guardó la otra.
 */
export async function guardarReunionMensual(_previo: EstadoReunionMensual, datos: FormData): Promise<EstadoReunionMensual> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "operaciones.escribir")) return { estado: "no_permitido" };
  const texto = (campo: string, maximo: number) => String(datos.get(campo) ?? "").trim().slice(0, maximo) || null;
  const mes = String(datos.get("mes") ?? "");
  const sinReunion = datos.get("sin_reunion") === "1";
  const [fecha, hora, limite] = [texto("reunion_fecha", 10), texto("reunion_hora", 5), texto("servicio_limite", 10)];

  if (!MES_SERVICIO.test(mes) || (hora && !HORA.test(hora)) || (limite && (!FECHA.test(limite) || !fechaValidaParaMes(mes, limite)))) return { estado: "invalido" };
  if (!sinReunion && fecha && (!FECHA.test(fecha) || !fechaValidaParaMes(mes, fecha))) return { estado: "fecha" };

  let subido: Awaited<ReturnType<typeof subirFlyer>> = null;

  try {
    const antes = await fechasDelMes(mes);

    subido = await subirFlyer(datos, usuario.id);
    if (subido === "invalido") return { estado: "flyer" };
    const { flyerViejo } = await guardarReunionEnBase(
      {
        mes,
        sinReunion,
        fecha: sinReunion ? null : fecha,
        hora,
        lugar: texto("reunion_lugar", MAXIMO_REUNION.lugar),
        descripcion: texto("descripcion", MAXIMO_REUNION.descripcion),
        limite,
        flyerRuta: subido?.ruta ?? (datos.get("quitar_flyer") === "1" ? null : undefined),
        flyerAlt: texto("flyer_alt", MAXIMO_REUNION.alt),
      },
      usuario.id,
    );

    await subido?.soltar();
    // Ya guardado: si algo falla después, el flyer nuevo no se borra.
    subido = null;
    await borrarPortada(flyerViejo);
    const ahora = (await fechasDelMes(mes))!;

    await registrar({ usuarioId: usuario.id, accion: "reunion_mensual.configurada", entidad: "servicio_mensual_fecha", datos: { mes, sinReunion, fecha: ahora.reunion_fecha, hora, limite } });
    const cambio = avisoDeCambio(antes, ahora, claveDia());

    if (cambio) {
      const { estudiantes, equipo } = await todasLasCuentas();

      for (const [cuentas, enlace] of [[estudiantes, "/portal/estudiante/calendario"], [equipo, "/calendario"]] as const) {
        await avisar(cuentas, { clave: cambio.clave, tipo: "reunion", enlace, excepto: usuario.id }, (i, a) => textosDelPortal(i, { ...a, valores: cambio.valores(i) }));
      }
    }
    if (limite && limite !== antes?.servicio_limite && limite >= claveDia()) {
      await avisar(await cuentasDeBecados(), { clave: "fechasDelMes", valores: { mes }, tipo: "servicio", enlace: "/portal/estudiante/servicio-mensual", excepto: usuario.id });
    }
  } catch (error) {
    console.error("[reunión mensual] no se pudo guardar", error);
    if (subido && subido !== "invalido") await borrarPortada(subido.ruta);

    return { estado: "error" };
  }

  // `revalidateTag` y no `updateTag`: esta acción también la ejecuta Elly.
  revalidateTag(TAG_LANDING, { expire: 0 });
  refrescar();

  return { estado: "ok" };
}

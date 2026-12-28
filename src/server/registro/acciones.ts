"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";

import { redirigir } from "@/i18n/navigation";
import { registrar } from "@/lib/auditoria";
import { grupoPermitido } from "@/server/expedientes/grupo";
import { requerirUsuario } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { validarRegistro } from "@/lib/registro-grupo";
import { crearClienteServidor } from "@/lib/supabase/server";

import { grupoDelEnlace } from "./consultas";
import { identidadDeGoogle } from "./identidad";
import { guardarSolicitud, resolverAprobacion, type Destino, type ResultadoAprobar } from "./nucleo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refrescar = () => {
  revalidatePath("/[locale]/estudiantes/expedientes/registro", "page");
  revalidatePath("/[locale]/estudiantes/expedientes", "page");
};

// ── La persona que se registra ───────────────────────────────────────────────

export type EstadoRegistro = { estado: "inicial" | "ok" | "enlace" | "sesion" | "nombre" | "cedula" | "cambio" | "error" };

/** Pedir acceso. La respuesta es la misma exista o no esa cédula: la página es pública y no dice a quién conoce el portal. */
export async function enviarRegistro(_previo: EstadoRegistro, datos: FormData): Promise<EstadoRegistro> {
  try {
    const [grupo, quien] = await Promise.all([grupoDelEnlace(String(datos.get("token") ?? "")), identidadDeGoogle()]);

    if (!grupo) return { estado: "enlace" };
    if (!quien) return { estado: "sesion" };
    const valido = validarRegistro(String(datos.get("nombre") ?? ""), String(datos.get("cedula") ?? ""));

    if (typeof valido === "string") return { estado: valido };
    const guardada = await enTransaccion((cliente) => guardarSolicitud(cliente, grupo, quien, valido));

    revalidatePath("/[locale]/registro/[token]", "page");

    return { estado: guardada ? "ok" : "cambio" };
  } catch (error) {
    console.error("[registro] no se pudo guardar la solicitud", error);

    return { estado: "error" };
  }
}

/** «Usar otra cuenta»: cierra la sesión de Google y deja la página del grupo como al principio. */
export async function usarOtraCuenta(token: string): Promise<void> {
  await (await crearClienteServidor()).auth.signOut();
  redirigir((await grupoDelEnlace(token)) ? `/registro/${token}` : "/login", await getLocale());
}

// ── El personal ──────────────────────────────────────────────────────────────

/** Dar acceso es administrar usuarios, y atarlo a un expediente es escribirlo: hacen falta los dos permisos. */
async function quienAprueba(): Promise<string | null> {
  const usuario = await requerirUsuario();

  return usuarioTienePermiso(usuario, "expedientes.escribir") && usuarioTienePermiso(usuario, "usuarios.administrar") ? usuario.realId : null;
}

/** Abre el registro de un grupo, o le cambia el enlace: el anterior deja de servir. */
export async function abrirEnlace(grupo: number, situacion: string): Promise<"ok" | "no_permitido" | "invalido" | "grupo_invalido"> {
  const porId = await quienAprueba();

  if (!porId) return "no_permitido";
  if (!(await grupoPermitido(grupo))) return "grupo_invalido";
  if ( !["academia_liderazgo", "activo"].includes(situacion)) return "invalido";
  await consultarUna(
    `INSERT INTO registro_enlace (grupo, token, situacion, creado_por) VALUES ($1, $2, $3::estado_estudiante, $4)
     ON CONFLICT (grupo) DO UPDATE SET token = excluded.token, situacion = excluded.situacion, activo = TRUE, creado_por = excluded.creado_por, creado_en = now()
     RETURNING grupo`,
    [grupo, randomBytes(24).toString("base64url"), situacion, porId],
  );
  await registrar({ usuarioId: porId, accion: "registro.enlace_abierto", entidad: "registro_enlace", datos: { grupo, situacion } });
  refrescar();

  return "ok";
}

export async function cerrarEnlace(grupo: number): Promise<"ok" | "no_permitido"> {
  const porId = await quienAprueba();

  if (!porId) return "no_permitido";
  await consultarUna(`UPDATE registro_enlace SET activo = FALSE WHERE grupo = $1 RETURNING grupo`, [grupo]);
  await registrar({ usuarioId: porId, accion: "registro.enlace_cerrado", entidad: "registro_enlace", datos: { grupo } });
  refrescar();

  return "ok";
}

export async function aprobarRegistro(solicitudId: string, destino: Destino): Promise<ResultadoAprobar | "no_permitido" | "error"> {
  const porId = await quienAprueba();

  if (!porId) return "no_permitido";
  if (!UUID.test(solicitudId) || (destino.tipo === "existente" && !UUID.test(destino.estudianteId))) return "cambio";

  try {
    const r = await enTransaccion((cliente) => resolverAprobacion(cliente, solicitudId, destino, porId));

    if (r.estado === "ok") {
      await registrar({ usuarioId: porId, accion: "registro.aprobado", entidad: "usuario", entidadId: r.usuarioId, datos: { expediente: destino.tipo, estudiante_id: r.estudianteId ?? null } });
      refrescar();
    }

    return r.estado;
  } catch (error) {
    console.error("[registro] no se pudo aprobar", error);

    return "error";
  }
}

/** No entra. Sus datos quedan por si vuelve a pedirlo con el mismo Google. */
export async function rechazarRegistro(solicitudId: string): Promise<"ok" | "no_permitido" | "cambio"> {
  const porId = await quienAprueba();

  if (!porId) return "no_permitido";
  const fila = UUID.test(solicitudId)
    ? await consultarUna(`UPDATE registro_solicitud SET estado = 'rechazada', resuelta_por = $2, resuelta_en = now() WHERE id = $1 AND estado = 'pendiente' RETURNING id`, [solicitudId, porId])
    : null;

  if (!fila) return "cambio";
  await registrar({ usuarioId: porId, accion: "registro.rechazado", entidad: "registro_solicitud", entidadId: solicitudId });
  refrescar();

  return "ok";
}

"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso, type UsuarioSesion } from "@/lib/auth";
import { enTransaccion } from "@/lib/db";
import { ACCESO_BASICO, ACCESOS_DEL_EQUIPO, esContablePleno, validarAccesos, type ErrorAccesos } from "@/lib/equipo-contable";
import type { Permiso } from "@/lib/rbac";
import { fijarAccesos } from "@/server/contabilidad/equipo/accesos";
import { equipoContable } from "@/server/contabilidad/equipo/consultas";
import { CORREO, darDeAlta } from "@/server/personal/alta";

export type ResultadoEquipo =
  | { ok: true; contrasena?: string }
  | { ok: false; error: ErrorAccesos | "no_permitido" | "no_encontrada" | "nombre_vacio" | "correo_invalido" | "correo_repetido" | "motivo_vacio" | "error" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Solo códigos del equipo, sin repetir y siempre con el básico. Lo que no reconoce se descarta. */
const limpiar = (accesos: unknown): Permiso[] =>
  Array.isArray(accesos) ? ACCESOS_DEL_EQUIPO.filter((p) => p === ACCESO_BASICO || accesos.includes(p)) : [ACCESO_BASICO];

const refrescar = () => {
  revalidatePath("/[locale]/contabilidad/equipo", "page");
  revalidatePath("/[locale]/configuracion/usuarios", "page");
};

/** La cuenta que se va a tocar, si es de un ayudante. Un contable pleno, o uno mismo, no se toca desde aquí. */
async function ayudante(autor: UsuarioSesion, id: string) {
  if (!esContablePleno(autor) || !UUID.test(id) || id === autor.id) return null;
  const [persona] = await equipoContable(id);
  return persona?.limitado ? persona : null;
}

export async function crearAyudanteContable(datos: { nombre: string; email: string; accesos: string[] }): Promise<ResultadoEquipo> {
  const autor = await requerirPermiso("contabilidad.configurar");
  if (!esContablePleno(autor)) return { ok: false, error: "no_permitido" };

  const nombre = String(datos.nombre ?? "").trim().slice(0, 120);
  const email = String(datos.email ?? "").trim().toLowerCase();
  const accesos = limpiar(datos.accesos);

  if (!nombre) return { ok: false, error: "nombre_vacio" };
  if (!CORREO.test(email)) return { ok: false, error: "correo_invalido" };
  const invalidos = validarAccesos(autor, accesos);
  if (invalidos) return { ok: false, error: invalidos };

  const alta = await darDeAlta({
    email, nombre, idioma: "es", descripcion: null, rol: "contabilidad", autorId: autor.id,
    // En la misma transacción: la cuenta no existe ni un instante con todos los accesos.
    alCrear: (cliente, id) => fijarAccesos(cliente, id, accesos, autor.id),
  });
  if (alta.estado !== "ok") return { ok: false, error: alta.estado };

  await registrar({ usuarioId: autor.id, accion: "permiso.equipo_contable", entidad: "usuario_permiso", entidadId: alta.id, datos: { accesos } });
  refrescar();
  return { ok: true, contrasena: alta.contrasena };
}

export async function guardarAccesosAyudante(id: string, elegidos: string[]): Promise<ResultadoEquipo> {
  const autor = await requerirPermiso("contabilidad.configurar");
  const persona = await ayudante(autor, id);
  if (!persona) return { ok: false, error: "no_permitido" };

  const accesos = limpiar(elegidos);
  const invalidos = validarAccesos(autor, accesos);
  if (invalidos) return { ok: false, error: invalidos };

  await enTransaccion((cliente) => fijarAccesos(cliente, id, accesos, autor.id));
  await registrar({ usuarioId: autor.id, accion: "permiso.equipo_contable", entidad: "usuario_permiso", entidadId: id, datos: { antes: persona.accesos, despues: accesos } });
  refrescar();
  return { ok: true };
}

export async function suspenderAyudante(id: string, activar: boolean, motivoCrudo: string): Promise<ResultadoEquipo> {
  const autor = await requerirPermiso("contabilidad.configurar");
  const persona = await ayudante(autor, id);
  if (!persona) return { ok: false, error: "no_permitido" };
  const motivo = String(motivoCrudo ?? "").trim().slice(0, 500);
  if (!activar && motivo.length < 3) return { ok: false, error: "motivo_vacio" };

  await enTransaccion((cliente) =>
    cliente.query(
      `UPDATE usuario SET activo = $2,
              suspendido_motivo = CASE WHEN $2 THEN NULL ELSE $3 END,
              suspendido_por = CASE WHEN $2 THEN NULL ELSE $4::uuid END,
              suspendido_en = CASE WHEN $2 THEN NULL ELSE now() END
        WHERE id = $1`,
      [id, activar, motivo || null, autor.id],
    ),
  );
  await registrar({
    usuarioId: autor.id,
    accion: activar ? "cuenta.activada" : "cuenta.desactivada",
    entidad: "usuario",
    entidadId: id,
    datos: activar ? { email: persona.email } : { email: persona.email, motivo },
  });
  refrescar();
  return { ok: true };
}

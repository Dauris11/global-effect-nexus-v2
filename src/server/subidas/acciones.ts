"use server";

import { randomUUID } from "node:crypto";

import { requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { esTipoSubida, extensionDe, FORMA_RUTA, TIPOS_SUBIDA } from "@/lib/subidas";
import { borrarSubidas, firmarSubida } from "@/lib/supabase/almacen";

/** Subidas por persona y hora. Una entrega con varios archivos y reintentos cabe de sobra; un bucle, no. */
const MAXIMO_POR_HORA = 60;

export type ResultadoPreparar =
  | { ok: true; ruta: string; url: string }
  | { ok: false; motivo: "formato" | "grande" | "limite" | "error" };

/**
 * Firma la ruta donde el navegador sube UN archivo. La ruta la elige el servidor (`<usuario>/<uuid>.<ext>`):
 * así la acción que lo consuma puede comprobar que el archivo es de quien lo manda, y nadie pisa ni adivina
 * el de otro. El tamaño y el tipo declarados solo sirven para negar la firma pronto; la acción consumidora
 * vuelve a mirar el archivo real.
 */
export async function prepararSubida(datos: {
  tipo: string;
  nombre: string;
  tamano: number;
}): Promise<ResultadoPreparar> {
  const usuario = await requerirUsuario();
  if (!esTipoSubida(datos.tipo)) return { ok: false, motivo: "formato" };

  // El video pesa: solo quien edita la portada puede llenar el bucket con él.
  if (datos.tipo === "portada" && !usuarioTienePermiso(usuario, "landing.administrar")) return { ok: false, motivo: "error" };

  const reglas = TIPOS_SUBIDA[datos.tipo];
  const extension = extensionDe(String(datos.nombre ?? ""));
  if (!(reglas.extensiones as readonly string[]).includes(extension)) return { ok: false, motivo: "formato" };
  if (!Number.isFinite(datos.tamano) || datos.tamano <= 0 || datos.tamano > reglas.maxMb * 1024 * 1024) {
    return { ok: false, motivo: "grande" };
  }

  const recientes = await consultarUna<{ n: string }>(
    `SELECT count(*)::text AS n FROM storage.objects
      WHERE bucket_id = 'subidas' AND name LIKE $1 AND created_at > now() - interval '1 hour'`,
    [`${usuario.id}/%`],
  );
  if (Number(recientes?.n ?? 0) >= MAXIMO_POR_HORA) return { ok: false, motivo: "limite" };

  const ruta = `${usuario.id}/${randomUUID()}.${extension}`;
  const url = await firmarSubida(ruta);
  if (!url) return { ok: false, motivo: "error" };
  return { ok: true, ruta, url };
}

/** Quitar un archivo del formulario antes de enviarlo: se borra ya, sin esperar al cron. Solo los propios. */
export async function descartarSubida(ruta: string): Promise<void> {
  const usuario = await requerirUsuario();
  if (typeof ruta !== "string" || !FORMA_RUTA.test(ruta) || !ruta.startsWith(`${usuario.id}/`)) return;
  await borrarSubidas([ruta]);
}

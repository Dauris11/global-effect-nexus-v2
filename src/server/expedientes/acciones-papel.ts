"use server";

import { requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import type { ExpedienteLeido } from "@/lib/expediente-papel";
import { usuarioTienePermiso } from "@/lib/rbac";
import { leerExpedienteEnPapel } from "@/server/ia/ocr-expediente";
import { leerArchivos } from "@/server/subidas/leer";

/**
 * Lectura de un expediente en papel para meterlo al portal. Como la vieja lectura de ficha escaneada,
 * **no guarda nada**: devuelve lo leído para que una persona lo revise en el formulario y
 * guarde con `crearExpediente` o `actualizarExpediente`, que validan como siempre.
 */
export type EstadoPapel =
  | { estado: "ok"; leido: ExpedienteLeido; duplicado: { id: string; nombre: string } | null }
  | { estado: "no_permitido" | "sin_archivo" | "tipo_no_admitido" | "demasiado_grande" | "sin_clave" | "ilegible" | "error" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function leerExpedienteEnPapelAction(datos: FormData): Promise<EstadoPapel> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "expedientes.escribir")) return { estado: "no_permitido" };

  // Subida directa (`CampoArchivo`) o `File` de los de antes: así un PDF grande ya no choca con el tope de
  // ~4,5 MB del cuerpo de la acción en Vercel.
  const leidos = await leerArchivos(datos, "documento", usuario.id);
  const archivos = leidos.archivos;

  if (leidos.invalido) return { estado: "error" };
  if (archivos.length === 0) return { estado: "sin_archivo" };

  // El id solo sirve para el rastro de `extraccion_ocr`; si no tiene forma de id, se ignora.
  const crudo = String(datos.get("estudiante_id") ?? "");
  const estudianteId = UUID.test(crudo) ? crudo : null;
  const r = await leerExpedienteEnPapel(archivos, usuario.id, estudianteId);

  // Si la lectura falla, los archivos se quedan en el bucket temporal: quien lee puede reintentar sin volver a
  // subirlos (y si se abandona, los barre el cron a las 24 h).
  if (r.estado !== "ok") return r;
  await leidos.soltar();

  // En el alta, antes de crear nada: ¿ese estudiante ya está en el portal? Primero por cédula
  // (sin guiones), después por el nombre exacto sin importar mayúsculas ni espacios.
  const duplicado = estudianteId
    ? null
    : await buscarDuplicado(r.leido.valores.cedula as string | null, r.leido.valores.nombre as string | null);

  return { estado: "ok", leido: r.leido, duplicado };
}

async function buscarDuplicado(cedula: string | null, nombre: string | null) {
  const digitos = cedula?.replace(/\D/g, "") ?? "";

  if (digitos.length >= 7) {
    const fila = await consultarUna<{ id: string; nombre: string }>(
      `SELECT id, nombre FROM estudiante WHERE regexp_replace(coalesce(cedula, ''), '\\D', '', 'g') = $1 LIMIT 1`,
      [digitos],
    );

    if (fila) return fila;
  }

  if (!nombre) return null;

  return consultarUna<{ id: string; nombre: string }>(
    `SELECT id, nombre FROM estudiante
      WHERE lower(regexp_replace(trim(nombre), '\\s+', ' ', 'g')) = lower(regexp_replace(trim($1), '\\s+', ' ', 'g'))
      LIMIT 1`,
    [nombre],
  );
}

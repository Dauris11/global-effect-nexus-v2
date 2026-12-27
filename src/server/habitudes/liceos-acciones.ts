"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { buscarMunicipio } from "@/lib/la-vega-geografia";
import { avisar } from "@/server/compartidos/avisar";

/**
 * Alta y edición de liceos desde `/habitudes/liceos`. Antes solo los creaba el script
 * `seed-habitudes.mjs`: la dirección no podía sumar un liceo nuevo a la red. Un liceo nunca se
 * borra (tiene visitas y horarios que apuntan a él): se desactiva y se puede reactivar.
 */

export type EstadoLiceo =
  | { estado: "inicial" }
  | { estado: "ok" }
  | { estado: "error"; codigo: "invalido" | "codigo_repetido" | "no_existe" | "error" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DISTRITO_POR_DEFECTO = "Distrito 06-04 La Vega Oeste";

function refrescar() {
  revalidatePath("/habitudes/liceos");
  revalidatePath("/habitudes/hoy");
  revalidatePath("/habitudes/evidencias");
}

export async function guardarLiceoAction(_previo: EstadoLiceo, datos: FormData): Promise<EstadoLiceo> {
  const usuario = await requerirPermiso("habitudes.supervisar");
  const campo = (nombre: string, max = 160) => String(datos.get(nombre) ?? "").trim().slice(0, max);

  const id = campo("id");
  const nombre = campo("nombre");
  // El municipio sale del catálogo de La Vega: con texto libre, el mapa no sabría dónde
  // ponerlo mientras no tenga coordenadas exactas.
  const municipio = buscarMunicipio(campo("municipio"))?.nombre;
  if ((id && !UUID.test(id)) || nombre.length < 3 || !municipio) return { estado: "error", codigo: "invalido" };

  const valores = [
    nombre,
    campo("codigo", 40) || null,
    campo("distrito_educativo") || DISTRITO_POR_DEFECTO,
    municipio,
    campo("direccion", 240) || null,
    campo("sector") || null,
    campo("director_nombre") || null,
    campo("telefono", 40) || null,
  ];

  try {
    const fila = id
      ? await consultarUna<{ id: string }>(
          `UPDATE public.habitudes_liceo
              SET nombre = $1, codigo = $2, distrito_educativo = $3, municipio = $4, direccion = $5,
                  sector = $6, director_nombre = $7, telefono = $8
            WHERE id = $9
           RETURNING id`,
          [...valores, id],
        )
      : await consultarUna<{ id: string }>(
          `INSERT INTO public.habitudes_liceo (nombre, codigo, distrito_educativo, municipio, direccion, sector, director_nombre, telefono)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id`,
          valores,
        );
    if (!fila) return { estado: "error", codigo: "no_existe" };

    await registrar({
      usuarioId: usuario.realId,
      accion: id ? "habitudes.liceo.editado" : "habitudes.liceo.creado",
      entidad: "habitudes_liceo",
      entidadId: fila.id,
      datos: { nombre, municipio },
    });
  } catch (err) {
    // `codigo` es UNIQUE: dos liceos con el mismo código del MINERD son un error de captura.
    if ((err as { code?: string }).code === "23505") return { estado: "error", codigo: "codigo_repetido" };
    console.error("[habitudes] Error al guardar liceo:", err);
    return { estado: "error", codigo: "error" };
  }

  refrescar();
  return { estado: "ok" };
}

/** Desactiva o reactiva un liceo. Desactivado sale del mapa, de los horarios y del «Hoy». */
export async function cambiarActivoLiceoAction(liceoId: string, activo: boolean): Promise<EstadoLiceo> {
  const usuario = await requerirPermiso("habitudes.supervisar");
  if (!UUID.test(liceoId)) return { estado: "error", codigo: "invalido" };

  const fila = await consultarUna<{ id: string }>(
    `UPDATE public.habitudes_liceo SET activo = $2 WHERE id = $1 RETURNING id`,
    [liceoId, activo],
  );
  if (!fila) return { estado: "error", codigo: "no_existe" };

  await registrar({
    usuarioId: usuario.realId,
    accion: activo ? "habitudes.liceo.reactivado" : "habitudes.liceo.desactivado",
    entidad: "habitudes_liceo",
    entidadId: liceoId,
  });
  refrescar();

  return { estado: "ok" };
}

/**
 * Quita a un profesor de un liceo (todas sus tandas). Sus bloques de horario en ese liceo se
 * desactivan con él: si no, el «Hoy» seguiría esperándolo en un liceo donde ya no da clases.
 */
export async function quitarProfesorLiceoAction(liceoId: string, profesorId: string): Promise<EstadoLiceo> {
  const usuario = await requerirPermiso("habitudes.supervisar");
  if (!UUID.test(liceoId) || !UUID.test(profesorId)) return { estado: "error", codigo: "invalido" };

  const quitadas = await consultar<{ id: string }>(
    `UPDATE public.habitudes_liceo_profesor SET activo = false
      WHERE liceo_id = $1 AND profesor_id = $2 AND activo
     RETURNING id`,
    [liceoId, profesorId],
  );
  if (quitadas.length === 0) return { estado: "error", codigo: "no_existe" };
  await consultar(
    `UPDATE public.habitudes_horario SET activo = false WHERE liceo_id = $1 AND profesor_id = $2 AND activo`,
    [liceoId, profesorId],
  );

  await registrar({
    usuarioId: usuario.realId,
    accion: "habitudes.liceo.profesor_quitado",
    entidad: "habitudes_liceo_profesor",
    datos: { liceoId, profesorId },
  });
  const liceo = await consultar<{ nombre: string }>(`SELECT nombre FROM public.habitudes_liceo WHERE id = $1`, [liceoId]);
  await avisar([profesorId], { clave: "liceoQuitado", valores: { liceo: liceo[0]?.nombre ?? "" }, tipo: "habitudes", enlace: "/inicio", excepto: usuario.id });
  refrescar();

  return { estado: "ok" };
}

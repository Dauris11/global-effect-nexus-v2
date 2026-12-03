"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { FAMILIA_FIJA, GENEROS } from "@/lib/expedientes";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { notificarUsuario } from "@/server/compartidos/notificaciones";

export type EstadoReclutamiento = {
  estado: "inicial" | "ok" | "no_permitido" | "no_encontrado" | "invalido" | "motivo_requerido" | "error";
  id?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const txt = (d: FormData, k: string, max = 2000): string | null => {
  const v = String(d.get(k) ?? "").trim();

  return v === "" ? null : v.slice(0, max);
};

const num = (d: FormData, k: string): number | null => {
  const v = String(d.get(k) ?? "").trim();

  if (v === "") return null;
  const n = Number(v);

  return Number.isFinite(n) ? Math.trunc(n) : null;
};

/**
 * El profesor de Habitudes (reclutador y docente en el liceo) registra o
 * completa la información recolectada durante su visita al estudiante: datos
 * personales, liceo donde le da clase, historia de vida, familia y situación
 * económica/vivienda. Queda en estado `reclutado` listo para el primer filtro
 * del Director de Habitudes.
 */
export async function guardarReclutadoHabitudesAction(
  _prev: EstadoReclutamiento,
  datos: FormData,
): Promise<EstadoReclutamiento> {
  const usuario = await requerirPermiso("expedientes.postular");
  const esDirector = usuarioTienePermiso(usuario, "habitudes.supervisar");

  const id = String(datos.get("id") ?? "").trim();
  const nombre = String(datos.get("nombre") ?? "").trim().slice(0, 160);
  const liceoId = String(datos.get("liceo_id") ?? "").trim();
  const genero = txt(datos, "genero", 30);

  if (!nombre) return { estado: "invalido" };
  if (id && !UUID.test(id)) return { estado: "no_encontrado" };
  if (!UUID.test(liceoId)) return { estado: "invalido" };
  if (genero && !(GENEROS as readonly string[]).includes(genero)) return { estado: "invalido" };

  const fechaRaw = txt(datos, "fecha_nacimiento", 20);
  const fechaNac = fechaRaw && /^\d{4}-\d{2}-\d{2}$/.test(fechaRaw) ? fechaRaw : null;

  let estudianteId = id;
  const esNuevo = !id;

  try {
    const r = await enTransaccion(async (c) => {
      const liceoRes = await c.query<{
        id: string;
        nombre: string;
        director_nombre: string | null;
        municipio: string | null;
        sector: string | null;
      }>(
        `SELECT id, nombre, director_nombre, municipio, sector
           FROM public.habitudes_liceo
          WHERE id = $1 AND activo = true`,
        [liceoId],
      );
      const liceo = liceoRes.rows[0];

      if (!liceo) return "no_encontrado" as const;

      if (esNuevo) {
        const ins = await c.query<{ id: string }>(
          `INSERT INTO public.estudiante (
             nombre, cedula, email, telefono, fecha_nacimiento, lugar_nacimiento,
             nacionalidad, genero, sexo_documento, religion, programa,
             donde_estudia, notas_adicionales,
             estado, liceo_id, centro_educativo, director_centro,
             facilitador_habitudes, breve_historia_habitudes, reclutado_por
           ) VALUES (
             $1, $2, $3, $4, $5::date, $6,
             COALESCE($7, 'Dominicana'), $8::genero, $9, $10, $11,
             $12, $13,
             'reclutado'::estado_estudiante, $14, $15, $16,
             $17, $18, $19
           )
           RETURNING id`,
          [
            nombre,
            txt(datos, "cedula", 40),
            txt(datos, "email", 160),
            txt(datos, "telefono", 40),
            fechaNac,
            txt(datos, "lugar_nacimiento", 120),
            txt(datos, "nacionalidad", 80),
            genero,
            txt(datos, "sexo_documento", 30),
            txt(datos, "religion", 80),
            txt(datos, "programa", 160),
            liceo.nombre,
            txt(datos, "notas_adicionales", 2000),
            liceo.id,
            liceo.nombre,
            liceo.director_nombre,
            usuario.nombre,
            txt(datos, "breve_historia_habitudes", 2000) ?? txt(datos, "historia_de_vida", 2000),
            usuario.id,
          ],
        );

        estudianteId = ins.rows[0].id;

        await c.query(
          `INSERT INTO public.estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, usuario_id, motivo, fecha_efectiva)
           VALUES ($1, NULL, 'reclutado'::estado_estudiante, $2, $3, $4::date)`,
          [estudianteId, usuario.id, `Reclutado en ${liceo.nombre}`, claveDia()],
        );
      } else {
        const cur = await c.query<{
          id: string;
          estado: string;
          reclutado_por: string | null;
          facilitador_habitudes: string | null;
          liceo_id: string | null;
        }>(
          `SELECT id, estado::text AS estado, reclutado_por::text AS reclutado_por, facilitador_habitudes, liceo_id::text AS liceo_id
             FROM public.estudiante WHERE id = $1 FOR UPDATE`,
          [estudianteId],
        );
        const actual = cur.rows[0];

        if (!actual) return "no_encontrado" as const;
        if (!["reclutado", "postulado"].includes(actual.estado)) return "no_permitido" as const;
        if (actual.estado === "postulado" && !esDirector) return "no_permitido" as const;

        if (!esDirector && actual.reclutado_por !== usuario.id && actual.facilitador_habitudes !== usuario.nombre) {
          const asignado = await c.query(
            `SELECT 1 FROM public.habitudes_liceo_profesor
              WHERE liceo_id = coalesce($1::uuid, $2::uuid) AND profesor_id = $3 AND activo = true`,
            [actual.liceo_id, liceo.id, usuario.id],
          );

          if (!asignado.rowCount) return "no_permitido" as const;
        }

        await c.query(
          `UPDATE public.estudiante
              SET nombre = $2,
                  cedula = $3,
                  email = $4,
                  telefono = $5,
                  fecha_nacimiento = $6::date,
                  lugar_nacimiento = $7,
                  nacionalidad = COALESCE($8, nacionalidad, 'Dominicana'),
                  genero = $9::genero,
                  sexo_documento = $10,
                  religion = $11,
                  programa = $12,
                  donde_estudia = $13,
                  notas_adicionales = $14,
                  liceo_id = $15,
                  centro_educativo = $16,
                  director_centro = coalesce($17, director_centro),
                  facilitador_habitudes = coalesce(facilitador_habitudes, $18),
                  breve_historia_habitudes = coalesce($19, breve_historia_habitudes),
                  reclutado_por = coalesce(reclutado_por, $20)
            WHERE id = $1`,
          [
            estudianteId,
            nombre,
            txt(datos, "cedula", 40),
            txt(datos, "email", 160),
            txt(datos, "telefono", 40),
            fechaNac,
            txt(datos, "lugar_nacimiento", 120),
            txt(datos, "nacionalidad", 80),
            genero,
            txt(datos, "sexo_documento", 30),
            txt(datos, "religion", 80),
            txt(datos, "programa", 160),
            liceo.nombre,
            txt(datos, "notas_adicionales", 2000),
            liceo.id,
            liceo.nombre,
            liceo.director_nombre,
            usuario.nombre,
            txt(datos, "breve_historia_habitudes", 2000) ?? txt(datos, "historia_de_vida", 2000),
            usuario.id,
          ],
        );
      }

      // Enlaza al estudiante al catálogo de alumnos del liceo en Habitudes.
      const grado = txt(datos, "grado", 40) ?? "5to Secundaria";
      const seccion = txt(datos, "seccion", 20) ?? "A";
      const yaLiceo = await c.query<{ id: string }>(
        `SELECT id FROM public.habitudes_liceo_estudiante WHERE estudiante_id = $1 AND activo = true LIMIT 1`,
        [estudianteId],
      );

      if (yaLiceo.rows[0]) {
        await c.query(
          `UPDATE public.habitudes_liceo_estudiante
              SET liceo_id = $2, grado = $3, seccion = $4
            WHERE id = $1`,
          [yaLiceo.rows[0].id, liceo.id, grado, seccion],
        );
      } else {
        await c.query(
          `INSERT INTO public.habitudes_liceo_estudiante (liceo_id, estudiante_id, grado, seccion, activo, registrado_por)
           VALUES ($1, $2, $3, $4, true, $5)`,
          [liceo.id, estudianteId, grado, seccion, usuario.id],
        );
      }

      // Tres perfiles del expediente: salud, vivienda y socioeconómico.
      await c.query(
        `INSERT INTO public.perfil_salud (
           estudiante_id, enfermedades, alergias,
           contacto_emergencia_nombre, contacto_emergencia_telefono
         ) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (estudiante_id) DO UPDATE SET
           enfermedades = EXCLUDED.enfermedades,
           alergias = EXCLUDED.alergias,
           contacto_emergencia_nombre = EXCLUDED.contacto_emergencia_nombre,
           contacto_emergencia_telefono = EXCLUDED.contacto_emergencia_telefono`,
        [
          estudianteId,
          txt(datos, "enfermedades", 1000),
          txt(datos, "alergias", 1000),
          txt(datos, "contacto_emergencia_nombre", 160),
          txt(datos, "contacto_emergencia_telefono", 40),
        ],
      );

      await c.query(
        `INSERT INTO public.perfil_vivienda (
           estudiante_id, con_quien_vive, por_que_vive_con_esa_persona,
           hermanos_cantidad, casa_propia, tipo_casa, bano_dentro,
           habitaciones, camas, quienes_duermen_cama, direccion,
           municipio, sector, comunidad, ciudad_residencia, pais_residencia
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         ON CONFLICT (estudiante_id) DO UPDATE SET
           con_quien_vive = EXCLUDED.con_quien_vive,
           por_que_vive_con_esa_persona = EXCLUDED.por_que_vive_con_esa_persona,
           hermanos_cantidad = EXCLUDED.hermanos_cantidad,
           casa_propia = EXCLUDED.casa_propia,
           tipo_casa = EXCLUDED.tipo_casa,
           bano_dentro = EXCLUDED.bano_dentro,
           habitaciones = EXCLUDED.habitaciones,
           camas = EXCLUDED.camas,
           quienes_duermen_cama = EXCLUDED.quienes_duermen_cama,
           direccion = EXCLUDED.direccion,
           municipio = coalesce(EXCLUDED.municipio, perfil_vivienda.municipio),
           sector = coalesce(EXCLUDED.sector, perfil_vivienda.sector),
           comunidad = EXCLUDED.comunidad,
           ciudad_residencia = EXCLUDED.ciudad_residencia,
           pais_residencia = coalesce(EXCLUDED.pais_residencia, perfil_vivienda.pais_residencia)`,
        [
          estudianteId,
          txt(datos, "con_quien_vive", 200),
          txt(datos, "por_que_vive_con_esa_persona", 500),
          num(datos, "hermanos_cantidad") ?? 0,
          txt(datos, "casa_propia", 30),
          txt(datos, "tipo_casa", 100),
          txt(datos, "bano_dentro", 20),
          num(datos, "habitaciones") ?? 0,
          num(datos, "camas") ?? 0,
          txt(datos, "quienes_duermen_cama", 300),
          txt(datos, "direccion", 300),
          txt(datos, "municipio", 120) ?? liceo.municipio ?? "Concepción de La Vega",
          txt(datos, "sector", 120) ?? liceo.sector,
          txt(datos, "comunidad", 120),
          txt(datos, "ciudad_residencia", 120),
          txt(datos, "pais_residencia", 80) ?? "República Dominicana",
        ],
      );

      await c.query(
        `INSERT INTO public.perfil_socioeconomico (
           estudiante_id, historia_de_vida, situacion_familiar,
           situacion_economica, motivo_beca, metas_academicas
         ) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (estudiante_id) DO UPDATE SET
           historia_de_vida = EXCLUDED.historia_de_vida,
           situacion_familiar = EXCLUDED.situacion_familiar,
           situacion_economica = EXCLUDED.situacion_economica,
           motivo_beca = EXCLUDED.motivo_beca,
           metas_academicas = EXCLUDED.metas_academicas`,
        [
          estudianteId,
          txt(datos, "historia_de_vida", 4000),
          txt(datos, "situacion_familiar", 2000),
          txt(datos, "situacion_economica", 2000),
          txt(datos, "motivo_beca", 1000),
          txt(datos, "metas_academicas", 1000),
        ],
      );

      await c.query(
        `DELETE FROM public.familiar WHERE estudiante_id = $1 AND parentesco = ANY($2::parentesco[])`,
        [estudianteId, FAMILIA_FIJA],
      );

      for (const parentesco of FAMILIA_FIJA) {
        const nomFam = txt(datos, `${parentesco}_nombre`, 160);

        if (!nomFam) continue;
        await c.query(
          `INSERT INTO public.familiar (estudiante_id, parentesco, nombre, edad, telefono, profesion)
           VALUES ($1, $2::parentesco, $3, $4, $5, $6)`,
          [
            estudianteId,
            parentesco,
            nomFam,
            num(datos, `${parentesco}_edad`),
            txt(datos, `${parentesco}_telefono`, 40),
            txt(datos, `${parentesco}_profesion`, 120),
          ],
        );
      }

      return "ok" as const;
    });

    if (r !== "ok") return { estado: r };

    if (esNuevo) {
      const directores = await consultar<{ id: string }>(
        `SELECT u.id
           FROM public.usuario u
           JOIN public.rol r ON r.id = u.rol_id
          WHERE u.activo AND r.nombre = 'dir_habitudes' AND u.id <> $1`,
        [usuario.id],
      );

      for (const d of directores) {
        await notificarUsuario({
          usuarioId: d.id,
          titulo: `Nuevo reclutado para primer filtro: ${nombre}`,
          mensaje: `${usuario.nombre} recolectó su ficha de vida, familia y economía.`,
          tipo: "solicitud",
          enlace: "/habitudes/reclutamiento",
        });
      }
    }

    await registrar({
      usuarioId: usuario.id,
      accion: esNuevo ? "habitudes.candidato_reclutado" : "habitudes.candidato_actualizado",
      entidad: "estudiante",
      entidadId: estudianteId,
      datos: { nombre, liceoId },
    });
  } catch (err) {
    console.error("[habitudes] Error al guardar candidato reclutado:", err);
    return { estado: "error" };
  }

  revalidatePath("/[locale]/habitudes/reclutamiento", "page");
  revalidatePath("/[locale]/habitudes/liceos", "page");
  revalidatePath("/[locale]/estudiantes/expedientes", "page");
  revalidatePath(`/[locale]/estudiantes/expedientes/${estudianteId}`, "page");

  return { estado: "ok", id: estudianteId };
}

/**
 * Primer filtro del Director de Habitudes (`habitudes.supervisar`):
 * - `aprobar`: pasa de `reclutado` a `postulado` y notifica a Administración.
 * - `rechazar`: pasa de `reclutado` a `retirado` con motivo obligatorio y notifica
 *   al profesor reclutador.
 */
export async function filtrarCandidatoHabitudesAction(
  _prev: EstadoReclutamiento,
  datos: FormData,
): Promise<EstadoReclutamiento> {
  const usuario = await requerirPermiso("habitudes.supervisar");
  const id = String(datos.get("estudiante_id") ?? "").trim();
  const decision = String(datos.get("decision") ?? "").trim();
  const motivo = String(datos.get("motivo") ?? "").trim().slice(0, 500);

  if (!UUID.test(id) || (decision !== "aprobar" && decision !== "rechazar")) {
    return { estado: "invalido" };
  }
  if (decision === "rechazar" && !motivo) return { estado: "motivo_requerido" };

  const nuevoEstado = decision === "aprobar" ? "postulado" : "retirado";

  try {
    const meta = await enTransaccion(async (c) => {
      const fila = await c.query<{ nombre: string; estado: string; reclutado_por: string | null }>(
        `SELECT nombre, estado::text AS estado, reclutado_por::text AS reclutado_por
           FROM public.estudiante WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const actual = fila.rows[0];

      if (!actual) return "no_encontrado" as const;
      if (actual.estado !== "reclutado") return "invalido" as const;

      await c.query(
        `UPDATE public.estudiante
            SET estado = $2::estado_estudiante,
                filtro_habitudes_por = $3,
                filtro_habitudes_en = now()
          WHERE id = $1`,
        [id, nuevoEstado, usuario.id],
      );

      await c.query(
        `INSERT INTO public.estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, usuario_id, motivo, fecha_efectiva)
         VALUES ($1, 'reclutado'::estado_estudiante, $2::estado_estudiante, $3, $4, $5::date)`,
        [id, nuevoEstado, usuario.id, motivo || "Aprobado en primer filtro de Habitudes", claveDia()],
      );

      return actual;
    });

    if (meta === "no_encontrado" || meta === "invalido") return { estado: meta };

    if (decision === "aprobar") {
      const admins = await consultar<{ id: string }>(
        `SELECT u.id FROM public.usuario u JOIN public.rol r ON r.id = u.rol_id
          WHERE u.activo AND r.nombre IN ('admin', 'owner')`,
      );

      for (const a of admins) {
        await notificarUsuario({
          usuarioId: a.id,
          titulo: `Postulado listo para validación: ${meta.nombre}`,
          mensaje: `${usuario.nombre} aprobó el primer filtro de Habitudes.`,
          tipo: "solicitud",
          enlace: `/estudiantes/expedientes/${id}`,
        });
      }
    } else if (meta.reclutado_por) {
      await notificarUsuario({
        usuarioId: meta.reclutado_por,
        titulo: `Candidato devuelto en primer filtro: ${meta.nombre}`,
        mensaje: motivo,
        tipo: "alerta",
        enlace: "/habitudes/reclutamiento",
      });
    }

    await registrar({
      usuarioId: usuario.id,
      accion: decision === "aprobar" ? "habitudes.filtro_aprobado" : "habitudes.filtro_rechazado",
      entidad: "estudiante",
      entidadId: id,
      datos: { nombre: meta.nombre, motivo: motivo || null },
    });
  } catch (err) {
    console.error("[habitudes] Error al filtrar candidato:", err);
    return { estado: "error" };
  }

  revalidatePath("/[locale]/habitudes/reclutamiento", "page");
  revalidatePath("/[locale]/estudiantes/expedientes", "page");
  revalidatePath(`/[locale]/estudiantes/expedientes/${id}`, "page");

  return { estado: "ok", id };
}

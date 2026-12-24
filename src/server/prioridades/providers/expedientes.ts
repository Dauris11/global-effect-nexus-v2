import { consultar } from "@/lib/db";

import type { ItemCrudo, Proveedor } from "../tipos";

/**
 * Expedientes: lo que está incompleto y los becados sin patrocinador. (Las altas por revisar viven
 * en el proveedor de solicitudes y la renovación de beca en `becas`; el riesgo académico queda pendiente.)
 */
export const proveedorExpedientes: Proveedor = {
  nombre: "expedientes",
  tipos: ["reclutado_por_filtrar", "expediente_incompleto", "becado_sin_patrocinador"],
  async getItems() {
    const [porFiltrar, incompletos, sinPatrocinador] = await Promise.all([
      consultar<{ id: string; nombre: string; creado: string; liceo: string | null }>(
        `SELECT id, nombre, created_at::text AS creado, centro_educativo AS liceo
           FROM estudiante
          WHERE estado = 'reclutado'
          ORDER BY created_at
          LIMIT 50`,
      ),
      consultar<{ id: string; nombre: string; creado: string; falta: string }>(
        `SELECT id, nombre, created_at::text AS creado,
                concat_ws(', ',
                  CASE WHEN universidad_id IS NULL THEN 'universidad' END,
                  CASE WHEN carrera_id IS NULL THEN 'carrera' END,
                  CASE WHEN usuario_id IS NULL THEN 'cuenta' END) AS falta
           FROM estudiante
          WHERE estado IN ('activo', 'postulado', 'academia_liderazgo')
            AND (universidad_id IS NULL OR carrera_id IS NULL OR usuario_id IS NULL)
          ORDER BY created_at
          LIMIT 50`,
      ),
      consultar<{ id: string; nombre: string; creado: string }>(
        `SELECT id, nombre, created_at::text AS creado
           FROM estudiante
          WHERE estado = 'activo' AND tipo = 'becado'
            AND NOT EXISTS (SELECT 1 FROM asignacion_beca a WHERE a.estudiante_id = estudiante.id AND a.estado = 'activo')
          ORDER BY created_at
          LIMIT 50`,
      ),
    ]);

    return [
      ...porFiltrar.map((f): ItemCrudo => ({
        id: `reclutado_por_filtrar:${f.id}`,
        tipo: "reclutado_por_filtrar",
        titulo: `Primer filtro de ${f.nombre}`,
        contexto: f.liceo ? `Reclutado en ${f.liceo}` : "Reclutado por Habitudes",
        modulo: "expedientes",
        href: `/estudiantes/expedientes/${f.id}`,
        creadoEn: new Date(f.creado),
        entidad: { tipo: "estudiante", id: f.id },
        accion: { label: "Revisar", kind: "link" },
      })),
      ...incompletos.map((f): ItemCrudo => ({
        id: `expediente_incompleto:${f.id}`,
        tipo: "expediente_incompleto",
        titulo: `Completar expediente de ${f.nombre}`,
        contexto: `Falta ${f.falta}`,
        modulo: "expedientes",
        href: `/estudiantes/expedientes/${f.id}`,
        creadoEn: new Date(f.creado),
        entidad: { tipo: "estudiante", id: f.id },
        accion: { label: "Completar", kind: "link" },
      })),
      ...sinPatrocinador.map((f): ItemCrudo => ({
        id: `becado_sin_patrocinador:${f.id}`,
        tipo: "becado_sin_patrocinador",
        titulo: `Asignar patrocinador a ${f.nombre}`,
        contexto: "Becado activo sin patrocinador",
        modulo: "expedientes",
        href: `/estudiantes/expedientes/${f.id}`,
        creadoEn: new Date(f.creado),
        entidad: { tipo: "estudiante", id: f.id },
        // Se asigna en panel desde Inicio con la misma acción del expediente (`asignarBeca`).
        accionRegistro: "estudiante.patrocinador",
        accion: { label: "Asignar patrocinador", kind: "panel" },
      })),
    ];
  },
};

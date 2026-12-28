import { SQL_LICEO_DE_ESTUDIANTE } from "@/server/habitudes/profesores";
import { consultar } from "@/lib/db";

import type { ItemCrudo, Proveedor } from "../tipos";

/**
 * Expedientes: lo que está incompleto y los becados sin patrocinador. (Las altas por revisar viven
 * en el proveedor de solicitudes y la renovación de beca en `becas`; el riesgo académico queda pendiente.)
 */
export const proveedorExpedientes: Proveedor = {
  nombre: "expedientes",
  tipos: ["reclutado_por_filtrar", "expediente_incompleto", "becado_sin_patrocinador", "papel_por_revisar", "registro_por_aprobar"],
  async getItems() {
    const [porFiltrar, incompletos, sinPatrocinador, papel, registros] = await Promise.all([
      consultar<{ id: string; nombre: string; creado: string; liceo: string | null }>(
        `SELECT e.id, e.nombre, e.created_at::text AS creado, coalesce((SELECT l.nombre FROM habitudes_liceo l WHERE l.id = ${SQL_LICEO_DE_ESTUDIANTE}), e.centro_educativo) AS liceo
           FROM estudiante e
          WHERE e.estado = 'reclutado'
          ORDER BY e.created_at
          LIMIT 50`,
      ),
      consultar<{ id: string; nombre: string; creado: string; falta: string }>(
        `SELECT id, nombre, created_at::text AS creado,
                concat_ws(', ',
                  CASE WHEN universidad_id IS NULL THEN 'universidad' END,
                  CASE WHEN carrera_id IS NULL THEN 'carrera' END,
                  CASE WHEN usuario_id IS NULL THEN 'cuenta' END) AS falta
           FROM estudiante
          -- Solo el activo: en el embudo todavía no tiene universidad ni cuenta, y pedírselas llenaba Inicio de avisos falsos.
          WHERE estado = 'activo'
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
      // Uno solo para toda la cola: con cien papeles por pasar, cien avisos taparían lo demás.
      consultar<{ n: number; creado: string }>(
        `SELECT count(*)::int AS n, min(creado_en)::text AS creado FROM expediente_borrador
          WHERE estado IN ('por_leer', 'por_revisar') HAVING count(*) > 0`,
      ),
      consultar<{ n: number; creado: string }>(
        `SELECT count(*)::int AS n, min(creado_en)::text AS creado FROM registro_solicitud WHERE estado = 'pendiente' HAVING count(*) > 0`,
      ),
    ]);

    return [
      ...registros.map((f): ItemCrudo => ({
        id: "registro_por_aprobar",
        tipo: "registro_por_aprobar",
        titulo: f.n === 1 ? "Aprobar 1 registro de estudiante" : `Aprobar ${f.n} registros de estudiantes`,
        contexto: "Sin acceso hasta que se aprueben",
        modulo: "expedientes",
        href: "/estudiantes/expedientes/registro",
        creadoEn: new Date(f.creado),
        accion: { label: "Aprobar", kind: "link" },
      })),
      ...papel.map((f): ItemCrudo => ({
        id: "papel_por_revisar",
        tipo: "papel_por_revisar",
        titulo: f.n === 1 ? "Revisar 1 expediente en papel" : `Revisar ${f.n} expedientes en papel`,
        contexto: "Subidos y sin confirmar",
        modulo: "expedientes",
        href: "/estudiantes/expedientes/papel",
        creadoEn: new Date(f.creado),
        accion: { label: "Revisar", kind: "link" },
      })),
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

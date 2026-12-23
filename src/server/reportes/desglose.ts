"use server";

import type { TipoEntidad } from "@/lib/acciones/entidades";
import { requerirUsuario } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { puedeVerReporte, seccionReporte, type ClaveReporte } from "@/lib/reportes";
import { estudiantesEnRiesgo } from "@/server/academico/riesgo";
import { listaExpedientes } from "@/server/expedientes/consultas";
import { textoIndice } from "@/lib/indice-academico";

/**
 * Drill-down de Reportes (ronda 4): al tocar una cifra, barra o porción, la LISTA de lo que cuenta, en un panel
 * lateral. Cada fila es una entidad del registro de acciones, así que su nombre abre la vista rápida con sus
 * acciones. Cada desglose exige el permiso de la sección de la que sale (`src/lib/reportes.ts`), el mismo que la
 * página: el panel no enseña nada que el reporte no contara ya. Solo becados ACTIVOS, como las cifras.
 */
export type ClaveDesglose =
  | "becados.universidad"
  | "becados.carrera"
  | "becados.riesgo"
  | "becados.prueba"
  | "becados.soloFundacion"
  | "becados.patrocinador"
  | "proyectos.estado"
  | "tareas.estado";

export type FilaDesglose = { tipo: TipoEntidad | null; id: string; nombre: string; detalle: string | null; estado: string | null };

const SECCION: Record<ClaveDesglose, ClaveReporte> = {
  "becados.universidad": "estudiantes",
  "becados.carrera": "estudiantes",
  "becados.riesgo": "estudiantes",
  "becados.prueba": "estudiantes",
  "becados.soloFundacion": "estudiantes",
  "becados.patrocinador": "patrocinadores",
  "proyectos.estado": "operaciones",
  "tareas.estado": "operaciones",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAXIMO = 200;

export async function desglose(clave: ClaveDesglose, valor = ""): Promise<FilaDesglose[] | null> {
  const usuario = await requerirUsuario();
  const seccion = SECCION[clave];

  if (!seccion || !puedeVerReporte(usuario, seccionReporte(seccion))) return null;
  const v = String(valor).slice(0, 200);

  switch (clave) {
    case "becados.universidad":
      // `''` = sin universidad (así lo cuenta `becadosPorUniversidad`).
      return consultar<FilaDesglose>(
        `SELECT 'estudiante' AS tipo, e.id, e.nombre, c.nombre AS detalle, e.estado::text AS estado
           FROM estudiante e LEFT JOIN universidad u ON u.id = e.universidad_id LEFT JOIN carrera c ON c.id = e.carrera_id
          WHERE e.tipo = 'becado' AND e.estado = 'activo' AND coalesce(u.siglas, nullif(e.universidad, ''), '') = $1
          ORDER BY e.nombre LIMIT ${MAXIMO}`,
        [v],
      );
    case "becados.carrera":
      return consultar<FilaDesglose>(
        `SELECT 'estudiante' AS tipo, e.id, e.nombre, u.siglas AS detalle, e.estado::text AS estado
           FROM estudiante e LEFT JOIN carrera c ON c.id = e.carrera_id LEFT JOIN universidad u ON u.id = e.universidad_id
          WHERE e.tipo = 'becado' AND e.estado = 'activo' AND coalesce(c.nombre, nullif(e.programa, ''), '') = $1
          ORDER BY e.nombre LIMIT ${MAXIMO}`,
        [v],
      );
    case "becados.riesgo":
      return (await estudiantesEnRiesgo()).map((e) => ({
        tipo: "estudiante" as const,
        id: e.id,
        nombre: e.nombre,
        detalle: [e.universidad, e.indice === null ? null : textoIndice(e.indice)].filter(Boolean).join(" · ") || null,
        estado: "en_riesgo",
      }));
    case "becados.prueba":
      return (await listaExpedientes({ situacion: "en_riesgo", porPagina: MAXIMO, pagina: 1 })).map((e) => ({
        tipo: "estudiante" as const,
        id: e.id,
        nombre: e.nombre,
        detalle: null,
        estado: "prueba_academica",
      }));
    case "becados.soloFundacion":
      return consultar<FilaDesglose>(
        `SELECT 'estudiante' AS tipo, e.id, e.nombre, u.siglas AS detalle, e.estado::text AS estado
           FROM estudiante e LEFT JOIN universidad u ON u.id = e.universidad_id
          WHERE e.tipo = 'becado' AND e.estado = 'activo'
            AND NOT EXISTS (SELECT 1 FROM asignacion_beca a WHERE a.estudiante_id = e.id AND a.estado = 'activo')
          ORDER BY e.nombre LIMIT ${MAXIMO}`,
      );
    case "becados.patrocinador":
      if (!UUID.test(v)) return [];

      return consultar<FilaDesglose>(
        `SELECT DISTINCT ON (e.nombre, e.id) 'estudiante' AS tipo, e.id, e.nombre, u.siglas AS detalle, e.estado::text AS estado
           FROM asignacion_beca a JOIN estudiante e ON e.id = a.estudiante_id AND e.tipo = 'becado' AND e.estado = 'activo'
           LEFT JOIN universidad u ON u.id = e.universidad_id
          WHERE a.estado = 'activo' AND a.patrocinador_id = $1
          ORDER BY e.nombre, e.id LIMIT ${MAXIMO}`,
        [v],
      );
    case "proyectos.estado":
      return consultar<FilaDesglose>(
        `SELECT 'proyecto' AS tipo, p.id, p.nombre, p.responsable AS detalle, p.estado::text AS estado
           FROM proyecto p WHERE p.estado::text = $1 ORDER BY p.fecha_fin NULLS LAST, p.nombre LIMIT ${MAXIMO}`,
        [v],
      );
    case "tareas.estado":
      // Las tareas no son entidad del registro: se listan sin vista rápida, con su proyecto al lado. Con la misma
      // visibilidad que el tablero (privadas solo para quien escribe o las lleva): el título es dato de trabajo.
      return consultar<FilaDesglose>(
        `SELECT NULL AS tipo, t.id, t.titulo AS nombre, p.nombre AS detalle, t.estado::text AS estado
           FROM tarea t LEFT JOIN proyecto p ON p.id = t.proyecto_id
          WHERE t.estado::text = $1
            AND ($2::boolean OR t.visibilidad = 'todos'
                 OR EXISTS (SELECT 1 FROM tarea_asignado ta WHERE ta.tarea_id = t.id AND ta.usuario_id = $3))
          ORDER BY t.fecha_limite NULLS LAST, t.titulo LIMIT ${MAXIMO}`,
        [v, usuarioTienePermiso(usuario, "operaciones.escribir"), usuario.id],
      );
  }
}

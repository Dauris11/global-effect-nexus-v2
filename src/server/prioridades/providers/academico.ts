import { consultar } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { eleccionesDeLaVentana } from "@/server/global360/prematricula-admin";
import { ventanaVigente } from "@/server/global360/consultas";

import { diaComoFecha, type ItemCrudo, type Proveedor } from "../tipos";

/**
 * Universidades cuyas reglas del índice nadie ha confirmado (20 dic 2026). Mientras `reglas_confirmadas` sea
 * falso, el índice de sus becados se calcula con valores supuestos o propuestos por Elly, y ese índice decide
 * observación y renovación de beca. Por eso es una alerta activa y no un aviso suelto: sale hasta que alguien con
 * permiso de catálogo revise el reglamento y marque «Reglas confirmadas».
 */
async function reglasSinConfirmar(usuarioId: string): Promise<ItemCrudo[]> {
  const pendientes = await consultar<{ id: string; siglas: string; becados: string }>(
    `SELECT u.id, u.siglas, (SELECT count(*) FROM estudiante e WHERE e.universidad_id = u.id)::text AS becados
       FROM universidad u
      WHERE u.activa AND NOT u.reglas_confirmadas
      ORDER BY 3 DESC, u.siglas`,
  );

  return pendientes.map((u) => ({
    id: `reglas_indice_sin_confirmar:${u.id}`,
    tipo: "reglas_indice_sin_confirmar",
    titulo: `Confirmar cómo calcula el índice ${u.siglas}`,
    contexto: Number(u.becados) > 0 ? `${u.becados} becados dependen de estas reglas` : "Sin becados todavía",
    modulo: "academico",
    href: `/academico/universidades/${u.id}`,
    responsableId: usuarioId,
    accion: { label: "Revisar", kind: "link" },
  }));
}

/** Clases de 360 que alguien cursa o cursará y no tienen quién las dé. Una sin inscritos no urge y no sale. */
async function clasesSinDocente(): Promise<ItemCrudo[]> {
  const filas = await consultar<{ id: string; nombre: string; n: number }>(
    `SELECT m.id, m.nombre, count(*)::int AS n
       FROM materia_360 m
       JOIN inscripcion_360 i ON i.materia_id = m.id AND i.estado IN ('prematriculada', 'cursando')
      WHERE m.activa AND m.docente_id IS NULL
      GROUP BY m.id, m.nombre
      ORDER BY n DESC, m.nombre`,
  );

  return filas.map((c) => ({
    id: `clase_sin_docente:${c.id}`,
    tipo: "clase_sin_docente",
    titulo: `Asignar docente a ${c.nombre}`,
    contexto: `${c.n} ${c.n === 1 ? "estudiante inscrito" : "estudiantes inscritos"}`,
    modulo: "academico",
    href: "/academico/global-effect-360/prematricula",
    bloquea: true,
    accion: { label: "Asignar docente", kind: "link" },
  }));
}

/** Con la prematrícula abierta, cuántos faltan por elegir: la misma cuenta que enseña su pantalla. */
async function prematriculaSinElegir(): Promise<ItemCrudo[]> {
  const ventana = await ventanaVigente();
  if (!ventana?.abierta) return [];

  const faltan = (await eleccionesDeLaVentana(ventana)).filter((e) => !e.eligio).length;
  if (faltan === 0) return [];

  return [
    {
      id: `prematricula_sin_elegir:${ventana.id}`,
      tipo: "prematricula_sin_elegir",
      titulo: `Recordar la prematrícula a ${faltan} ${faltan === 1 ? "estudiante" : "estudiantes"}`,
      contexto: `Sin elegir su clase de Global Effect 360 · ${ventana.periodo}, tanda ${ventana.ronda}`,
      modulo: "academico",
      href: "/academico/global-effect-360/prematricula",
      venceEn: diaComoFecha(ventana.cierra.slice(0, 10)),
      cantidad: faltan,
      accion: { label: "Ver quiénes faltan", kind: "link" },
    },
  ];
}

/**
 * Notas de la universidad del último cuatrimestre que terminó, una línea por universidad. `historial_calificacion`
 * guarda el cuatrimestre con el nombre del período («2026-III»), que es lo que se compara.
 */
async function calificacionesPorSubir(hoy: string): Promise<ItemCrudo[]> {
  const filas = await consultar<{ id: string; siglas: string; periodo_id: string; periodo: string; cerro: string; n: number }>(
    `WITH ultimo AS (
       SELECT id, nombre, fecha_fin FROM periodo
        WHERE tipo = 'cuatrimestre' AND NOT no_se_dara AND fecha_fin < $1::date
        ORDER BY fecha_fin DESC LIMIT 1
     )
     SELECT u.id, u.siglas, p.id AS periodo_id, p.nombre AS periodo, p.fecha_fin::text AS cerro, count(*)::int AS n
       FROM ultimo p
       JOIN estudiante e ON e.estado = 'activo' AND e.tipo = 'becado'
       JOIN universidad u ON u.id = e.universidad_id
      WHERE NOT EXISTS (SELECT 1 FROM historial_calificacion h WHERE h.estudiante_id = e.id AND h.cuatrimestre = p.nombre)
      GROUP BY u.id, u.siglas, p.id, p.nombre, p.fecha_fin
      ORDER BY n DESC, u.siglas`,
    [hoy],
  );

  return filas.map((u) => ({
    id: `calificaciones_por_subir:${u.id}:${u.periodo_id}`,
    tipo: "calificaciones_por_subir",
    titulo: `Subir las notas de ${u.siglas}`,
    contexto: `${u.n} ${u.n === 1 ? "becado" : "becados"} sin notas de ${u.periodo}`,
    modulo: "academico",
    href: `/academico/calificaciones?universidad=${u.id}`,
    creadoEn: diaComoFecha(u.cerro),
    cantidad: u.n,
    accion: { label: "Subir notas", kind: "link" },
  }));
}

/** Académico: cada aviso sale solo a quien puede abrir la pantalla donde se resuelve. */
export const proveedorAcademico: Proveedor = {
  nombre: "academico",
  tipos: ["reglas_indice_sin_confirmar", "clase_sin_docente", "prematricula_sin_elegir", "calificaciones_por_subir"],
  async getItems({ usuario, hoy }) {
    const administra = usuarioTienePermiso(usuario, "academico.escribir");

    return (
      await Promise.all([
        usuarioTienePermiso(usuario, "catalogo.escribir") ? reglasSinConfirmar(usuario.id) : [],
        administra ? clasesSinDocente() : [],
        administra ? prematriculaSinElegir() : [],
        usuarioTienePermiso(usuario, "expedientes.escribir") ? calificacionesPorSubir(hoy) : [],
      ])
    ).flat();
  },
};

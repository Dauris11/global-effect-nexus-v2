import { usuarioTienePermiso } from "@/lib/rbac";
import { esConvocado, reunionesEntre } from "@/server/bienestar/reunion-mensual";
import { consultar } from "@/lib/db";
import type { UsuarioSesion } from "@/lib/auth";
import { diaEnRD } from "@/lib/fechas";
import { clasesProyectadasDelEstudiante } from "@/server/calendario/consultas";
import { cuentasConSaldo } from "@/server/contabilidad/bancos/consultas";
import { ventanaVigente } from "@/server/global360/consultas";
import { eleccionesDeLaVentana } from "@/server/global360/prematricula-admin";

/** Lo que acompaña a la lista de prioridades en `/inicio`: agenda, proyectos, contexto, cifras y equipo. */

export type EventoAgenda = { id: string; titulo: string; fecha: string; hora: string | null; tipo: "reunion" | "reunion_mensual" | "evento" | "clase"; href?: string };
export type ProyectoLiderado = { id: string; nombre: string; progreso: number; estado: string };
export type PersonaDelEquipo = { id: string; nombre: string; rol: string; vencidas: number };
export type CifrasContables = { saldoBancos: number; porPagar7: number; ingresosMes: number };
export type PastillaContexto = { clave: "prematricula"; cierra: string; sinElegir: number };

const hoyYManana = () => {
  const hoy = diaEnRD();

  return [hoy, diaEnRD(new Date(Date.now() + 86_400_000))] as const;
};

/** Reuniones donde participo u organizo, eventos del calendario y mis clases si soy estudiante, de hoy y mañana (máx. 5). */
export async function agendaDeHoy(usuario: UsuarioSesion): Promise<EventoAgenda[]> {
  const [hoy, manana] = hoyYManana();
  const [reuniones, eventos, clases, mensuales, convocado] = await Promise.all([
    consultar<EventoAgenda>(
      `SELECT r.id, r.titulo, r.fecha::text AS fecha, to_char(r.hora_inicio, 'HH24:MI') AS hora, 'reunion' AS tipo
         FROM reunion r
        WHERE r.fecha BETWEEN $2::date AND $3::date
          AND r.estado NOT IN ('cancelada') AND r.tipo <> 'clase'
          AND (r.organizador_usuario_id = $1
               -- Al estudiante se le convoca por su expediente, no por su cuenta.
               OR EXISTS (SELECT 1 FROM reunion_participante p LEFT JOIN estudiante e ON e.id = p.estudiante_id
                           WHERE p.reunion_id = r.id AND coalesce(p.usuario_id, e.usuario_id) = $1))
        LIMIT 10`,
      [usuario.id, hoy, manana],
    ),
    consultar<EventoAgenda>(
      `SELECT e.id, e.titulo, e.fecha::text AS fecha, e.hora_inicio AS hora, 'evento' AS tipo
         FROM evento e
        WHERE e.fecha BETWEEN $1::date AND $2::date AND e.estado <> 'cancelado' AND e.tarea_id IS NULL
          AND (NOT $3::boolean OR e.audiencia IN ('todos', 'estudiantes'))
        LIMIT 10`,
      [hoy, manana, usuario.rol === "estudiante"],
    ),
    usuario.rol === "estudiante" ? clasesProyectadasDelEstudiante(usuario.id, hoy, manana) : [],
    reunionesEntre(hoy, manana),
    usuario.rol === "estudiante" ? esConvocado(usuario.id) : false,
  ]);
  const deClase = clases.map((c): EventoAgenda => ({ id: c.id, titulo: c.titulo, fecha: c.dia, hora: c.hora, tipo: "clase", href: c.href }));

  const destino = convocado ? () => "/portal/estudiante/servicio-mensual" : usuarioTienePermiso(usuario, "reuniones.pasar_lista") ? (mes: string) => `/calendario/reunion-mensual?mes=${mes}` : () => undefined;
  const mensual = mensuales.map((r): EventoAgenda => ({ id: r.mes, titulo: "Reunión mensual", fecha: r.fecha, hora: r.hora, tipo: "reunion_mensual", href: destino(r.mes) }));

  return [...reuniones, ...eventos, ...deClase, ...mensual]
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora ?? "99").localeCompare(b.hora ?? "99"))
    .slice(0, 5);
}

/** Solo los proyectos que LIDERO (responsable), con su avance. */
export async function proyectosQueLidero(userId: string): Promise<ProyectoLiderado[]> {
  return consultar<ProyectoLiderado>(
    `SELECT id, nombre, coalesce(progreso, 0)::int AS progreso, estado
       FROM proyecto WHERE responsable_id = $1 AND estado <> 'completado'
      ORDER BY fecha_fin NULLS LAST LIMIT 3`,
    [userId],
  );
}

/** Lo temporal de la Fundación: máximo 2 pastillas. Hoy, la ventana de prematrícula abierta, con la cuenta de su pantalla. */
export async function contextoInstitucional(): Promise<PastillaContexto[]> {
  try {
    const ventana = await ventanaVigente();
    if (!ventana?.abierta) return [];

    const elecciones = await eleccionesDeLaVentana(ventana.periodo_id);

    return [{ clave: "prematricula", cierra: ventana.cierra.slice(0, 10), sinElegir: elecciones.filter((e) => !e.eligio).length }];
  } catch (e) {
    console.error("[inicio] no se pudo leer la prematrícula", e);
    return [];
  }
}

/** Tres cifras de contabilidad (y nada más): saldo en bancos, por pagar a 7 días e ingresos del mes. */
export async function cifrasContables(): Promise<CifrasContables> {
  const hoy = diaEnRD();
  const [cuentas, otras] = await Promise.all([
    cuentasConSaldo(),
    consultar<{ por_pagar: string; ingresos: string }>(
      `SELECT coalesce((SELECT sum(CASE moneda WHEN 'DOP' THEN saldo ELSE saldo * contabilidad.tasa_referencia($1::date) END)
                          FROM contabilidad.cuenta_por_pagar
                         WHERE estado IN ('pendiente', 'programada', 'pagada_parcial') AND saldo > 0
                           AND fecha_vencimiento <= $1::date + 7), 0)::text AS por_pagar,
              -- Del mayor, como la gráfica mensual: el dinero entra por banco y caja, no solo por recibos
              -- (con recibos salía RD$0 y la gráfica RD$500,100 el mismo mes).
              coalesce((SELECT sum(al.haber - al.debe)
                          FROM contabilidad.asiento a
                          JOIN contabilidad.asiento_linea al ON al.asiento_id = a.id
                          JOIN contabilidad.cuenta_contable c ON c.id = al.cuenta_id
                         WHERE NOT a.anulado AND c.tipo = 'ingreso'
                           AND a.fecha >= date_trunc('month', $1::date)
                           AND a.fecha < date_trunc('month', $1::date) + interval '1 month'), 0)::text AS ingresos`,
      [hoy],
    ),
  ]);

  return {
    saldoBancos: cuentas.filter((c) => c.estado === "activa").reduce((t, c) => t + Number(c.saldo_dop ?? 0), 0),
    porPagar7: Number(otras[0]?.por_pagar ?? 0),
    ingresosMes: Number(otras[0]?.ingresos ?? 0),
  };
}

/** Pestaña «Equipo» (dirección): el personal activo ordenado por cuántas tareas vencidas tiene. */
export async function equipoConVencidas(): Promise<PersonaDelEquipo[]> {
  return consultar<PersonaDelEquipo>(
    `SELECT u.id, u.nombre, r.nombre AS rol,
            count(t.id) FILTER (WHERE t.estado NOT IN ('completada', 'cancelada')
                                  AND t.fecha_limite < (now() AT TIME ZONE 'America/Santo_Domingo')::date)::int AS vencidas
       FROM usuario u
       JOIN rol r ON r.id = u.rol_id
       LEFT JOIN tarea_asignado ta ON ta.usuario_id = u.id
       LEFT JOIN tarea t ON t.id = ta.tarea_id
      WHERE u.activo AND r.nombre NOT IN ('estudiante', 'owner', 'developer') AND u.nombre NOT ILIKE 'Sistema%'
      GROUP BY u.id, u.nombre, r.nombre
      ORDER BY vencidas DESC, u.nombre`,
  );
}

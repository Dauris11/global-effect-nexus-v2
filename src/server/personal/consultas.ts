import { ESTADOS_ABIERTOS } from "@/lib/solicitudes";
import { consultar, consultarUna } from "@/lib/db";
import { identidadesPorCorreo } from "@/lib/supabase/admin";
import { fotoDeUsuario } from "@/server/personas/foto";
import { parametros } from "@/server/parametros/consultas";

/**
 * El equipo: quién tiene cuenta, con qué rol y si la usa.
 *
 * Cruza dos fuentes porque el dato está repartido: `usuario` sabe el rol y si la
 * cuenta está activa, y Supabase Auth sabe cuándo entró por última vez. Lo
 * segundo es lo que dice si una invitación llegó a usarse alguna vez, y no está
 * en nuestra base.
 */

export type TipoCuenta = "interno" | "becado" | "externo";

/**
 * Estado de la cuenta tal como lo ve Configuración › Usuarios. Solo `suspendido` está guardado
 * (`activo = false`); `sin_estrenar` y `sin_uso` se derivan del último acceso y de la última acción.
 */
export type EstadoCuentaUsuario = "activo" | "suspendido" | "sin_estrenar" | "sin_uso";

export type PersonaDelEquipo = {
  id: string;
  email: string;
  nombre: string;
  rol: string;
  idioma: "es" | "en";
  descripcion: string | null;
  activo: boolean;
  /** `false` cuando nadie ha enlazado la cuenta con una identidad de acceso. */
  puede_entrar: boolean;
  tareas_abiertas: number;
  /** Cosas abiertas a su cargo: tareas por hacer + solicitudes que tiene tomadas. */
  prioridades_abiertas: number;
  /** Clases de 360 activas, liceos y artículos a su nombre: no se mueven solos si la cuenta se suspende. */
  clases_360: number;
  liceos: number;
  articulos: number;
  /** ISO, o `null` si nunca ha entrado. Viene de Supabase Auth. */
  ultimo_acceso: string | null;
  /** Lo más reciente entre el último inicio de sesión y su última acción registrada en `audit_log`. */
  ultima_actividad: string | null;
  /** Personal de la Fundación, estudiante becado o estudiante externo de 360. */
  tipo: TipoCuenta;
  /** Ruta del bucket de avatares (no URL). */
  foto: string | null;
  suspendido_motivo: string | null;
  suspendido_por: string | null;
  suspendido_en: string | null;
  estado_cuenta: EstadoCuentaUsuario;
};

/**
 * El developer es del equipo técnico, no de la Fundación: sale de las listas y de los conteos salvo que se pida
 * (filtro «Equipo de la fundación» apagado, solo para quien tenga `tecnico.dev_panel`; el llamador decide).
 * `incluirEstudiantes`: Configuración › Usuarios gestiona a TODOS (becados y externos incluidos); los reportes de
 * personal siguen contando solo al equipo.
 */
export type OpcionesEquipo = { incluirDesarrolladores?: boolean; incluirEstudiantes?: boolean };

export type CifrasEquipo = {
  total: number;
  activas: number;
  inactivas: number;
  sin_entrar: number;
};

const DIA_MS = 86_400_000;

/** El estado visible de una cuenta. `ahora` se inyecta para poder probarlo sin reloj. */
export function estadoDeCuenta(
  p: { activo: boolean; ultima_actividad: string | null },
  diasSinUso: number,
  ahora = Date.now(),
): EstadoCuentaUsuario {
  if (!p.activo) return "suspendido";
  if (!p.ultima_actividad) return "sin_estrenar";

  return ahora - new Date(p.ultima_actividad).getTime() > diasSinUso * DIA_MS ? "sin_uso" : "activo";
}

/**
 * Las personas con cuenta, con su carga de trabajo.
 *
 * Sin `incluirEstudiantes` se excluye el rol `estudiante` (los reportes del equipo). La última actividad cruza
 * Supabase Auth con `audit_log` porque `last_sign_in_at` solo cambia al iniciar sesión de nuevo, no al refrescar
 * el token: quien entra a diario con la sesión abierta parecería «sin uso».
 */
export async function equipo(opciones: OpcionesEquipo = {}): Promise<PersonaDelEquipo[]> {
  type Fila = Omit<PersonaDelEquipo, "ultimo_acceso" | "ultima_actividad" | "estado_cuenta"> & {
    ultima_accion: string | null;
  };
  const filas = await consultar<Fila>(
    `SELECT u.id,
            u.email::text AS email,
            u.nombre,
            u.idioma,
            u.descripcion,
            u.activo,
            (u.auth_user_id IS NOT NULL) AS puede_entrar,
            ${fotoDeUsuario("u")} AS foto,
            CASE WHEN r.nombre <> 'estudiante' THEN 'interno'
                 WHEN e.tipo::text = 'externo' THEN 'externo'
                 ELSE 'becado' END AS tipo,
            u.suspendido_motivo,
            sp.nombre AS suspendido_por,
            u.suspendido_en::text AS suspendido_en,
            (SELECT max(a.created_at)::text FROM audit_log a WHERE a.usuario_id = u.id) AS ultima_accion,
            r.nombre AS rol,
            (SELECT count(*)::int
               FROM tarea_asignado ta
               JOIN tarea t ON t.id = ta.tarea_id
              WHERE ta.usuario_id = u.id
                AND t.estado IN ('por_hacer', 'en_progreso', 'en_revision')) AS tareas_abiertas,
            ((SELECT count(*)::int
                FROM tarea_asignado ta
                JOIN tarea t ON t.id = ta.tarea_id
               WHERE ta.usuario_id = u.id
                 AND t.estado IN ('por_hacer', 'en_progreso', 'en_revision'))
             + (SELECT count(*)::int FROM solicitud s
                 WHERE s.responsable_id = u.id
                   AND s.estado::text = ANY($3::text[]))) AS prioridades_abiertas,
            (SELECT count(*)::int FROM materia_360 m WHERE m.docente_id = u.id AND m.activa) AS clases_360,
            (SELECT count(*)::int FROM habitudes_liceo_profesor lp JOIN habitudes_liceo l ON l.id = lp.liceo_id AND l.activo
              WHERE lp.profesor_id = u.id AND lp.activo) AS liceos,
            (SELECT count(*)::int FROM inventario_activo ia WHERE ia.responsable_id = u.id) AS articulos
       FROM usuario u
       JOIN rol r ON r.id = u.rol_id
       LEFT JOIN estudiante e ON e.usuario_id = u.id
       LEFT JOIN usuario sp ON sp.id = u.suspendido_por
      WHERE ($2::boolean OR r.nombre <> 'estudiante')
        AND ($1::boolean OR r.nombre <> 'developer')
      ORDER BY u.activo DESC, r.nombre, u.nombre`,
    [opciones.incluirDesarrolladores === true, opciones.incluirEstudiantes === true, ESTADOS_ABIERTOS],
  );

  const [identidades, valores] = await Promise.all([identidadesPorCorreo(), parametros()]);
  const diasSinUso = Number(valores["usuarios.dias_sin_uso"]) || 30;

  return filas.map(({ ultima_accion, ...fila }) => {
    const ultimoAcceso = identidades.get(fila.email.toLowerCase())?.last_sign_in_at ?? null;
    const candidatas = [ultimoAcceso, ultima_accion].filter((f): f is string => Boolean(f));
    const ultimaActividad = candidatas.length
      ? new Date(Math.max(...candidatas.map((f) => new Date(f).getTime()))).toISOString()
      : null;

    return {
      ...fila,
      ultimo_acceso: ultimoAcceso,
      ultima_actividad: ultimaActividad,
      estado_cuenta: estadoDeCuenta({ activo: fila.activo, ultima_actividad: ultimaActividad }, diasSinUso),
    };
  });
}

/** Las cuatro cifras de cabecera, del mismo conjunto que la lista. */
export async function cifrasEquipo(opciones: OpcionesEquipo = {}): Promise<CifrasEquipo> {
  const fila = await consultarUna<Omit<CifrasEquipo, "sin_entrar">>(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE u.activo)::int AS activas,
            count(*) FILTER (WHERE NOT u.activo)::int AS inactivas
       FROM usuario u
       JOIN rol r ON r.id = u.rol_id
      WHERE r.nombre <> 'estudiante'
        AND ($1::boolean OR r.nombre <> 'developer')`,
    [opciones.incluirDesarrolladores === true],
  );

  // "Sin primer acceso" sale de Auth, así que se cuenta sobre la lista ya
  // cruzada en vez de con una segunda consulta a la base.
  const lista = await equipo(opciones);

  return {
    ...(fila ?? { total: 0, activas: 0, inactivas: 0 }),
    sin_entrar: lista.filter((p) => p.ultimo_acceso === null).length,
  };
}

/** Los roles que se pueden asignar, con cuánta gente hay en cada uno. */
export async function repartoPorRol(
  opciones: OpcionesEquipo = {},
): Promise<{ rol: string; total: number }[]> {
  return consultar<{ rol: string; total: number }>(
    `SELECT r.nombre AS rol,
            count(u.id) FILTER (WHERE u.activo)::int AS total
       FROM rol r
       LEFT JOIN usuario u ON u.rol_id = r.id
      WHERE r.nombre <> 'estudiante'
        AND ($1::boolean OR r.nombre <> 'developer')
      GROUP BY r.nombre
      ORDER BY r.nombre`,
    [opciones.incluirDesarrolladores === true],
  );
}

export type UsuarioRecuperacion = {
  id: string;
  nombre: string;
  email: string;
  rol: string;
};

/**
 * Cuentas activas con identidad de acceso (personal y estudiantes), usadas en
 * Configuración para enviar enlaces de recuperación de contraseña.
 */
export async function usuariosParaRecuperacion(
  incluirDesarrolladores = false,
): Promise<UsuarioRecuperacion[]> {
  return consultar<UsuarioRecuperacion>(
    `SELECT u.id, u.nombre, u.email::text AS email, r.nombre AS rol
       FROM public.usuario u
       JOIN public.rol r ON r.id = u.rol_id
      WHERE u.activo
        AND u.auth_user_id IS NOT NULL
        AND ($1::boolean OR r.nombre <> 'developer')
      ORDER BY u.nombre ASC`,
    [incluirDesarrolladores],
  );
}

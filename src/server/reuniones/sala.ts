import type { PoolClient } from "pg";

import { consultar, consultarUna } from "@/lib/db";
import { usuarioTienePermiso, type UsuarioConPermisos } from "@/lib/rbac";
import type { OrigenClase } from "@/lib/clases";
import { DIAS_GRABACION, type TipoGrabacion } from "@/lib/reuniones";
import { asistenciaAClase } from "./clase-en-linea";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ReunionSala = {
  id: string;
  folio: number;
  titulo: string;
  tipo: string;
  modalidad: string;
  plataforma: string | null;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  estado: string;
  agenda: string | null;
  conclusiones_o_minuta: string | null;
  minuta_borrador: string | null;
  organizador_usuario_id: string;
  organizador_nombre: string;
  notas_activas: boolean;
  clase_origen: OrigenClase | null;
  clase_id: string | null;
  /** Dirige: quien la organiza o la gestiona (ver `reunionDeSala`). Es quien pasa lista, escribe el acta, la mueve, la termina o la cancela. */
  dirige: boolean;
  /** Puede compartir el enlace y admitir a quien espera: quien dirige y, en una reunión, el personal convocado. */
  admite: boolean;
  /** Dirige y además tiene `reuniones.grabar` / `reuniones.notas` (con `ia.usar`). */
  graba: boolean;
  notas: boolean;
};

/**
 * La puerta de todo lo de una reunión: la devuelve solo a quien la organiza, está convocado (también el estudiante
 * por su cuenta) o gestiona las de toda la Fundación. `null` = para esta persona no existe.
 *
 * `reuniones.gestionar` da el mando, no la vista: alcanza a las reuniones que la persona ya ve, o sea a todas con
 * `reuniones.ver_todas` (0222) y, sin él, solo a aquellas donde está convocada. Toda acción que cambie una reunión
 * pregunta aquí por `dirige`, para que la regla sea una sola.
 */
export async function reunionDeSala(id: string, usuario: UsuarioConPermisos & { id: string }): Promise<ReunionSala | null> {
  if (!UUID.test(id)) return null;
  const gestiona = usuarioTienePermiso(usuario, "reuniones.gestionar");
  const gestionaTodas = gestiona && usuarioTienePermiso(usuario, "reuniones.ver_todas");

  const reunion = await consultarUna<Omit<ReunionSala, "graba" | "notas" | "admite">>(
    `SELECT r.id, r.folio, r.titulo, r.tipo, r.modalidad, r.plataforma, to_char(r.fecha, 'YYYY-MM-DD') AS fecha,
            to_char(r.hora_inicio, 'HH24:MI') AS hora_inicio, to_char(r.hora_fin, 'HH24:MI') AS hora_fin,
            r.estado, r.agenda, r.conclusiones_o_minuta, r.minuta_borrador, r.organizador_usuario_id,
            uo.nombre AS organizador_nombre, r.clase_origen, r.clase_id, r.notas_desde IS NOT NULL AS notas_activas,
            ($3::boolean OR r.organizador_usuario_id = $2 OR ($4::boolean AND c.convocado)) AS dirige
       FROM reunion r
       JOIN usuario uo ON uo.id = r.organizador_usuario_id
       CROSS JOIN LATERAL (
         SELECT EXISTS (
           SELECT 1 FROM reunion_participante rp
             LEFT JOIN estudiante e ON e.id = rp.estudiante_id
            WHERE rp.reunion_id = r.id AND coalesce(rp.usuario_id, e.usuario_id) = $2
         ) AS convocado
       ) c
      WHERE r.id = $1 AND ($3::boolean OR r.organizador_usuario_id = $2 OR c.convocado)`,
    [id, usuario.id, gestionaTodas, gestiona],
  );

  return (
    reunion && {
      ...reunion,
      admite: reunion.dirige || (reunion.tipo !== "clase" && usuario.rol !== "estudiante"),
      graba: reunion.dirige && usuarioTienePermiso(usuario, "reuniones.grabar"),
      notas: reunion.dirige && usuarioTienePermiso(usuario, "reuniones.notas") && usuarioTienePermiso(usuario, "ia.usar"),
    }
  );
}

/** ¿Se puede entrar ahora? Una clase, solo mientras el docente la tiene abierta; una reunión, mientras no se cancele. */
export const salaAbierta = (r: Pick<ReunionSala, "plataforma" | "estado" | "tipo">) => r.plataforma === "nativa" && (r.tipo === "clase" ? r.estado === "en_curso" : r.estado !== "cancelada");

/** Entrar a la llamada es más estrecho que verla: solo organizador y convocados, igual que el canal (`puede_entrar_sala`). */
export async function puedeEntrar(reunionId: string, usuarioId: string): Promise<boolean> {
  return Boolean(
    await consultarUna(
      `SELECT 1 FROM reunion r
        WHERE r.id = $1 AND (r.organizador_usuario_id = $2 OR EXISTS (
          SELECT 1 FROM reunion_participante rp LEFT JOIN estudiante e ON e.id = rp.estudiante_id
           WHERE rp.reunion_id = r.id AND coalesce(rp.usuario_id, e.usuario_id) = $2))`,
      [reunionId, usuarioId],
    ),
  );
}

export type FilaAsistencia = {
  id: string;
  usuario_id: string | null;
  nombre: string;
  rol_en_reunion: string;
  asistencia: string;
  asistencia_manual: boolean;
  /** Horas de la Fundación, `HH:MM`. */
  entro: string | null;
  salio: string | null;
  minutos: number;
  dentro: boolean;
};

/** La lista: convocados con lo que marcó la sala. `dentro` = latió hace menos de 90 s y no ha salido. */
export async function asistenciaDeReunion(reunionId: string): Promise<FilaAsistencia[]> {
  return consultar<FilaAsistencia>(
    `SELECT rp.id, coalesce(rp.usuario_id, e.usuario_id) AS usuario_id, coalesce(u.nombre, e.nombre, '') AS nombre,
            rp.rol_en_reunion, rp.asistencia, rp.asistencia_manual,
            -- Recién entrado aún no suma minutos y no sale en la vista: su hora se lee de la entrada.
            to_char(coalesce(p.entro_en, (
              SELECT min(en.entro_en) FROM reunion_entrada en
               WHERE en.reunion_id = rp.reunion_id AND en.usuario_id = coalesce(rp.usuario_id, e.usuario_id)
                 AND en.salio_en IS NULL AND en.ultimo_latido > now() - interval '90 seconds'
            )) AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS entro,
            to_char(p.salio_en AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS salio,
            round(coalesce(p.segundos, 0) / 60.0)::int AS minutos,
            EXISTS (
              SELECT 1 FROM reunion_entrada en
               WHERE en.reunion_id = rp.reunion_id AND en.usuario_id = coalesce(rp.usuario_id, e.usuario_id)
                 AND en.salio_en IS NULL AND en.ultimo_latido > now() - interval '90 seconds'
            ) AS dentro
       FROM reunion_participante rp
       LEFT JOIN estudiante e ON e.id = rp.estudiante_id
       LEFT JOIN usuario u ON u.id = rp.usuario_id
       LEFT JOIN v_reunion_presencia p ON p.reunion_id = rp.reunion_id AND p.usuario_id = coalesce(rp.usuario_id, e.usuario_id)
      WHERE rp.reunion_id = $1
      ORDER BY (rp.rol_en_reunion = 'anfitrion') DESC, nombre`,
    [reunionId],
  );
}

/**
 * Marca «asistió» a quien ya estuvo bastante: 5 minutos, o un tercio de la reunión si es más corta. Así entrar y
 * salir por error no cuenta. No toca lo que alguien marcó a mano ni lo justificado.
 */
export const SQL_MARCAR_ASISTENCIA = `
  UPDATE reunion_participante rp
     SET asistencia = 'asistio'
    FROM reunion r, v_reunion_presencia p
   WHERE rp.reunion_id = $1 AND r.id = rp.reunion_id AND p.reunion_id = rp.reunion_id
     AND p.usuario_id = coalesce(rp.usuario_id, (SELECT e.usuario_id FROM estudiante e WHERE e.id = rp.estudiante_id))
     AND NOT rp.asistencia_manual AND rp.asistencia IN ('pendiente', 'confirmada', 'ausente')
     AND p.segundos >= least(300, extract(epoch FROM r.hora_fin - r.hora_inicio) / 3)`;

/**
 * Al terminar una reunión virtual de la sala nativa, quien no llegó queda ausente. Solo ahí: en una híbrida puede
 * estar en el salón, y en Meet o Zoom el portal no sabe quién entró.
 */
export async function cerrarAsistencia(cliente: PoolClient, reunionId: string): Promise<void> {
  await cliente.query(
    `UPDATE reunion_entrada SET salio_en = ultimo_latido
      WHERE reunion_id = $1 AND salio_en IS NULL AND ultimo_latido < now() - interval '90 seconds'`,
    [reunionId],
  );
  await cliente.query(SQL_MARCAR_ASISTENCIA, [reunionId]);
  await cliente.query(
    `UPDATE reunion_participante rp SET asistencia = 'ausente'
       FROM reunion r
      WHERE r.id = rp.reunion_id AND r.id = $1 AND r.plataforma = 'nativa' AND r.modalidad = 'virtual'
        AND NOT rp.asistencia_manual AND rp.asistencia IN ('pendiente', 'confirmada')
        AND EXISTS (SELECT 1 FROM reunion_entrada en WHERE en.reunion_id = r.id)`,
    [reunionId],
  );
  await asistenciaAClase(cliente, reunionId);
}

export type FraseReunion = {
  id: string;
  nombre: string;
  hora: string;
  texto: string;
  /** Día en que se borra sola, `YYYY-MM-DD`. */
  caduca: string;
};

export async function transcripcionDeReunion(reunionId: string): Promise<FraseReunion[]> {
  return consultar<FraseReunion>(
    `SELECT t.id::text AS id, coalesce(u.nombre, i.nombre) AS nombre, to_char(t.dicho_en AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS hora, t.texto,
            to_char((t.dicho_en + make_interval(days => $2)) AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS caduca
       FROM reunion_transcripcion t LEFT JOIN usuario u ON u.id = t.usuario_id LEFT JOIN reunion_invitado i ON i.id = t.invitado_id
      WHERE t.reunion_id = $1 AND t.dicho_en > now() - make_interval(days => $2)
      ORDER BY t.dicho_en, t.id LIMIT 5000`,
    [reunionId, DIAS_GRABACION],
  );
}

export type GrabacionReunion = {
  id: string;
  tipo: TipoGrabacion;
  mime: string;
  partes: number;
  mb: number;
  minutos: number;
  hora: string;
  grabo: string;
  /** Día en que se borra sola, `YYYY-MM-DD`. */
  caduca: string;
};

export async function grabacionesDeReunion(reunionId: string): Promise<GrabacionReunion[]> {
  return consultar<GrabacionReunion>(
    `SELECT g.id, g.tipo, g.mime, g.partes, round(g.bytes / 1e6, 1)::float8 AS mb, ceil(g.partes / 3.0)::int AS minutos,
            to_char(g.iniciada_en AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS hora, u.nombre AS grabo,
            to_char((g.iniciada_en + make_interval(days => $2)) AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS caduca
       FROM reunion_grabacion g JOIN usuario u ON u.id = g.grabo_id
      WHERE g.reunion_id = $1 AND g.borrada_en IS NULL AND g.partes > 0
        AND g.iniciada_en > now() - make_interval(days => $2)
      ORDER BY g.iniciada_en`,
    [reunionId, DIAS_GRABACION],
  );
}

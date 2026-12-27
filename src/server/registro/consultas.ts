import { consultar, consultarUna } from "@/lib/db";
import { llevaCuenta } from "@/lib/expedientes";
import { TOKEN_REGISTRO } from "@/lib/registro-grupo";

/** Registro de estudiantes por grupo (0245): lecturas. Quien llama ya comprobó el permiso o es la propia persona. */

export type EnlaceGrupo = { grupo: number; token: string; situacion: "academia_liderazgo" | "activo"; activo: boolean };

export async function enlacesDeRegistro(): Promise<EnlaceGrupo[]> {
  return consultar<EnlaceGrupo>(`SELECT grupo, token, situacion::text AS situacion, activo FROM registro_enlace WHERE activo ORDER BY grupo DESC`);
}

export async function grupoDelEnlace(token: string): Promise<number | null> {
  if (!TOKEN_REGISTRO.test(token)) return null;

  return (await consultarUna<{ grupo: number }>(`SELECT grupo FROM registro_enlace WHERE token = $1 AND activo`, [token]))?.grupo ?? null;
}

export type SolicitudPropia = { estado: "pendiente" | "aprobada" | "rechazada"; nombre: string; cedula: string; grupo: number };

export async function solicitudDeIdentidad(authUserId: string): Promise<SolicitudPropia | null> {
  return consultarUna<SolicitudPropia>(`SELECT estado, nombre, cedula, grupo FROM registro_solicitud WHERE auth_user_id = $1`, [authUserId]);
}

export type Candidato = {
  id: string;
  nombre: string;
  cedula: string | null;
  estado: string;
  grupo: number | null;
  mismaCedula: boolean;
  /** Ya entra con otra cuenta, o su situación no lleva cuenta: se enseña, pero no se puede elegir. */
  impide: "tiene_cuenta" | "situacion" | null;
};

export type SolicitudPorAtender = {
  id: string;
  grupo: number;
  nombre: string;
  cedula: string;
  email: string;
  /** Aprobada sin expediente: la cuenta ya funciona y solo falta decir cuál es el suyo. */
  aprobada: boolean;
  /** Otra solicitud sin rechazar con la misma cédula: la misma persona con dos cuentas, o una cédula mal puesta. */
  repetida: boolean;
  candidatos: Candidato[];
};

export async function solicitudesPorAtender(): Promise<SolicitudPorAtender[]> {
  const filas = await consultar<Omit<SolicitudPorAtender, "candidatos"> & { candidatos: (Omit<Candidato, "impide"> & { conCuenta: boolean })[] }>(
    `SELECT s.id, s.grupo, s.nombre, s.cedula, s.email::text AS email, s.estado = 'aprobada' AS aprobada,
            EXISTS (SELECT 1 FROM registro_solicitud o WHERE o.id <> s.id AND o.estado <> 'rechazada' AND o.cedula = s.cedula) AS repetida,
            coalesce(c.lista, '[]'::json) AS candidatos
       FROM registro_solicitud s
       LEFT JOIN LATERAL (
         SELECT json_agg(x) AS lista FROM (
           SELECT e.id, e.nombre, e.cedula, e.estado::text AS estado, e.grupo, e.usuario_id IS NOT NULL AS "conCuenta", m.misma AS "mismaCedula"
             FROM estudiante e,
                  LATERAL (SELECT regexp_replace(upper(coalesce(e.cedula, '')), '[^A-Z0-9]', '', 'g') = regexp_replace(s.cedula, '[^A-Z0-9]', '', 'g') AS misma) m
            WHERE e.tipo = 'becado' AND (m.misma OR similarity(lower(e.nombre), lower(s.nombre)) >= 0.55)
            ORDER BY m.misma DESC, similarity(lower(e.nombre), lower(s.nombre)) DESC LIMIT 5) x
       ) c ON true
      WHERE s.estado = 'pendiente'
         OR (s.estado = 'aprobada' AND EXISTS (SELECT 1 FROM usuario u WHERE u.id = s.usuario_id AND u.activo)
             AND NOT EXISTS (SELECT 1 FROM estudiante e WHERE e.usuario_id = s.usuario_id))
      ORDER BY (s.estado = 'pendiente') DESC, s.creado_en
      LIMIT 200`,
  );

  return filas.map((f) => ({
    ...f,
    candidatos: f.candidatos.map(({ conCuenta, ...c }) => ({ ...c, impide: conCuenta ? "tiene_cuenta" : llevaCuenta(c.estado) ? null : "situacion" })),
  }));
}

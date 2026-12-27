import type { PoolClient } from "pg";

import type { Permiso } from "@/lib/rbac";
import { HORAS_CITA, MAXIMO_TEXTO, MAXIMO_TITULO, REGLAS, type TipoSolicitud } from "@/lib/solicitudes";

/**
 * Leer y guardar una solicitud, dentro de una transacción ya abierta. Lo usan las acciones del portal y la sincronización
 * de la app. No comprueba quién puede pedir qué: eso es de quien llama.
 */

export class FechaPasada extends Error {}

type Campos = {
  titulo: string;
  detalle: string | null;
  monto: number | null;
  fecha: string | null;
  hora: string | null;
};

/**
 * Lee y valida los campos comunes según las reglas del tipo.
 *
 * Los desplegables y las fechas se vuelven a comprobar aquí: el navegador se
 * puede manipular. La fecha pasada se rechaza en la base, no en Node, para no
 * depender de la zona horaria del proceso; aquí solo se mira el formato.
 */
export function leerCampos(
  datos: FormData,
  tipo: TipoSolicitud,
): Campos | "invalido" | "fecha_invalida" {
  const regla = REGLAS[tipo];

  const titulo = String(datos.get("titulo") ?? "").trim().slice(0, MAXIMO_TITULO);
  const detalle = String(datos.get("detalle") ?? "").trim().slice(0, MAXIMO_TEXTO);
  const fecha = String(datos.get("fecha") ?? "").trim();
  const hora = String(datos.get("hora") ?? "").trim();
  const montoTexto = String(datos.get("monto") ?? "").trim();

  if (!titulo) return "invalido";

  if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return "fecha_invalida";
  if (regla.fecha === "obligatorio" && !fecha) return "fecha_invalida";

  if (hora && !(HORAS_CITA as readonly string[]).includes(hora)) return "invalido";

  let monto: number | null = null;
  if (regla.monto !== "no" && montoTexto) {
    monto = Number(montoTexto);
    if (!Number.isFinite(monto) || monto <= 0 || monto >= 1e10) return "invalido";
    monto = Math.round(monto * 100) / 100;
  }
  if (regla.monto === "obligatorio" && monto === null) return "invalido";

  return {
    titulo,
    detalle: detalle || null,
    monto,
    fecha: regla.fecha === "no" ? null : fecha || null,
    // La hora solo tiene sentido en la cita.
    hora: tipo === "cita_administracion" ? hora || null : null,
  };
}

export async function insertarSolicitud(
  cliente: PoolClient,
  datos: Campos & {
    tipo: TipoSolicitud;
    solicitanteId: string;
    estudianteId: string | null;
    requiereDireccion: boolean;
  },
): Promise<string> {
  const fila = await cliente.query<{ id: string; folio: number; pasada: boolean }>(
    `INSERT INTO solicitud
       (tipo, titulo, detalle, solicitante_id, estudiante_id, monto,
        fecha_requerida, hora_preferida, requiere_direccion)
     VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, $9)
     RETURNING id, folio::int AS folio,
               coalesce(fecha_requerida < (now() AT TIME ZONE 'America/Santo_Domingo')::date, FALSE) AS pasada`,
    [
      datos.tipo,
      datos.titulo,
      datos.detalle,
      datos.solicitanteId,
      datos.estudianteId,
      datos.monto,
      datos.fecha,
      datos.hora,
      datos.requiereDireccion,
    ],
  );

  const creada = fila.rows[0];
  if (!creada) throw new Error("la solicitud no devolvió id");

  // Un error lanzado aquí deshace el INSERT de arriba: es la misma transacción.
  if (creada.pasada) throw new FechaPasada();

  await cliente.query(
    `INSERT INTO solicitud_paso (solicitud_id, estado_anterior, estado_nuevo, usuario_id)
     VALUES ($1, NULL, 'enviada', $2)`,
    [creada.id, datos.solicitanteId],
  );

  await avisarA(
    cliente,
    REGLAS[datos.tipo].revisa,
    `#${creada.folio} · ${datos.titulo}`,
    "enviada",
    datos.solicitanteId,
  );

  return creada.id;
}

/**
 * Aviso a todas las cuentas activas que tienen el permiso, menos a quien actúa.
 *
 * Cuenta el rol Y las excepciones de `usuario_permiso`, igual que
 * `usuarioTienePermiso`: si no, a quien se le concede revisar a título
 * personal le salía la solicitud en la bandeja pero nunca le llegaba el aviso,
 * y a quien se le revoca le seguían llegando avisos de algo que no puede tocar.
 */
export async function avisarA(
  cliente: PoolClient,
  permiso: Permiso,
  titulo: string,
  mensaje: string,
  excepto: string,
) {
  await cliente.query(
    `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
     SELECT u.id, $2, $3, 'solicitud', '/solicitudes'
       FROM usuario u
       JOIN permiso p ON p.codigo = $1
      WHERE u.activo
        AND u.id <> $4
        AND coalesce(
              (SELECT up.concedido FROM usuario_permiso up
                WHERE up.usuario_id = u.id AND up.permiso_id = p.id),
              EXISTS (SELECT 1 FROM rol_permiso rp
                       WHERE rp.rol_id = u.rol_id AND rp.permiso_id = p.id))`,
    [permiso, titulo, mensaje, excepto],
  );
}

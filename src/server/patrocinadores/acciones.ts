"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import { veDineroPatrocinio } from "@/lib/dinero-patrocinio";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import { avisar, cuentasDeEstudiantes } from "@/server/compartidos/avisar";

/**
 * Alta y edición de patrocinadores.
 *
 * Una sola puerta: `patrocinadores.escribir`, que hoy tienen `admin` y
 * `owner`. `contabilidad` tiene solo `patrocinadores.leer`: ve el
 * directorio y los aportes comprometidos —los necesita para cuadrar— pero no
 * cambia con quién tiene la Fundación un acuerdo.
 *
 * EL MONTO SE VALIDA AQUÍ Y LO GUARDA LA BASE COMO NUMERIC. Llega del
 * formulario como texto, se comprueba que sea un número no negativo y se manda
 * como parámetro: nunca se compone la cadena del SQL con él, y nunca se
 * redondea en JavaScript antes de guardarlo.
 *
 * NO HAY BORRADO. `estudiante.patrocinador_id` es ON DELETE SET NULL y
 * `asignacion_beca.patrocinador_id` es ON DELETE CASCADE: borrar un
 * patrocinador dejaría a sus becados sin origen de fondos y se llevaría por
 * delante el historial de aportes. Para retirar a alguien está el estado
 * `inactivo`, que además conserva cuánto aportaba.
 */

export type EstadoPatrocinador = {
  estado:
    | "inicial"
    | "ok"
    | "no_permitido"
    | "no_encontrado"
    | "nombre_vacio"
    | "monto_invalido"
    | "error";
};

const TIPOS = ["empresa", "persona", "iglesia", "ong", "otro"];
const ESTADOS = ["activo", "inactivo"];

/** Alta y edición. Con `id` vacío, es un alta. */
export async function guardarPatrocinador(
  _previo: EstadoPatrocinador,
  datos: FormData,
): Promise<EstadoPatrocinador> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "patrocinadores.escribir")) {
    return { estado: "no_permitido" };
  }

  const id = String(datos.get("id") ?? "").trim();
  const nombre = String(datos.get("nombre") ?? "").trim().slice(0, 160);
  const tipo = String(datos.get("tipo") ?? "persona");
  const email = String(datos.get("email") ?? "").trim().slice(0, 160);
  const telefono = String(datos.get("telefono") ?? "").trim().slice(0, 40);
  const pais = String(datos.get("pais") ?? "").trim().slice(0, 80);
  // Idioma de las cartas de sus becados; cualquier otro valor cae al inglés.
  const idioma = String(datos.get("idioma") ?? "en") === "es" ? "es" : "en";
  const estado = String(datos.get("estado") ?? "activo");
  const notas = String(datos.get("notas") ?? "").trim().slice(0, 900);
  const montoTexto = String(datos.get("monto") ?? "").trim();

  if (!nombre) return { estado: "nombre_vacio" };
  if (id && !esUuid(id)) return { estado: "no_encontrado" };

  // El CHECK de la tabla exige >= 0 y rechazaría la escritura con un error de
  // base. Se comprueba antes para poder decir qué pasa con el monto.
  const monto = montoTexto === "" ? 0 : Number(montoTexto);

  if (!Number.isFinite(monto) || monto < 0) {
    return { estado: "monto_invalido" };
  }

  // Sin monto en el envío, o si quien guarda no lo ve, al editar se queda el que había, no un cero.
  const conMonto = datos.has("monto") && veDineroPatrocinio(usuario);

  const tipoOk = TIPOS.includes(tipo) ? tipo : "persona";
  const estadoOk = ESTADOS.includes(estado) ? estado : "activo";

  try {
    const guardado = id
      ? await consultarUna<{ id: string }>(
          `UPDATE patrocinador
              SET nombre = $2, tipo = $3::tipo_patrocinador,
                  email = NULLIF($4, '')::citext, telefono = NULLIF($5, ''),
                  pais = NULLIF($6, ''), estado = $7,
                  monto_mensual = CASE WHEN $11::boolean THEN $8 ELSE monto_mensual END, notas = NULLIF($9, ''), idioma = $10
            WHERE id = $1
          RETURNING id`,
          [id, nombre, tipoOk, email, telefono, pais, estadoOk, monto, notas, idioma, conMonto],
        )
      : await consultarUna<{ id: string }>(
          `INSERT INTO patrocinador
                  (nombre, tipo, email, telefono, pais, estado, monto_mensual, notas, idioma)
           VALUES ($1, $2::tipo_patrocinador, NULLIF($3, '')::citext, NULLIF($4, ''),
                   NULLIF($5, ''), $6, $7, NULLIF($8, ''), $9)
           RETURNING id`,
          [nombre, tipoOk, email, telefono, pais, estadoOk, conMonto ? monto : 0, notas, idioma],
        );

    if (!guardado) return { estado: "no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: id ? "patrocinador.editado" : "patrocinador.creado",
      entidad: "patrocinador",
      entidadId: guardado.id,
      // El monto sí, las notas no: las notas son de la relación con una
      // persona y duplicarlas multiplica desde dónde se pueden filtrar.
      datos: { nombre, estado: estadoOk, ...(conMonto ? { monto } : {}) },
    });
  } catch (error) {
    console.error("[patrocinadores] no se pudo guardar", error);
    return { estado: "error" };
  }

  revalidatePath("/[locale]/patrocinadores", "page");
  revalidatePath("/[locale]/estudiantes/becas", "page");
  revalidatePath("/[locale]/bandeja", "page");

  return { estado: "ok" };
}

/** Ni ese becado ni ese patrocinador activo: se lanza para que la transacción deshaga el cierre de la beca anterior. */
class SinDestino extends Error {}

/**
 * Vincula a un becado con un patrocinador.
 *
 * TRES ESCRITURAS Y UNA SOLA COSA, así que van en `enTransaccion()`:
 *
 *   1. Se CIERRA la que siguiera activa (`finalizado`, con `fecha_fin` de hoy).
 *      Cambiar de patrocinador no borra de quién venía antes: esa etapa se
 *      cierra y queda. Es justo lo que `estudiante.patrocinador_id` a solas no
 *      puede guardar, y la razón de que la verdad viva en `asignacion_beca`.
 *   2. Se ABRE la nueva. La base solo admite una activa por becado (0192), así
 *      que abrir antes de cerrar fallaba en todo cambio de patrocinador.
 *   3. Se pone al día el espejo `estudiante.patrocinador_id`.
 *
 * SI NO SE PUEDE ABRIR, SE DESHACE EL CIERRE. Con un patrocinador inactivo el
 * INSERT no casa ninguna fila y para PostgreSQL eso no es un error: sin lanzar
 * `SinDestino`, el becado se quedaría SIN patrocinador por un intento fallido.
 *
 * El monto no se copia del patrocinador. Alguien puede aportar 250 al mes y
 * repartirlo entre dos becados: lo que se compromete con ESTA beca se escribe
 * aquí, y por eso `asignacion_beca` tiene monto propio.
 */
export async function asignarBeca(
  _previo: EstadoPatrocinador,
  datos: FormData,
): Promise<EstadoPatrocinador> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "patrocinadores.escribir")) {
    return { estado: "no_permitido" };
  }

  const estudianteId = String(datos.get("estudiante") ?? "");
  const patrocinadorId = String(datos.get("patrocinador") ?? "");
  const montoTexto = String(datos.get("monto") ?? "").trim();

  if (!esUuid(estudianteId) || !esUuid(patrocinadorId)) {
    return { estado: "no_encontrado" };
  }

  const monto = montoTexto === "" ? 0 : Number(montoTexto);

  if (!Number.isFinite(monto) || monto < 0) return { estado: "monto_invalido" };

  // Si no se dijo el monto (Elly lo deja opcional) o quien asigna no lo ve, la beca nueva hereda el de la que reemplaza.
  const conMonto = datos.has("monto") && veDineroPatrocinio(usuario);

  try {
    const asignada = await enTransaccion(async (cliente) => {
      const { rows: cerradas } = await cliente.query<{ monto: string; patrocinador_id: string }>(
        `UPDATE asignacion_beca
            SET estado = 'finalizado', fecha_fin = (now() AT TIME ZONE 'America/Santo_Domingo')::date
          WHERE estudiante_id = $1 AND estado = 'activo'
        RETURNING monto::text AS monto, patrocinador_id`,
        [estudianteId],
      );

      /*
       * El INSERT selecciona de las dos tablas con sus condiciones puestas: el
       * estudiante tiene que ser becado y el patrocinador estar activo. Con
       * ids que no cumplan, no hay fila que seleccionar y no se escribe nada.
       * Comprobarlo antes con dos consultas dejaría una rendija entre la
       * comprobación y la escritura.
       */
      const { rows } = await cliente.query<{ id: string }>(
        `INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto)
         SELECT e.id, p.id, $3
           FROM estudiante e, patrocinador p
          WHERE e.id = $1 AND e.tipo = 'becado'
            AND p.id = $2 AND p.estado = 'activo'
         RETURNING id`,
        [estudianteId, patrocinadorId, conMonto ? monto : (cerradas[0]?.monto ?? 0)],
      );

      if (rows.length === 0) throw new SinDestino();

      await cliente.query(
        `UPDATE estudiante SET patrocinador_id = $2 WHERE id = $1`,
        [estudianteId, patrocinadorId],
      );

      return { id: rows[0].id, cambia: cerradas[0]?.patrocinador_id !== patrocinadorId };
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "beca.asignada",
      entidad: "asignacion_beca",
      entidadId: asignada.id,
      datos: { estudiante: estudianteId, patrocinador: patrocinadorId, ...(conMonto ? { monto } : {}) },
    });
    // Ajustar solo el monto no es noticia para el estudiante, que no lo ve.
    if (asignada.cambia) await avisar(await cuentasDeEstudiantes([estudianteId]), { clave: "becaAsignada", tipo: "beca", enlace: "/inicio", excepto: usuario.id });
  } catch (error) {
    if (error instanceof SinDestino) return { estado: "no_encontrado" };
    console.error("[patrocinadores] no se pudo asignar la beca", error);
    return { estado: "error" };
  }

  refrescarBecas();

  return { estado: "ok" };
}

/**
 * Desvincula a un becado de su patrocinador.
 *
 * CIERRA la asignación, no la borra: que alguien tuvo una beca durante seis
 * meses es un hecho, y borrarlo dejaría un hueco en el histórico que después
 * nadie puede reconstruir. El espejo cae a NULL en la misma transacción.
 */
export async function desvincularBeca(
  _previo: EstadoPatrocinador,
  datos: FormData,
): Promise<EstadoPatrocinador> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "patrocinadores.escribir")) {
    return { estado: "no_permitido" };
  }

  const estudianteId = String(datos.get("estudiante") ?? "");

  if (!esUuid(estudianteId)) return { estado: "no_encontrado" };

  try {
    const cerrada = await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query<{ id: string }>(
        `UPDATE asignacion_beca
            SET estado = 'finalizado', fecha_fin = (now() AT TIME ZONE 'America/Santo_Domingo')::date
          WHERE estudiante_id = $1 AND estado = 'activo'
        RETURNING id`,
        [estudianteId],
      );

      if (rows.length === 0) return null;

      await cliente.query(
        `UPDATE estudiante SET patrocinador_id = NULL WHERE id = $1`,
        [estudianteId],
      );

      return rows[0].id;
    });

    if (!cerrada) return { estado: "no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: "beca.desvinculada",
      entidad: "asignacion_beca",
      entidadId: cerrada,
      datos: { estudiante: estudianteId },
    });
    await avisar(await cuentasDeEstudiantes([estudianteId]), { clave: "becaTerminada", tipo: "beca", enlace: "/inicio", excepto: usuario.id });
  } catch (error) {
    console.error("[patrocinadores] no se pudo desvincular", error);
    return { estado: "error" };
  }

  refrescarBecas();

  return { estado: "ok" };
}

function refrescarBecas() {
  revalidatePath("/[locale]/estudiantes/becas", "page");
  revalidatePath("/[locale]/patrocinadores", "page");
  revalidatePath("/[locale]/estudiantes/expedientes", "page");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esUuid(valor: string): boolean {
  return UUID.test(valor);
}

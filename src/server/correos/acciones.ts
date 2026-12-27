"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { definicionDe, validarParametro } from "@/lib/parametros";
import { parametros } from "@/server/parametros/consultas";

import { vaciarColaCorreo } from "./cola";
import { continuarCarta, reenviarCarta } from "./procesar";
import { avisar, cuentasDeEstudiantes } from "@/server/compartidos/avisar";

/**
 * Decisiones de administración sobre las cartas retenidas.
 *
 * Una sola puerta: `patrocinadores.escribir`. Aprobar es la única forma de que
 * una carta con motivos de revisión llegue a un patrocinador, y queda anotado
 * quién lo hizo.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REFRESCAR = "/[locale]/patrocinadores/cartas";

function idDe(datos: FormData, campo = "carta"): string | null {
  const id = String(datos.get(campo) ?? "");

  return UUID.test(id) ? id : null;
}

/** Sin estudiante identificado (un correo cualquiera al buzón) no hay a quién avisar. */
async function avisarCarta(id: string, clave: string, excepto: string): Promise<void> {
  const carta = await consultarUna<{ e: string | null; mes: string | null }>(`SELECT estudiante_id AS e, mes FROM correo_patrocinador WHERE id = $1`, [id]).catch(() => null);

  if (carta?.e) await avisar(await cuentasDeEstudiantes([carta.e]), { clave, valores: { mes: carta.mes ?? "" }, tipo: "beca", enlace: "/portal/estudiante/servicio-mensual", excepto });
}

export async function aprobarCarta(datos: FormData): Promise<void> {
  const usuario = await requerirPermiso("patrocinadores.escribir");
  const id = idDe(datos);

  if (!id) return;

  const crudo = datos.get("traduccion");
  const traduccionEditada = typeof crudo === "string" && crudo.trim() ? crudo.trim() : null;
  const hecho = await reenviarCarta(id, usuario.id, traduccionEditada);

  await registrar({
    usuarioId: usuario.id,
    accion: hecho ? "correo.aprobado" : "correo.aprobacion_fallida",
    entidad: "correo_patrocinador",
    entidadId: id,
    datos: traduccionEditada ? { traduccionEditada: true } : undefined,
  });

  if (hecho) await avisarCarta(id, "cartaEnviada", usuario.id);
  revalidatePath(REFRESCAR, "page");
  revalidatePath("/[locale]/operaciones/servicios-mensuales", "page");
}

export async function rechazarCarta(datos: FormData): Promise<void> {
  const usuario = await requerirPermiso("patrocinadores.escribir");
  const id = idDe(datos);

  if (!id) return;

  const fila = await consultarUna<{ id: string }>(
    `UPDATE correo_patrocinador
        SET estado = 'rechazado', revisado_por = $2, revisado_en = now()
      WHERE id = $1 AND estado IN ('sin_identificar', 'sin_patrocinador', 'retenido')
      RETURNING id`,
    [id, usuario.id],
  );

  if (fila) {
    await avisarCarta(id, "cartaRechazada", usuario.id);
    await registrar({
      usuarioId: usuario.id,
      accion: "correo.rechazado",
      entidad: "correo_patrocinador",
      entidadId: id,
    });
  }

  revalidatePath(REFRESCAR, "page");
  revalidatePath("/[locale]/operaciones/servicios-mensuales", "page");
}

/** Asigna una carta de remitente desconocido a un estudiante y la vuelve a procesar. */
export async function vincularCarta(datos: FormData): Promise<void> {
  const usuario = await requerirPermiso("patrocinadores.escribir");
  const id = idDe(datos);
  const estudianteId = idDe(datos, "estudiante");

  if (!id || !estudianteId) return;

  const fila = await consultarUna<{ id: string }>(
    `UPDATE correo_patrocinador c
        SET estudiante_id = e.id,
            -- Se vincula a mano: el remitente no se puede verificar, así que no
            -- se envía sola aunque el reenvío automático esté activo.
            autenticacion = 'desconocida'
       FROM estudiante e
      WHERE c.id = $1 AND e.id = $2 AND e.estado = 'activo'
        AND c.estado = 'sin_identificar'
      RETURNING c.id`,
    [id, estudianteId],
  );

  if (fila) {
    await registrar({
      usuarioId: usuario.id,
      accion: "correo.vinculado",
      entidad: "correo_patrocinador",
      entidadId: id,
      datos: { estudianteId },
    });
    await continuarCarta(id);
  }

  revalidatePath(REFRESCAR, "page");
}

/** Vuelve a revisar una carta retenida (por ejemplo, por falta de clave de IA o de patrocinador). */
export async function reprocesarCarta(datos: FormData): Promise<void> {
  const usuario = await requerirPermiso("patrocinadores.escribir");
  const id = idDe(datos);

  if (!id) return;

  await consultar(
    `UPDATE correo_patrocinador SET traduccion = NULL, veredicto = NULL
      WHERE id = $1 AND estado IN ('sin_patrocinador', 'retenido')`,
    [id],
  );
  await continuarCarta(id);
  await registrar({
    usuarioId: usuario.id,
    accion: "correo.reprocesado",
    entidad: "correo_patrocinador",
    entidadId: id,
  });

  revalidatePath(REFRESCAR, "page");
}

export type EstadoConfiguracionCorreos = {
  estado: "inicial" | "ok" | "sin_cambios" | "invalido" | "error";
  campo?: "buzonRecepcion" | "reenvioAutomatico";
};

/**
 * Cambia el modo de envío (manual o automático con Elly AI) y el buzón receptor
 * configurado para las cartas de los estudiantes. Solo roles administradores.
 */
export async function guardarConfiguracionCorreos(
  _previo: EstadoConfiguracionCorreos,
  datos: FormData,
): Promise<EstadoConfiguracionCorreos> {
  const usuario = await requerirPermiso("configuracion.editar");

  const defBuzon = definicionDe("correos.buzon_recepcion");
  const defAuto = definicionDe("correos.reenvio_automatico");

  if (!defBuzon || !defAuto) return { estado: "error" };

  const valBuzon = validarParametro(defBuzon, String(datos.get("buzonRecepcion") ?? ""));

  if (!valBuzon.ok) return { estado: "invalido", campo: "buzonRecepcion" };

  const valAuto = validarParametro(defAuto, String(datos.get("reenvioAutomatico") ?? ""));

  if (!valAuto.ok) return { estado: "invalido", campo: "reenvioAutomatico" };

  const vigentes = await parametros();
  const actualizaciones = [
    { def: defBuzon, antes: vigentes["correos.buzon_recepcion"], despues: valBuzon.valor },
    { def: defAuto, antes: vigentes["correos.reenvio_automatico"], despues: valAuto.valor },
  ].filter((c) => c.despues !== c.antes);

  if (actualizaciones.length === 0) return { estado: "sin_cambios" };

  try {
    await enTransaccion(async (cliente) => {
      for (const { def, despues } of actualizaciones) {
        if (despues === String(def.defecto)) {
          await cliente.query("DELETE FROM public.parametro_institucional WHERE clave = $1", [def.clave]);
        } else {
          await cliente.query(
            `INSERT INTO public.parametro_institucional (clave, valor, actualizado_por)
             VALUES ($1, $2, $3)
             ON CONFLICT (clave) DO UPDATE
               SET valor = EXCLUDED.valor, actualizado_por = EXCLUDED.actualizado_por,
                   actualizado_en = now()`,
            [def.clave, despues, usuario.id],
          );
        }
      }
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "parametro.editado",
      entidad: "parametro_institucional",
      datos: {
        origen: "patrocinadores.correos",
        cambios: actualizaciones.map((c) => ({
          clave: c.def.clave,
          antes: c.antes,
          despues: c.despues,
        })),
      },
    });
  } catch (error) {
    console.error("[correos] no se pudo guardar la configuración", error);

    return { estado: "error" };
  }

  revalidatePath(REFRESCAR, "page");
  revalidatePath("/[locale]/configuracion/parametros", "page");

  return { estado: "ok" };
}

/** Reintenta un correo a patrocinador fallido o atascado en `correo_cola` (los que enseña esta pantalla) y dispara `vaciarColaCorreo`. */
export async function reintentarColaCorreo(datos: FormData): Promise<void> {
  const usuario = await requerirPermiso("patrocinadores.escribir");
  const colaId = idDe(datos, "cola");

  if (!colaId) return;

  const reintentado = await consultarUna(
    `UPDATE public.correo_cola
        SET estado = 'pendiente',
            intentos = 0,
            ultimo_error = NULL
      WHERE id = $1 AND tipo = 'patrocinador'
      RETURNING id`,
    [colaId],
  );
  if (!reintentado) return;

  await vaciarColaCorreo(5);

  await registrar({
    usuarioId: usuario.id,
    accion: "correo.reintento",
    entidad: "correo_cola",
    entidadId: colaId,
  });

  revalidatePath(REFRESCAR, "page");
}

/** Fuerza el vaciado inmediato de los correos pendientes en cola y refresca el diagnóstico API. */
export async function procesarColaCorreosAhora(): Promise<void> {
  await requerirPermiso("patrocinadores.escribir");
  await vaciarColaCorreo(20);
  revalidatePath(REFRESCAR, "page");
}

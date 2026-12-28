"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import { cedulaConGuiones, formularioDePlano, planoDeFormulario, type Plano } from "@/lib/expediente-papel";
import { esEstadoEstudiante } from "@/lib/expedientes";
import { TIPOS_DOCUMENTO_OCR } from "@/lib/ia";
import { usuarioTienePermiso } from "@/lib/rbac";
import { borrarDocumento, subirOriginal } from "@/lib/supabase/almacen";
import { procesarEntrevista, type EstadoEntrevista } from "@/server/ia/entrevista-nucleo";
import { leerArchivos } from "@/server/subidas/leer";

import { insertarExpediente, validarAlta } from "./alta";
import { grupoPermitido } from "./grupo";
import { buscarCoincidencias, cerrarBorrador, type Coincidencias } from "./borradores";

/**
 * Pasar expedientes en papel al portal (0244). Todo pide `expedientes.escribir`, también con «Ver como»: `requerirUsuario`
 * trae el usuario ya con el rol que se está mirando.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Tope de guardar, el del bucket. El de leer es menor y lo resuelve el lector partiendo el PDF. */
const MAXIMO_PAGINA = 10 * 1024 * 1024;
const MAXIMO_PAGINAS = 20;
const EXTENSION: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

async function quienEscribe(): Promise<string | null> {
  const usuario = await requerirUsuario();

  return usuarioTienePermiso(usuario, "expedientes.escribir") ? usuario.id : null;
}

const refrescar = () => {
  revalidatePath("/[locale]/estudiantes/expedientes/papel", "page");
  revalidatePath("/[locale]/estudiantes/expedientes", "page");
};

const grupoDe = (valor: unknown): number | null => {
  const n = Number(String(valor ?? "").trim());

  return Number.isInteger(n) && n > 0 && n < 1000 ? n : null;
};

export type ResultadoSubir = { estado: "ok"; id: string } | { estado: "no_permitido" | "invalido" | "sin_archivo" | "tipo_no_admitido" | "demasiado_grande" | "error" };

/** Un expediente en papel (un PDF, o las fotos de sus páginas) a la cola. Los originales quedan guardados antes de leer nada. */
export async function subirExpedienteEnPapel(datos: FormData): Promise<ResultadoSubir> {
  const usuarioId = await quienEscribe();

  if (!usuarioId) return { estado: "no_permitido" };

  const situacion = String(datos.get("situacion") ?? "");
  const grupo = grupoDe(datos.get("grupo"));

  if (!esEstadoEstudiante(situacion) || (String(datos.get("grupo") ?? "").trim() && !grupo)) return { estado: "invalido" };

  const { archivos, invalido, soltar } = await leerArchivos(datos, "documento", usuarioId);

  if (invalido) return { estado: "error" };
  if (archivos.length === 0) return { estado: "sin_archivo" };
  if (archivos.some((a) => !(TIPOS_DOCUMENTO_OCR as readonly string[]).includes(a.type))) return { estado: "tipo_no_admitido" };
  if (archivos.length > MAXIMO_PAGINAS || archivos.some((a) => a.size > MAXIMO_PAGINA)) return { estado: "demasiado_grande" };

  // La ruta no dice de quién es: ni nombre ni cédula.
  const carpeta = randomUUID();
  const paginas = archivos.map((a, orden) => ({ a, orden, ruta: `expedientes-papel/${carpeta}/${orden}.${EXTENSION[a.type]}` }));

  try {
    const subidas = await Promise.all(paginas.map((p) => subirOriginal(p.ruta, p.a)));

    if (subidas.some((s) => !s.ok)) throw new Error("no se guardaron todas las páginas");

    const id = await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query(
        `INSERT INTO expediente_borrador (grupo, situacion, creado_por) VALUES ($1, $2::estado_estudiante, $3) RETURNING id`,
        [grupo, situacion, usuarioId],
      );
      const borrador = rows[0].id as string;

      for (const { a, orden, ruta } of paginas) {
        await cliente.query(
          `INSERT INTO expediente_original (borrador_id, orden, ruta, nombre, mime, tamano, subido_por) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [borrador, orden, ruta, a.name.slice(0, 200) || `${orden + 1}`, a.type, a.size, usuarioId],
        );
      }

      return borrador;
    });

    await soltar();
    refrescar();

    return { estado: "ok", id };
  } catch (error) {
    console.error("[expedientes] no se pudo guardar el expediente en papel", error);
    await Promise.all(paginas.map((p) => borrarDocumento(p.ruta)));

    return { estado: "error" };
  }
}

/** Lo dictado con el papel delante. Solo extrae los datos: el borrador lo guarda la persona. */
export async function dictarExpediente(transcripcion: string): Promise<EstadoEntrevista> {
  const usuarioId = await quienEscribe();

  return usuarioId ? procesarEntrevista(null, transcripcion, usuarioId) : { estado: "no_permitido" };
}

export type ResultadoBorrador =
  | { estado: "ok"; version: number }
  /** Otra persona lo guardó o lo cerró mientras tanto. */
  | { estado: "no_permitido" | "invalido" | "cambio" | "error" };

/** Guardar y seguir luego: sin exigir nada, ni el nombre. */
export async function guardarBorrador(id: string, version: number, datos: FormData): Promise<ResultadoBorrador> {
  const usuarioId = await quienEscribe();

  if (!usuarioId) return { estado: "no_permitido" };
  if (!UUID.test(id) || !Number.isInteger(version)) return { estado: "invalido" };

  const valores = planoDeFormulario(datos);
  // Un dato señalado que alguien cambió ya se miró: deja de estar señalado.
  const fila = await consultarUna<{ version: number }>(
    `UPDATE expediente_borrador b
        SET valores = $3::jsonb, version = b.version + 1, grupo = $4, situacion = coalesce($5::estado_estudiante, b.situacion),
            dudosos = ARRAY(SELECT d FROM unnest(b.dudosos) d WHERE coalesce(b.valores ->> d, '') = coalesce($3::jsonb ->> d, ''))
      WHERE b.id = $1 AND b.version = $2 AND b.estado = 'por_revisar' RETURNING b.version`,
    [id, version, JSON.stringify(valores), grupoDe(valores.grupo), esEstadoEstudiante(valores.estado ?? "") ? valores.estado : null],
  );

  // Sin revalidar: repintaría la revisión abierta y se perdería lo que se está escribiendo. La cola se pide fresca al volver.
  if (!fila) return { estado: "cambio" };

  return { estado: "ok", version: fila.version };
}

export type ResultadoConfirmar =
  | { estado: "ok"; estudianteId: string }
  | { estado: "repetido"; coincidencias: Coincidencias }
  | { estado: "no_permitido" | "invalido" | "cambio" | "falta_revisar" | "catalogo_invalido" | "cedula_repetida" | "grupo_invalido" | "error" };

/**
 * El borrador pasa a ser un expediente. En una sola transacción y de uno en uno: dos personas confirmando a la vez el mismo
 * papel, o dos papeles con la misma cédula, no pueden crear dos expedientes.
 */
export async function confirmarBorrador(
  id: string,
  version: number,
  datos: FormData,
  { revisado, otraPersona }: { revisado: boolean; otraPersona: boolean },
): Promise<ResultadoConfirmar> {
  const usuarioId = await quienEscribe();

  if (!usuarioId) return { estado: "no_permitido" };
  if (!UUID.test(id) || !Number.isInteger(version)) return { estado: "invalido" };

  const escrito: Plano = planoDeFormulario(datos);
  const plano: Plano = { ...escrito, ...(escrito.cedula && { cedula: cedulaConGuiones(escrito.cedula) }) };
  const envio = formularioDePlano(plano);
  // Sin `estado` en el envío, `validarAlta` pondría activo por su cuenta.
  const alta = plano.estado ? validarAlta(envio) : null;

  if (!alta) return { estado: "invalido" };
  if (!(await grupoPermitido(alta.grupo))) return { estado: "grupo_invalido" };

  let r: ResultadoConfirmar;

  try {
    r = await enTransaccion(async (cliente): Promise<ResultadoConfirmar> => {
      await cliente.query(`SELECT pg_advisory_xact_lock(hashtext('expediente-en-papel'))`);
      const { rows } = await cliente.query(`SELECT version, estado, valores, dudosos FROM expediente_borrador WHERE id = $1 FOR UPDATE`, [id]);
      const b = rows[0] as { version: number; estado: string; valores: Plano; dudosos: string[] } | undefined;

      if (!b || b.estado !== "por_revisar" || b.version !== version) return { estado: "cambio" };
      if (!revisado && b.dudosos.some((d) => (b.valores[d] ?? "") === (escrito[d] ?? ""))) return { estado: "falta_revisar" };

      const coincidencias = await buscarCoincidencias(plano, id, cliente);

      if (coincidencias.mismaCedula || (coincidencias.parecidos.length > 0 && !otraPersona)) return { estado: "repetido", coincidencias };

      const estudianteId = await insertarExpediente(cliente, envio, alta, usuarioId, true);

      await cerrarBorrador(cliente, id, estudianteId, usuarioId);

      return { estado: "ok", estudianteId };
    });
  } catch (error) {
    if (error instanceof Error && error.message === "CATALOGO_INVALIDO") return { estado: "catalogo_invalido" };
    if (error instanceof Error && error.message === "CEDULA_REPETIDA") return { estado: "cedula_repetida" };
    console.error("[expedientes] no se pudo confirmar el expediente en papel", error);

    return { estado: "error" };
  }

  if (r.estado === "ok") {
    await registrar({ usuarioId, accion: "expediente.creado", entidad: "estudiante", entidadId: r.estudianteId, datos: { nombre: alta.nombre, estado: alta.estado, desde_papel: true } });
    refrescar();
  }

  return r;
}

/** Fuera de la cola, con sus páginas: se subió por error o repetido. No toca ningún expediente. */
export async function descartarBorrador(id: string): Promise<"ok" | "no_permitido" | "cambio" | "error"> {
  const usuarioId = await quienEscribe();

  if (!usuarioId) return "no_permitido";
  if (!UUID.test(id)) return "cambio";

  try {
    const rutas = await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query(
        `UPDATE expediente_borrador SET estado = 'descartado', valores = '{}'::jsonb, dudosos = '{}', motivo = NULL, cerrado_por = $2, cerrado_en = now()
          WHERE id = $1 AND estado IN ('por_leer', 'por_revisar') RETURNING id`,
        [id, usuarioId],
      );

      if (!rows[0]) return null;

      return (await cliente.query(`DELETE FROM expediente_original WHERE borrador_id = $1 AND estudiante_id IS NULL RETURNING ruta`, [id])).rows.map((f) => f.ruta as string);
    });

    if (!rutas) return "cambio";
    await Promise.all(rutas.map((ruta) => borrarDocumento(ruta)));
    await registrar({ usuarioId, accion: "expediente_papel.descartado", entidad: "expediente_borrador", entidadId: id, datos: { paginas: rutas.length } });
    refrescar();

    return "ok";
  } catch (error) {
    console.error("[expedientes] no se pudo descartar el expediente en papel", error);

    return "error";
  }
}

/** Cuántas personas tiene un grupo según la Fundación. Vacío: no se sabe, y no se dice cuántas faltan. */
export async function guardarTotalDeGrupo(grupo: number, total: number | null): Promise<"ok" | "no_permitido" | "invalido"> {
  const usuarioId = await quienEscribe();

  if (!usuarioId) return "no_permitido";
  if (!grupoDe(grupo) || (total !== null && (!Number.isInteger(total) || total < 0 || total > 2000))) return "invalido";

  await consultarUna(
    `INSERT INTO grupo_becados (grupo, total, actualizado_por) VALUES ($1, $2, $3)
     ON CONFLICT (grupo) DO UPDATE SET total = excluded.total, actualizado_por = excluded.actualizado_por, actualizado_en = now()
     RETURNING grupo`,
    [grupo, total, usuarioId],
  );
  refrescar();

  return "ok";
}

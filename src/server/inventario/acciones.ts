"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { esDiaValido, esperaDevolucion, type CategoriaActivo, type EstadoActivo } from "@/lib/inventario";
import { obtenerActivoPorCodigo } from "@/server/inventario/consultas";
import { aplicarOperacion, type OperacionActivo } from "@/server/inventario/operar";
import { avisar } from "@/server/compartidos/avisar";

interface DatosCrearActivo {
  nombre: string;
  categoria: CategoriaActivo;
  ubicacion: string;
  estado?: EstadoActivo;
  fotoUrl?: string | null;
  responsableId?: string | null;
  fechaDevolucion?: string | null;
  valorEstimado?: number | null;
  numeroSerie?: string | null;
  marcaModelo?: string | null;
  notas?: string | null;
}

/** La fecha de vuelta que se guarda desde la ficha: solo si el equipo está fuera. Puede ser pasada: ya estaba vencido. */
function devolucionDe(estado: EstadoActivo, fecha: string | null | undefined): string | null {
  return fecha && esperaDevolucion(estado) && esDiaValido(fecha) ? fecha : null;
}

/** La foto es una dirección web que escribe quien registra: solo https y de largo razonable. */
const fotoSegura = (url?: string | null) => (url && /^https:\/\/[^\s"'<>]{4,1000}$/i.test(url) ? url : null);

/**
 * Registra un nuevo activo en el inventario institucional, generando
 * automáticamente su código secuencial (ACT-XXXX) y código QR.
 */
export async function crearActivoAction(datos: DatosCrearActivo) {
  const usuario = await requerirPermiso("inventario.escribir");

  if (!datos.nombre?.trim() || !datos.categoria || !datos.ubicacion?.trim()) {
    throw new Error("Nombre, categoría y ubicación son campos obligatorios.");
  }

  return await enTransaccion(async (cliente) => {
    // Generar código único mediante la secuencia
    const seqRes = await cliente.query<{ codigo: string }>(
      "SELECT public.siguiente_codigo_activo() AS codigo"
    );
    const codigo = seqRes.rows[0]?.codigo ?? `ACT-${Date.now().toString().slice(-4)}`;

    const qrPayload = JSON.stringify({
      codigo,
      nombre: datos.nombre.trim(),
      categoria: datos.categoria,
      ubicacion: datos.ubicacion.trim(),
      institucion: "Fundación Global Effect",
    });

    const insertRes = await cliente.query<{ id: string; codigo: string }>(
      `INSERT INTO public.inventario_activo (
        codigo, nombre, categoria, ubicacion, estado, foto_url,
        codigo_qr, responsable_id, valor_estimado, numero_serie,
        marca_modelo, notas, creado_por, fecha_devolucion
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::date)
      RETURNING id, codigo`,
      [
        codigo,
        datos.nombre.trim(),
        datos.categoria,
        datos.ubicacion.trim(),
        datos.estado ?? "operativo",
        fotoSegura(datos.fotoUrl),
        qrPayload,
        datos.responsableId || null,
        datos.valorEstimado ?? null,
        datos.numeroSerie?.trim() || null,
        datos.marcaModelo?.trim() || null,
        datos.notas?.trim() || null,
        usuario.id,
        devolucionDe(datos.estado ?? "operativo", datos.fechaDevolucion),
      ]
    );

    const nuevoId = insertRes.rows[0].id;

    // Asentar en la bitácora de trazabilidad
    await cliente.query(
      `INSERT INTO public.inventario_historial (
        activo_id, usuario_id, accion, ubicacion_nueva,
        responsable_nuevo_id, estado_nuevo, notas
      ) VALUES ($1, $2, 'creacion', $3, $4, $5, 'Alta inicial de activo en el sistema')`,
      [nuevoId, usuario.id, datos.ubicacion.trim(), datos.responsableId || null, datos.estado ?? "operativo"]
    );

    await registrar({
      usuarioId: usuario.id,
      accion: "activo.creado",
      entidad: "inventario_activo",
      entidadId: nuevoId,
      datos: { codigo, nombre: datos.nombre.trim() },
    });

    revalidatePath("/operaciones/inventario");
    return { ok: true, id: nuevoId, codigo };
  });
}

interface DatosEditarActivo {
  id: string;
  nombre: string;
  categoria: CategoriaActivo;
  ubicacion: string;
  estado: EstadoActivo;
  fotoUrl?: string | null;
  responsableId?: string | null;
  fechaDevolucion?: string | null;
  valorEstimado?: number | null;
  numeroSerie?: string | null;
  marcaModelo?: string | null;
  notas?: string | null;
}

/**
 * Modifica los datos de un activo y registra los cambios de ubicación, custodio o estado.
 */
export async function editarActivoAction(datos: DatosEditarActivo) {
  const usuario = await requerirPermiso("inventario.escribir");

  return await enTransaccion(async (cliente) => {
    // Obtener estado anterior
    const actualRes = await cliente.query<{
      ubicacion: string;
      responsable_id: string | null;
      estado: EstadoActivo;
    }>(
      "SELECT ubicacion, responsable_id, estado FROM public.inventario_activo WHERE id = $1",
      [datos.id]
    );

    const anterior = actualRes.rows[0];
    if (!anterior) {
      throw new Error("El activo solicitado no existe.");
    }

    await cliente.query(
      `UPDATE public.inventario_activo
          SET nombre = $1,
              categoria = $2,
              ubicacion = $3,
              estado = $4,
              foto_url = $5,
              responsable_id = $6,
              valor_estimado = $7,
              numero_serie = $8,
              marca_modelo = $9,
              notas = $10,
              fecha_devolucion = $12::date
        WHERE id = $11`,
      [
        datos.nombre.trim(),
        datos.categoria,
        datos.ubicacion.trim(),
        datos.estado,
        fotoSegura(datos.fotoUrl),
        datos.responsableId || null,
        datos.valorEstimado ?? null,
        datos.numeroSerie?.trim() || null,
        datos.marcaModelo?.trim() || null,
        datos.notas?.trim() || null,
        datos.id,
        devolucionDe(datos.estado, datos.fechaDevolucion),
      ]
    );

    // Si hubo cambios en custodio, ubicación o estado, registrar historial
    const cambioUbicacion = anterior.ubicacion !== datos.ubicacion.trim();
    const cambioCustodio = anterior.responsable_id !== (datos.responsableId || null);
    const cambioEstado = anterior.estado !== datos.estado;

    if (cambioUbicacion || cambioCustodio || cambioEstado) {
      let accion: "movimiento_ubicacion" | "cambio_custodio" | "cambio_estado" | "edicion" = "edicion";
      if (cambioUbicacion) accion = "movimiento_ubicacion";
      else if (cambioCustodio) accion = "cambio_custodio";
      else if (cambioEstado) accion = "cambio_estado";

      await cliente.query(
        `INSERT INTO public.inventario_historial (
          activo_id, usuario_id, accion, ubicacion_anterior, ubicacion_nueva,
          responsable_anterior_id, responsable_nuevo_id, estado_anterior, estado_nuevo, notas
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Actualización de ficha patrimonial')`,
        [
          datos.id,
          usuario.id,
          accion,
          anterior.ubicacion,
          datos.ubicacion.trim(),
          anterior.responsable_id,
          datos.responsableId || null,
          anterior.estado,
          datos.estado,
        ]
      );
    }

    revalidatePath("/operaciones/inventario");
    revalidatePath(`/operaciones/inventario/${datos.id}`);
    return { ok: true };
  });
}

/**
 * Registra una lectura y validación de código QR in situ mediante la cámara móvil.
 */
export async function registrarAuditoriaQrAction(codigoOId: string, notas?: string) {
  const usuario = await requerirPermiso("inventario.auditar");

  const activo = await consultarUna<{ id: string; codigo: string; ubicacion: string; estado: string }>(
    "SELECT id, codigo, ubicacion, estado FROM public.inventario_activo WHERE codigo = $1 OR id::text = $1",
    [codigoOId.trim()]
  );

  if (!activo) {
    throw new Error(`No se encontró ningún activo con el código "${codigoOId}".`);
  }

  await enTransaccion(async (cliente) => {
    await cliente.query(
      `INSERT INTO public.inventario_historial (
        activo_id, usuario_id, accion, ubicacion_nueva, estado_nuevo, notas
      ) VALUES ($1, $2, 'auditoria_qr', $3, $4, $5)`,
      [
        activo.id,
        usuario.id,
        activo.ubicacion,
        activo.estado,
        notas?.trim() || "Auditoría física in situ confirmada vía escaneo de código QR móvil",
      ]
    );
  });

  revalidatePath("/operaciones/inventario");
  revalidatePath(`/operaciones/inventario/${activo.id}`);
  return { ok: true, activoId: activo.id, codigo: activo.codigo };
}

/**
 * Elimina o da de baja un activo.
 */
export async function eliminarActivoAction(id: string) {
  const usuario = await requerirPermiso("inventario.eliminar");

  // Se anota qué activo era ANTES de borrarlo: después solo queda un id.
  const activo = await consultarUna<{ codigo: string; nombre: string }>(
    "SELECT codigo, nombre FROM public.inventario_activo WHERE id = $1",
    [id],
  );

  await enTransaccion(async (cliente) => {
    await cliente.query("DELETE FROM public.inventario_activo WHERE id = $1", [id]);
  });

  if (activo) {
    await registrar({
      usuarioId: usuario.id,
      accion: "activo.eliminado",
      entidad: "inventario_activo",
      entidadId: id,
      datos: { codigo: activo.codigo, nombre: activo.nombre },
    });
  }

  revalidatePath("/operaciones/inventario");
  return { ok: true };
}

/**
 * Busca un activo por código (o ID) desde un componente cliente de forma segura.
 */
export async function buscarActivoPorCodigoAction(codigo: string) {
  // Con solo sesión, cualquier estudiante podía leer fichas patrimoniales
  // (valor, custodio) invocando la acción directamente.
  await requerirPermiso("inventario.leer");
  return await obtenerActivoPorCodigo(codigo);
}

export type EstadoOperacionActivo = { estado: "inicial" | "ok" | "no_permitido" | "invalido" | "no_encontrado" | "error" };

/**
 * Acciones rápidas del activo (ronda 4: registro de acciones / vista rápida), sin pasar por la ficha entera.
 * No hay tabla de préstamos: prestar es estado `prestado` + custodio = quien lo tiene; devolver lo deja
 * `operativo`. Cada cambio queda en la bitácora con la nota. Dar de baja pide `inventario.eliminar`.
 */
export async function operarActivo(_previo: EstadoOperacionActivo, datos: FormData): Promise<EstadoOperacionActivo> {
  const operacion = String(datos.get("operacion") ?? "") as OperacionActivo;
  const id = String(datos.get("id") ?? "");
  const responsable = String(datos.get("responsable") ?? "").trim() || null;
  const devolucion = String(datos.get("devolucion") ?? "").trim() || null;
  const nota = String(datos.get("nota") ?? "").trim().slice(0, 400) || null;
  const UUID = /^[0-9a-f-]{36}$/i;

  if (!["prestar", "devolver", "mantenimiento", "baja", "custodio"].includes(operacion) || !UUID.test(id)) return { estado: "invalido" };
  if ((operacion === "prestar" || operacion === "custodio") && (!responsable || !UUID.test(responsable))) return { estado: "invalido" };

  // Un préstamo que ya nace vencido es un error al escribir la fecha.
  if (devolucion && (!esDiaValido(devolucion) || devolucion < claveDia())) return { estado: "invalido" };

  const usuario = await requerirPermiso(operacion === "baja" ? "inventario.eliminar" : "inventario.escribir");

  try {
    const hecho = await enTransaccion((cliente) => aplicarOperacion(cliente, { id, operacion, responsable, devolucion, nota, por: usuario.id }));

    if (!hecho) return { estado: "no_encontrado" };
  } catch (error) {
    console.error("[inventario] no se pudo operar el activo", error);
    return { estado: "error" };
  }

  await registrar({ usuarioId: usuario.id, accion: `inventario.${operacion}`, entidad: "inventario_activo", entidadId: id, datos: { responsable, devolucion, nota } });
  if (operacion === "prestar" || operacion === "custodio") {
    const activo = await consultarUna<{ nombre: string }>(`SELECT nombre FROM public.inventario_activo WHERE id = $1`, [id]).catch(() => null);

    await avisar([responsable], {
      clave: operacion === "custodio" ? "activoCargo" : devolucion ? "activoPrestadoHasta" : "activoPrestado",
      valores: { activo: activo?.nombre ?? "", fecha: devolucion ? devolucion.split("-").reverse().join("/") : "" },
      tipo: "inventario", enlace: "/inicio", excepto: usuario.id,
    });
  }
  revalidatePath("/operaciones/inventario");
  revalidatePath(`/operaciones/inventario/${id}`);

  return { estado: "ok" };
}

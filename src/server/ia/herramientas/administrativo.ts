import { consultar, consultarUna } from "@/lib/db";
import { cambiarSituacionExpediente } from "@/server/expedientes/acciones";
import { asignarBeca, desvincularBeca } from "@/server/patrocinadores/acciones";

import type { Herramienta } from "./tipos";
import { FECHA, UUID_RE, formulario, frase, texto } from "./util";

/**
 * Herramientas administrativas y de dirección: patrocinadores/becas,
 * inventario institucional y situación de expedientes. Todas respetan los
 * permisos reales del usuario y reutilizan las Server Actions del módulo.
 */

const consultarPatrocinadores: Herramienta = {
  nombre: "consultar_patrocinadores",
  descripcion:
    "Lista los patrocinadores activos o busca por nombre (hasta 15), mostrando id, tipo, país y aporte mensual.",
  esquema: {
    type: "object",
    properties: {
      texto: { type: "string", description: "Parte del nombre. Opcional." },
    },
  },
  nivel: "automatica",
  permiso: "patrocinadores.leer",
  resumir: (_a, i) => frase("Consultar patrocinadores", "Check sponsors", i),
  async ejecutar(_usuario, a) {
    const q = texto(a.texto, 60);
    const filas = await consultar<{
      id: string;
      nombre: string;
      tipo: string;
      estado: string;
      monto_mensual: string | null;
    }>(
      `SELECT id, nombre, tipo, estado, monto_mensual::text
         FROM public.patrocinador
        WHERE ($1 = '' OR nombre ILIKE '%' || $1 || '%')
        ORDER BY estado = 'activo' DESC, nombre ASC
        LIMIT 15`,
      [q],
    );

    if (filas.length === 0) return { ok: true, texto: "No se encontraron patrocinadores." };

    return { ok: true, texto: JSON.stringify(filas) };
  },
};

const asignarBecaPatrocinador: Herramienta = {
  nombre: "asignar_beca_patrocinador",
  descripcion:
    "Propone asignar un patrocinador activo a un estudiante becado (con el monto mensual opcional). " +
    "Usa los IDs devueltos por buscar_estudiantes y consultar_patrocinadores.",
  esquema: {
    type: "object",
    properties: {
      estudiante_id: { type: "string", description: "UUID del becado." },
      patrocinador_id: { type: "string", description: "UUID del patrocinador activo." },
      monto: { type: "string", description: "Monto mensual (opcional, número)." },
    },
    required: ["estudiante_id", "patrocinador_id"],
  },
  nivel: "confirmacion",
  permiso: "patrocinadores.escribir",
  resumir: (_a, i) =>
    frase("Asignar patrocinador a becado", "Assign sponsor to scholarship student", i),
  async ejecutar(_usuario, a) {
    const estudianteId = texto(a.estudiante_id, 40);
    const patrocinadorId = texto(a.patrocinador_id, 40);
    const monto = texto(a.monto, 20);

    if (!UUID_RE.test(estudianteId) || !UUID_RE.test(patrocinadorId)) {
      return { ok: false, texto: "Identificadores inválidos." };
    }

    const res = await asignarBeca(
      { estado: "inicial" },
      formulario({
        estudiante: estudianteId,
        patrocinador: patrocinadorId,
        monto: monto || undefined,
      }),
    );

    if (res.estado !== "ok") {
      return { ok: false, texto: `No se pudo asignar la beca (${res.estado}).` };
    }

    return {
      ok: true,
      texto: "Beca y patrocinador asignados correctamente.",
      entidad: { tipo: "estudiante", id: estudianteId },
    };
  },
  async deshacer(_usuario, accion) {
    if (!accion.entidad_id) return false;

    const res = await desvincularBeca(
      { estado: "inicial" },
      formulario({ estudiante: accion.entidad_id }),
    );
    return res.estado === "ok";
  },
};

const consultarInventario: Herramienta = {
  nombre: "consultar_inventario",
  descripcion:
    "Busca activos del inventario institucional por nombre, código o estado (hasta 20).",
  esquema: {
    type: "object",
    properties: {
      texto: { type: "string", description: "Código o parte del nombre. Opcional." },
      estado: { type: "string", description: "Estado opcional (ej. activo, mantenimiento, baja)." },
    },
  },
  nivel: "automatica",
  permiso: "inventario.leer",
  resumir: (a, i) =>
    frase(
      `Consultar inventario${texto(a.texto, 30) ? `: ${texto(a.texto, 30)}` : ""}`,
      `Check inventory${texto(a.texto, 30) ? `: ${texto(a.texto, 30)}` : ""}`,
      i,
    ),
  async ejecutar(_usuario, a) {
    const q = texto(a.texto, 60);
    const estado = texto(a.estado, 30);

    const filas = await consultar<{
      id: string;
      codigo: string;
      nombre: string;
      categoria: string | null;
      ubicacion: string | null;
      estado: string;
    }>(
      `SELECT id, codigo, nombre, categoria, ubicacion, estado
         FROM public.inventario_activo
        WHERE ($1 = '' OR nombre ILIKE '%' || $1 || '%' OR codigo ILIKE '%' || $1 || '%')
          AND ($2 = '' OR estado = $2)
        ORDER BY updated_at DESC
        LIMIT 20`,
      [q, estado],
    );

    if (filas.length === 0) return { ok: true, texto: "No se encontraron activos en inventario." };

    return { ok: true, texto: JSON.stringify(filas) };
  },
};

const actualizarSituacionExpediente: Herramienta = {
  nombre: "actualizar_situacion_expediente",
  descripcion:
    "Propone cambiar el estado/situación de un expediente estudiantil (ej. activo, pausado, egresado, retirado). " +
    "Exige motivo si sale de activo.",
  esquema: {
    type: "object",
    properties: {
      estudiante_id: { type: "string", description: "UUID del estudiante." },
      nuevo_estado: {
        type: "string",
        enum: ["activo", "pausado", "egresado", "retirado"],
      },
      motivo: { type: "string", description: "Razón del cambio." },
      fecha: FECHA,
    },
    required: ["estudiante_id", "nuevo_estado"],
  },
  nivel: "confirmacion",
  permiso: "expedientes.escribir",
  resumir: (a, i) =>
    frase(
      `Cambiar situación del expediente a «${texto(a.nuevo_estado, 20)}»`,
      `Update student status to "${texto(a.nuevo_estado, 20)}"`,
      i,
    ),
  async ejecutar(_usuario, a) {
    const estudianteId = texto(a.estudiante_id, 40);
    const nuevoEstado = texto(a.nuevo_estado, 20);
    const motivo = texto(a.motivo, 400);
    const fecha = texto(a.fecha, 10);

    if (!UUID_RE.test(estudianteId)) return { ok: false, texto: "Id de estudiante inválido." };

    const previo = await consultarUna<{ estado: string }>(
      "SELECT estado FROM public.estudiante WHERE id = $1",
      [estudianteId],
    );

    const res = await cambiarSituacionExpediente(
      { estado: "inicial" },
      formulario({
        estudiante: estudianteId,
        nuevo_estado: nuevoEstado,
        motivo: motivo || undefined,
        fecha: fecha || undefined,
      }),
    );

    if (res.estado !== "ok") {
      return { ok: false, texto: `No se pudo cambiar la situación (${res.estado}).` };
    }

    return {
      ok: true,
      texto: `Situación del expediente actualizada a ${nuevoEstado}.`,
      entidad: { tipo: "estudiante", id: estudianteId },
      deshacer: previo ? { estado_anterior: previo.estado } : undefined,
    };
  },
  async deshacer(_usuario, accion) {
    const anterior = accion.deshacer?.estado_anterior;
    if (!accion.entidad_id || typeof anterior !== "string") return false;

    const res = await cambiarSituacionExpediente(
      { estado: "inicial" },
      formulario({
        estudiante: accion.entidad_id,
        nuevo_estado: anterior,
        motivo: "Reversión desde Elly AI",
      }),
    );
    return res.estado === "ok";
  },
};

export const HERRAMIENTAS_ADMINISTRATIVAS: readonly Herramienta[] = [
  consultarPatrocinadores,
  asignarBecaPatrocinador,
  consultarInventario,
  actualizarSituacionExpediente,
];

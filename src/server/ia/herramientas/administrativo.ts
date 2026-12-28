import { consultar, consultarUna } from "@/lib/db";
import { veDineroPatrocinio } from "@/lib/dinero-patrocinio";
import { esSalida, type ESTADOS_ESTUDIANTE } from "@/lib/expedientes";
import { ESTADOS_ACTIVO } from "@/lib/inventario";
import { cambiarSituacionExpediente } from "@/server/expedientes/acciones";
import { avancePorGrupo } from "@/server/expedientes/borradores";
import { asignarBeca, desvincularBeca } from "@/server/patrocinadores/acciones";
import { patrociniosPorDecidir } from "@/server/patrocinadores/decisiones";
import { decidirPatrocinioAction } from "@/server/patrocinadores/decisiones-acciones";

import { deBeca, deEstudiante, dePatrocinio } from "./sujetos";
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
    "Lista los patrocinadores activos o busca por nombre (hasta 15), con id, tipo y estado, y el aporte mensual si la persona puede verlo.",
  esquema: {
    type: "object",
    properties: {
      texto: { type: "string", description: "Parte del nombre. Opcional." },
    },
  },
  nivel: "automatica",
  permiso: "patrocinadores.leer",
  resumir: (_a, i) => frase("Consultar patrocinadores", "Check sponsors", i),
  async ejecutar(usuario, a) {
    const q = texto(a.texto, 60);
    const filas = await consultar<{
      id: string;
      nombre: string;
      tipo: string;
      estado: string;
      monto_mensual?: string | null;
    }>(
      `SELECT id, nombre, tipo, estado${veDineroPatrocinio(usuario) ? ", monto_mensual::text" : ""}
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
      monto: { type: "string", description: "Monto mensual (opcional, número). Solo se guarda si lo dice un dueño." },
    },
    required: ["estudiante_id", "patrocinador_id"],
  },
  nivel: "confirmacion",
  permiso: "patrocinadores.escribir",
  resumir: (_a, i) =>
    frase("Asignar patrocinador a becado", "Assign sponsor to scholarship student", i),
  sujeto: deBeca,
  async ejecutar(usuario, a) {
    const estudianteId = texto(a.estudiante_id, 40);
    const patrocinadorId = texto(a.patrocinador_id, 40);
    const monto = texto(a.monto, 20);

    if (!UUID_RE.test(estudianteId) || !UUID_RE.test(patrocinadorId)) {
      return { ok: false, texto: "Identificadores inválidos." };
    }

    // La beca que esta reemplaza: sin apuntarla, «Deshacer» dejaría al becado sin patrocinador.
    const anterior = await consultarUna<{ id: string }>(
      "SELECT id FROM public.asignacion_beca WHERE estudiante_id = $1 AND estado = 'activo'",
      [estudianteId],
    );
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
      texto: monto && !veDineroPatrocinio(usuario) ? "Beca y patrocinador asignados. El monto no se guardó: esa cifra la ponen los dueños." : "Beca y patrocinador asignados correctamente.",
      entidad: { tipo: "estudiante", id: estudianteId },
      ...(anterior && { deshacer: { beca_anterior: anterior.id } }),
    };
  },
  async deshacer(_usuario, accion) {
    if (!accion.entidad_id) return false;

    const anterior = texto(accion.deshacer?.beca_anterior, 40);

    if (anterior) {
      // El monto se lee de la beca y no se guarda en la acción de Elly, que ve más gente que el dinero.
      const beca = await consultarUna<{ patrocinador_id: string; monto: string }>(
        "SELECT patrocinador_id, monto::text AS monto FROM public.asignacion_beca WHERE id::text = $1 AND estudiante_id::text = $2",
        [anterior, accion.entidad_id],
      );
      if (!beca) return false;
      const vuelta = await asignarBeca(
        { estado: "inicial" },
        formulario({ estudiante: accion.entidad_id, patrocinador: beca.patrocinador_id, monto: beca.monto }),
      );
      return vuelta.estado === "ok";
    }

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
      estado: { type: "string", enum: [...ESTADOS_ACTIVO], description: "Opcional." },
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

const SITUACIONES = ["reclutado", "postulado", "academia_liderazgo", "activo", "inactivo", "suspendido", "graduado", "retirado"] as const satisfies readonly (typeof ESTADOS_ESTUDIANTE)[number][];

const FALTA_SITUACION: Record<string, string> = {
  motivo_requerido: "Falta el motivo: es obligatorio al salir de la Fundación o al volver a una etapa anterior.",
  faltan_datos_universidad: "Para pasar a activo le faltan la universidad, la carrera, el plan de estudios o la matrícula.",
  invalido: "Ya está en esa situación o la situación no existe.",
};

const patrociniosPendientes: Herramienta = {
  nombre: "patrocinios_por_decidir",
  descripcion: "Patrocinios abiertos de estudiantes que ya salieron de la Fundación y esperan que el dueño decida si se mantienen o se cierran.",
  esquema: { type: "object", properties: {} },
  nivel: "automatica",
  permiso: "patrocinios.decidir",
  resumir: (_a, i) => frase("Ver los patrocinios por decidir", "Check sponsorships to decide", i),
  async ejecutar() {
    const filas = await patrociniosPorDecidir();

    return { ok: true, texto: filas.length === 0 ? "No hay patrocinios por decidir." : JSON.stringify(filas) };
  },
};

const decidirPatrocinio: Herramienta = {
  nombre: "decidir_patrocinio",
  descripcion:
    "Propone mantener o cerrar el patrocinio de alguien que salió de la Fundación. Mantener: el patrocinador sigue apoyándolo aunque no esté activo. Cerrar: el apoyo termina hoy y el patrocinador puede apoyar a otra persona; no se borra nada. " +
    "El beca_id sale de patrocinios_por_decidir. Solo el dueño decide.",
  esquema: {
    type: "object",
    properties: { beca_id: { type: "string" }, decision: { type: "string", enum: ["mantener", "cerrar"] }, nota: { type: "string", description: "Por qué. Opcional." } },
    required: ["beca_id", "decision"],
  },
  nivel: "confirmacion",
  permiso: "patrocinios.decidir",
  resumir: (a, i) => (a.decision === "cerrar" ? frase("Cerrar el patrocinio", "End the sponsorship", i) : frase("Mantener el patrocinio", "Keep the sponsorship", i)),
  sujeto: dePatrocinio,
  async ejecutar(_usuario, a) {
    const beca = texto(a.beca_id, 40);
    const { estado } = await decidirPatrocinioAction({ estado: "inicial" }, formulario({ beca, decision: texto(a.decision, 10), nota: texto(a.nota, 500) || undefined }));

    if (estado === "ok") return { ok: true, texto: a.decision === "cerrar" ? "Patrocinio cerrado." : "El patrocinio se mantiene.", entidad: { tipo: "asignacion_beca", id: beca } };

    return { ok: false, texto: estado === "ya_decidido" ? "Ese patrocinio ya no está pendiente." : estado === "no_permitido" ? "Solo el dueño decide esto." : "No se pudo guardar la decisión." };
  },
};

const actualizarSituacionExpediente: Herramienta = {
  nombre: "actualizar_situacion_expediente",
  descripcion:
    "Propone cambiar el estado/situación de un expediente estudiantil . " +
    "Exige motivo si sale de la Fundación o si vuelve a una etapa anterior (por ejemplo, de graduado a reclutado): pídelo antes de proponerlo. Pasar a activo sin Academia es válido, si tiene universidad, carrera, plan y matrícula. " +
    "Al salir (inactivo, suspendido, graduado, retirado), su patrocinio se cierra solo o queda para que lo decida el dueño, según Configuración (de fábrica, el suspendido espera), se liberan sus clases de Global Effect 360 y deja de salir en las listas de sus docentes: díselo a la persona antes de confirmar. Volver a activo no lo recupera.",
  esquema: {
    type: "object",
    properties: {
      estudiante_id: { type: "string", description: "UUID del estudiante." },
      nuevo_estado: {
        type: "string",
        enum: [...SITUACIONES],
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
      `Cambiar situación del expediente a «${texto(a.nuevo_estado, 20)}»${esSalida(texto(a.nuevo_estado, 20)) ? " (sale: libera sus clases y se revisa su patrocinio)" : ""}`,
      `Update student status to "${texto(a.nuevo_estado, 20)}"${esSalida(texto(a.nuevo_estado, 20)) ? " (leaves: frees the classes and the sponsorship is reviewed)" : ""}`,
      i,
    ),
  sujeto: deEstudiante,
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
      return { ok: false, texto: FALTA_SITUACION[res.estado] ?? `No se pudo cambiar la situación (${res.estado}).` };
    }

    return {
      ok: true,
      texto: `Situación del expediente actualizada a ${nuevoEstado}.`,
      entidad: { tipo: "estudiante", id: estudianteId },
      // Una salida no se ofrece deshacer: volver a activo no reabre el patrocinio ni devuelve el cupo.
      deshacer: previo && !esSalida(nuevoEstado) ? { estado_anterior: previo.estado } : undefined,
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

/** Solo cuenta: subir, revisar y confirmar un expediente es de una persona con el papel delante. */
const avanceExpedientesPapel: Herramienta = {
  nombre: "avance_expedientes_papel",
  descripcion:
    "Dice, por grupo de becados, cuántos expedientes en papel ya están en el portal, cuántos esperan revisión, cuántos faltan, quiénes tienen cuenta y cuántos registros esperan aprobación. " +
    "Para subirlos o revisarlos la persona va a /estudiantes/expedientes/papel; para aprobar registros, a /estudiantes/expedientes/registro.",
  esquema: { type: "object", properties: {} },
  nivel: "automatica",
  permiso: "expedientes.escribir",
  resumir: (_a, i) => frase("Ver el avance de los expedientes en papel", "Check paper records progress", i),
  async ejecutar() {
    const grupos = await avancePorGrupo();

    if (grupos.length === 0) return { ok: true, texto: "Todavía no hay grupos ni expedientes." };

    return {
      ok: true,
      texto: JSON.stringify(
        grupos.map((g) => ({
          grupo: g.grupo ?? "sin grupo",
          son: g.total ?? "sin indicar",
          en_el_portal: g.enPortal,
          por_revisar: g.porRevisar,
          por_leer: g.porLeer,
          con_cuenta: g.conCuenta,
          registros_por_aprobar: g.porAprobar,
          faltan: g.faltan ?? "no se sabe: falta indicar cuántos son",
        })),
      ),
    };
  },
};

export const HERRAMIENTAS_ADMINISTRATIVAS: readonly Herramienta[] = [
  consultarPatrocinadores,
  avanceExpedientesPapel,
  asignarBecaPatrocinador,
  consultarInventario,
  actualizarSituacionExpediente,
  patrociniosPendientes,
  decidirPatrocinio,
];

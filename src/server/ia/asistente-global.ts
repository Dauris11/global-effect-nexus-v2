"use server";

import { revalidatePath } from "next/cache";

import { requerirUsuario, type UsuarioSesion } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { fechaConHora } from "@/lib/fechas";
import {
  MAXIMO_CARACTERES_PREGUNTA,
  type TurnoIA,
} from "@/lib/ia";
import {
  usuarioTieneAlgunPermiso,
  usuarioTienePermiso,
  type Permiso,
  type Rol, esRolTotal } from "@/lib/rbac";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { revisarEntrada } from "@/lib/ia-seguridad";
import {
  asegurarConversacionUsuario,
  eliminarConversacionUsuario,
  guardarMensajeEnConversacion,
  historialParaModelo,
  listarConversacionesUsuario,
  mensajesDeConversacionUsuario,
  obtenerConversacionUsuario,
  renombrarConversacionUsuario,
  tituloDePregunta,
  ultimaConversacionUsuario,
  type AmbitoIA,
  type ResumenConversacion,
} from "@/server/ia/conversaciones";
import { configDelAgente, conversarComo, miConsumo, registrarUso, type Consumo } from "@/server/ia/agente";
import { agenteDeRol } from "@/lib/ia-agentes";
import { propuestasDeConversacion } from "@/server/ia/propuestas";
import { reglamentoActual } from "@/server/ia/reglamento";
import {
  asegurarConversacion,
  conversacionDelEstudiante,
  guardarMensaje,
  instruccionesPara,
  mensajesDeConversacion,
} from "@/server/ia/estudiante";
import {
  asegurarConversacionInterna,
  conversacionInterna,
  guardarMensajeInterno,
  instruccionesInternas,
  mensajesInternos,
} from "@/server/ia/interno";

export type { ResumenConversacion } from "@/server/ia/conversaciones";

export type ModoAgente = "consultas" | "acciones";

export type AccionSugerida = {
  tipo: "navegacion";
  ruta: string;
  etiqueta: string;
  descripcion: string;
};

export type MensajeWidget = {
  id: string;
  rol: "user" | "assistant";
  contenido: string;
  hora: string;
  accion?: AccionSugerida | null;
  /** Propuestas de este chat que siguen sin decidir. */
  tarjetas?: { accionId: string; resumen: string }[];
};

export type RespuestaEnvioWidget = {
  ok: boolean;
  error?: string;
  mensaje?: MensajeWidget;
  accion?: AccionSugerida | null;
  conversacionId?: string | null;
  consumo?: Consumo;
};

/**
 * Catálogo de rutas permitidas para ejecución de acciones por rol.
 */
type DefinicionAccion = {
  identificadores: string[];
  etiqueta: string;
  descripcion: string;
  ruta: string;
  /** La misma regla que la guardia de la página: ofrecer una pantalla que
   * redirige al abrirla es un botón que «no hace nada». */
  puede: (usuario: UsuarioSesion) => boolean;
};

const conPermiso = (permiso: Permiso) => (usuario: UsuarioSesion) =>
  usuarioTienePermiso(usuario, permiso);
const conAlguno = (...permisos: Permiso[]) => (usuario: UsuarioSesion) =>
  usuarioTieneAlgunPermiso(usuario, permisos);
const soloRoles = (...roles: Rol[]) => (usuario: UsuarioSesion) =>
  esRolTotal(usuario.rol) || roles.includes(usuario.rol);
/** Calco de `requerirDocencia`. */
const daClases = (usuario: UsuarioSesion) =>
  esRolTotal(usuario.rol) || usuarioTienePermiso(usuario, "docencia.impartir");
const cualquiera = () => true;

const CATALOGO_ACCIONES: DefinicionAccion[] = [
  // Contabilidad
  {
    identificadores: ["mi dia", "cola de hoy", "pendientes de hoy"],
    etiqueta: "Mi día",
    descripcion: "Tu cola de decisiones de hoy: comprobantes por revisar, vencimientos y señales.",
    ruta: "/contabilidad",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: ["actividad del equipo", "quien hizo que", "resguardo de actividades"],
    etiqueta: "Actividad del equipo",
    descripcion: "Quién hizo qué y a qué hora, con gráficas y línea de tiempo.",
    ruta: "/configuracion/actividad",
    puede: soloRoles("owner"),
  },
  {
    identificadores: [
      "cuentas por pagar",
      "cxp",
      "facturas por pagar",
      "facturas pendientes",
      "pagar facturas",
      "vencimientos",
    ],
    etiqueta: "Cuentas por Pagar",
    descripcion: "Consulta de facturas pendientes de pago y análisis de vencimientos a 30/60/90 días.",
    ruta: "/contabilidad/cuentas-por-pagar",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: [
      "proveedores",
      "proveedor",
      "nuevo proveedor",
      "suplidores",
      "rnc",
    ],
    etiqueta: "Proveedores",
    descripcion: "Directorio de proveedores registrados, RNC/Cédula y condiciones de pago.",
    ruta: "/contabilidad/proveedores",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: [
      "asientos",
      "asientos contables",
      "libro diario",
      "diario",
      "contabilizar",
    ],
    etiqueta: "Asientos Contables",
    descripcion: "Libro diario, asientos manuales y automáticos y procesamiento hacia los libros contables.",
    ruta: "/contabilidad/asientos",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: [
      "bancos",
      "cuentas bancarias",
      "conciliacion",
      "balance bancario",
      "popular",
      "banreservas",
      "bhd",
    ],
    etiqueta: "Cuentas Bancarias",
    descripcion: "Gestión de cuentas en DOP y USD, balances disponibles y conciliación bancaria.",
    ruta: "/contabilidad/bancos",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: ["impuestos", "606", "607", "formatos dgii"],
    etiqueta: "Impuestos DGII",
    descripcion: "Formatos 606, 607, 608 y 609, liquidaciones y calendario fiscal.",
    ruta: "/contabilidad/impuestos",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: ["retenciones", "constancia de retencion"],
    etiqueta: "Retenciones",
    descripcion: "Constancias de retención de ISR e ITBIS a proveedores.",
    ruta: "/contabilidad/retenciones",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: ["activos fijos", "depreciacion"],
    etiqueta: "Activos fijos",
    descripcion: "Activos capitalizados y su depreciación mensual.",
    ruta: "/contabilidad/activos-fijos",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: ["ordenes de compra", "orden de compra"],
    etiqueta: "Órdenes de compra",
    descripcion: "Órdenes a proveedores y su aprobación.",
    ruta: "/contabilidad/ordenes-compra",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: ["terceros", "debida diligencia"],
    etiqueta: "Terceros",
    descripcion: "Personas y empresas relacionadas y su debida diligencia (Ley 155-17).",
    ruta: "/contabilidad/terceros",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: ["donaciones", "donacion", "promesa de donacion"],
    etiqueta: "Donaciones",
    descripcion: "Donaciones recibidas y promesas con su calendario de cobro.",
    ruta: "/contabilidad/donaciones",
    puede: conPermiso("contabilidad.leer"),
  },
  {
    identificadores: [
      "portal contabilidad",
      "inicio contabilidad",
      "panel contable",
    ],
    etiqueta: "Portal de Contabilidad",
    descripcion: "Vista principal del departamento financiero y métricas del mes.",
    ruta: "/contabilidad",
    puede: conPermiso("contabilidad.leer"),
  },

  // Académico & Docente
  {
    identificadores: [
      "materias",
      "mis materias",
      "asignaturas",
    ],
    etiqueta: "Materias Académicas",
    descripcion: "Catálogo de asignaturas registradas, créditos y códigos de aula.",
    ruta: "/academico/global-effect-360/materias",
    puede: conPermiso("academico.leer"),
  },
  {
    // Las notas finales de 360 se ponen aquí, así que "calificaciones" y
    // "notas" llevan a esta pantalla desde que se retiró la planilla de los
    // cursos técnicos.
    identificadores: [
      "clases 360",
      "global effect 360",
      "calificaciones",
      "calificar",
      "notas",
      "registrar notas",
    ],
    etiqueta: "Clases de Global Effect 360",
    descripcion: "Materias de Global Effect 360: docentes, inscritos, tareas y nota final.",
    ruta: "/academico/global-effect-360",
    puede: conAlguno("academico.escribir", "docencia.impartir"),
  },
  {
    identificadores: [
      "portal docente",
      "portal profesor",
      "mi portal docente",
    ],
    etiqueta: "Portal Docente",
    descripcion: "Panel de control del profesor con sus clases activas y pendientes.",
    ruta: "/portal/profesor/clases",
    puede: daClases,
  },

  // Operaciones & Administrativo
  {
    identificadores: [
      "tareas",
      "mis tareas",
      "tablero de tareas",
      "pendientes operaciones",
    ],
    etiqueta: "Mis tareas",
    descripcion: "Gestión operativa de tareas institucionales y asignaciones del equipo.",
    ruta: "/proyectos/mis-tareas",
    puede: conPermiso("operaciones.leer"),
  },
  {
    identificadores: [
      "proyectos",
      "proyectos de operaciones",
      "mis proyectos",
    ],
    etiqueta: "Proyectos de Operaciones",
    descripcion: "Seguimiento y avance de los proyectos comunitarios e institucionales.",
    ruta: "/proyectos/tablero",
    puede: conPermiso("operaciones.leer"),
  },
  {
    identificadores: [
      "solicitudes",
      "bandeja de solicitudes",
      "aprobar solicitudes",
      "mis solicitudes",
    ],
    etiqueta: "Bandeja de Solicitudes",
    descripcion: "Trámites, permisos, reembolsos y solicitudes del personal y estudiantes.",
    ruta: "/solicitudes",
    puede: cualquiera,
  },
  {
    identificadores: [
      "personal",
      "usuarios",
      "cuentas",
      "gestionar personal",
      "crear usuario",
    ],
    etiqueta: "Gestión de Personal",
    descripcion: "Administración de cuentas de usuario, roles y permisos del personal.",
    ruta: "/configuracion/personal",
    puede: conPermiso("usuarios.administrar"),
  },
  {
    identificadores: ["universidades", "universidad", "pensum", "pénsum", "carreras", "plan de estudios", "logo"],
    etiqueta: "Universidades y planes de estudios",
    descripcion: "Catálogo de universidades, carreras, planes de estudios y sus materias con créditos; reglas de calificación de cada universidad.",
    ruta: "/academico/universidades",
    puede: conPermiso("catalogo.leer"),
  },
  {
    identificadores: ["cartas", "cartas a patrocinadores", "correos a patrocinadores", "cartas mensuales"],
    etiqueta: "Cartas a patrocinadores",
    descripcion: "Cartas mensuales de los becados a sus patrocinadores: revisión, traducción y envío.",
    ruta: "/patrocinadores/cartas",
    puede: conPermiso("patrocinadores.escribir"),
  },
  {
    identificadores: ["servicios mensuales", "planilla", "servicio comunitario", "reunion mensual"],
    etiqueta: "Servicios mensuales",
    descripcion: "Planilla del mes: servicio comunitario, asistencia a la reunión y carta al patrocinador de cada becado.",
    ruta: "/operaciones/servicios-mensuales",
    puede: conPermiso("operaciones.leer"),
  },
  {
    identificadores: ["base de conocimiento", "conocimiento", "documentos del asistente", "entrenar al asistente", "configuracion ia", "parametros ia"],
    etiqueta: "Configuración de Elly AI",
    descripcion: "Parámetros, agentes, límites y base de conocimiento que usa Elly AI.",
    ruta: "/configuracion/ia?tab=conocimiento",
    puede: conPermiso("ia.conocimiento"),
  },
  {
    identificadores: [
      "expedientes",
      "estudiantes",
      "candidatos",
      "postulantes",
      "fichas",
    ],
    etiqueta: "Expedientes de Estudiantes",
    descripcion: "Fichas de postulantes y becados universitarios.",
    ruta: "/estudiantes/expedientes",
    puede: conPermiso("expedientes.leer"),
  },
  {
    identificadores: [
      "calendario gantt",
      "gantt",
      "linea de tiempo",
      "cronograma",
    ],
    etiqueta: "Cronograma Gantt",
    descripcion: "Línea de tiempo de proyectos, materias y eventos institucionales.",
    ruta: "/proyectos/linea-de-tiempo",
    puede: cualquiera,
  },
  {
    identificadores: [
      "calendario",
      "agenda",
      "eventos",
      "fechas",
    ],
    etiqueta: "Calendario Institucional",
    descripcion: "Calendario de actividades, reuniones, evaluaciones y entregas.",
    ruta: "/calendario",
    puede: cualquiera,
  },
  {
    identificadores: [
      "reportes",
      "informes",
      "estadisticas",
    ],
    etiqueta: "Reportes Institucionales",
    descripcion: "Informes de gestión, métricas financieras y avance operativo.",
    ruta: "/reportes",
    puede: cualquiera,
  },
  {
    identificadores: [
      "pendientes",
      "bandeja",
      "dashboard",
      "panel general",
      "graficas",
      "notificaciones",
      "inicio",
    ],
    etiqueta: "Inicio",
    descripcion: "Prioridades, tareas pendientes, aprobaciones y seguimiento del día.",
    ruta: "/inicio",
    puede: soloRoles("admin", "owner"),
  },
  {
    identificadores: [
      "auditoria",
      "bitacora",
      "logs",
      "registro de auditoria",
    ],
    etiqueta: "Registro de Auditoría",
    descripcion: "Bitácora inmutable de acciones realizadas en el sistema.",
    ruta: "/configuracion/auditoria",
    puede: soloRoles("owner"),
  },
  {
    identificadores: [
      "configuracion",
      "ajustes",
    ],
    etiqueta: "Configuración del Sistema",
    descripcion: "Parámetros institucionales y preferencias de la plataforma.",
    ruta: "/configuracion",
    puede: soloRoles("admin", "owner"),
  },
  {
    identificadores: [
      "anuncios",
      "landing",
      "portada web",
    ],
    etiqueta: "Anuncios de Portada",
    descripcion: "Gestión de noticias y avisos en la página principal pública.",
    ruta: "/configuracion/anuncios",
    puede: conPermiso("landing.administrar"),
  },
  {
    identificadores: [
      "patrocinadores",
      "donantes",
      "becas patrocinadas",
    ],
    etiqueta: "Patrocinadores",
    descripcion: "Relación con patrocinadores y asignación de becas a estudiantes.",
    ruta: "/patrocinadores/lista",
    puede: conPermiso("patrocinadores.leer"),
  },
];

/**
 * Busca si el mensaje del usuario corresponde a una acción navegable o ejecutable.
 */
function interpretarAccion(
  comando: string,
  usuario: UsuarioSesion,
): AccionSugerida | null {
  const normalizado = comando
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  // Solo es navegación si EMPIEZA como una orden de ir a un sitio. Sin este
  // filtro, «crea una tarea para revisar el inventario» llevaba a Inventario en
  // vez de llegar al asistente, que sí puede crearla.
  if (!/^(ir|ve|vamos|llevame|llevarme|abre|abrir|muestrame|mostrar|ver|navega|quiero ir|go to|open|show|take me)\b/.test(normalizado)) {
    return null;
  }

  // Recorrer las acciones que el rol tiene permitido ver
  for (const item of CATALOGO_ACCIONES) {
    if (!item.puede(usuario)) continue;

    for (const id of item.identificadores) {
      const idNorm = id
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

      if (normalizado.includes(idNorm)) {
        return {
          tipo: "navegacion",
          ruta: item.ruta,
          etiqueta: item.etiqueta,
          descripcion: item.descripcion,
        };
      }
    }
  }

  return null;
}

const ALIAS_ETIQUETA_HISTORICA: Record<string, string> = {
  "pendientes: tablero de tareas": "Mis tareas",
  pendientes: "Inicio",
};

/** Reconstruye la tarjeta de navegación al leer un mensaje guardado en historial. */
function inferirAccionDeMensaje(
  contenido: string,
  usuario: UsuarioSesion,
): AccionSugerida | null {
  const m = contenido.match(/^(?:Acción identificada|Identified action):\s*\*\*(.+?)\*\*\./i);
  if (!m?.[1]) return null;

  const nombre = m[1].trim();
  const buscado = ALIAS_ETIQUETA_HISTORICA[nombre.toLowerCase()] ?? nombre;
  const item = CATALOGO_ACCIONES.find(
    (a) => a.etiqueta.toLowerCase() === buscado.toLowerCase() && a.puede(usuario),
  );
  if (!item) return null;

  return {
    tipo: "navegacion",
    ruta: item.ruta,
    etiqueta: item.etiqueta,
    descripcion: item.descripcion,
  };
}

function ambitoDe(rol: Rol): AmbitoIA {
  return rol === "estudiante" ? "estudiantil" : "interno";
}

/**
 * Obtiene el historial de mensajes para el widget flotante de la cuenta en sesión.
 */
export async function obtenerHistorialWidget(
  conversacionIdPedida?: string | null,
): Promise<MensajeWidget[]> {
  const usuario = await requerirUsuario();
  if (usuario.suplantando) return [];
  const ambito = ambitoDe(usuario.rol);
  const conversacionId = conversacionIdPedida
    ? (await obtenerConversacionUsuario(usuario.id, ambito, conversacionIdPedida))?.id ?? null
    : await ultimaConversacionUsuario(usuario.id, ambito);

  if (!conversacionId) return [];

  const filas = await mensajesDeConversacionUsuario(usuario.id, ambito, conversacionId, 35);
  return filas.map((m) => ({
    id: m.id,
    rol: m.rol === "assistant" ? "assistant" : "user",
    contenido: m.contenido,
    hora: fechaConHora(m.created_at, null, usuario.idioma),
    accion: m.rol === "assistant" ? inferirAccionDeMensaje(m.contenido, usuario) : null,
  }));
}

/** Carga lista de chats + mensajes del chat activo (o el más reciente). */
export async function cargarConversacionWidget(
  conversacionIdPedida?: string | null,
): Promise<{
  conversacionId: string | null;
  mensajes: MensajeWidget[];
  conversaciones: ResumenConversacion[];
}> {
  const usuario = await requerirUsuario();
  // El historial es de la persona, no de su cuenta: quien «ve como» ella no lo lee.
  if (usuario.suplantando || !usuarioTienePermiso(usuario, "ia.usar")) {
    return { conversacionId: null, mensajes: [], conversaciones: [] };
  }

  const ambito = ambitoDe(usuario.rol);
  const conversaciones = await listarConversacionesUsuario(usuario.id, ambito, 35);

  const objetivo = conversacionIdPedida
    ? conversaciones.find((c) => c.id === conversacionIdPedida)?.id ?? null
    : conversaciones[0]?.id ?? null;

  if (!objetivo) {
    return { conversacionId: null, mensajes: [], conversaciones };
  }

  const [filas, tarjetas] = await Promise.all([
    mensajesDeConversacionUsuario(usuario.id, ambito, objetivo, 40),
    propuestasDeConversacion(usuario, objetivo).catch((error) => (console.error("[ia] propuestas del chat", error), [])),
  ]);
  const mensajes = filas.map((m): MensajeWidget => ({
    id: m.id,
    rol: m.rol === "assistant" ? "assistant" : "user",
    contenido: m.contenido,
    hora: fechaConHora(m.created_at, null, usuario.idioma),
    accion: m.rol === "assistant" ? inferirAccionDeMensaje(m.contenido, usuario) : null,
  }));

  if (tarjetas.length > 0) {
    const ultimo = mensajes.at(-1);

    if (ultimo?.rol === "assistant") ultimo.tarjetas = tarjetas;
    else mensajes.push({ id: `propuestas-${objetivo}`, rol: "assistant", contenido: "", hora: "", tarjetas });
  }

  return { conversacionId: objetivo, conversaciones, mensajes };
}

export async function listarConversacionesWidget(): Promise<ResumenConversacion[]> {
  const usuario = await requerirUsuario();
  if (usuario.suplantando || !usuarioTienePermiso(usuario, "ia.usar")) return [];

  return listarConversacionesUsuario(usuario.id, ambitoDe(usuario.rol), 35);
}

export async function eliminarConversacionWidget(
  conversacionId: string,
): Promise<{ ok: boolean; conversaciones: ResumenConversacion[] }> {
  const usuario = await requerirUsuario();
  if (usuario.suplantando) return { ok: false, conversaciones: [] };
  const ambito = ambitoDe(usuario.rol);
  const ok = await eliminarConversacionUsuario(usuario.id, ambito, conversacionId);
  const conversaciones = await listarConversacionesUsuario(usuario.id, ambito, 35);

  return { ok, conversaciones };
}

export async function renombrarConversacionWidget(
  conversacionId: string,
  titulo: string,
): Promise<{ ok: boolean }> {
  const usuario = await requerirUsuario();
  if (usuario.suplantando) return { ok: false };
  const ok = await renombrarConversacionUsuario(usuario.id, ambitoDe(usuario.rol), conversacionId, titulo);
  return { ok };
}

/**
 * Procesa y responde un mensaje enviado desde el widget flotante (por texto o voz).
 */
export async function enviarMensajeWidget({
  contenido,
  modo,
  conversacionId: conversacionPedida = null,
  nuevaConversacion = false,
}: {
  contenido: string;
  modo: ModoAgente;
  rutaActual?: string;
  conversacionId?: string | null;
  nuevaConversacion?: boolean;
}): Promise<RespuestaEnvioWidget> {
  const usuario = await requerirUsuario();
  if (usuario.suplantando || !usuarioTienePermiso(usuario, "ia.usar")) {
    return { ok: false, error: "inactivo" };
  }

  const crudo = contenido.trim();
  if (!crudo) {
    return { ok: false, error: "mensajeVacio" };
  }

  if (crudo.length > MAXIMO_CARACTERES_PREGUNTA) {
    return { ok: false, error: "mensajeLargo" };
  }

  // Aquí y no solo en `conversarComo`: la rama de «acciones» no llama al modelo
  // pero sí guarda el texto, que luego se reenvía como historial.
  const revision = revisarEntrada(crudo);
  if (!revision.ok) return { ok: false, error: "entradaInvalida" };
  const texto = revision.texto;

  const configAgente = await configDelAgente(usuario.rol);
  const puedeAccionar =
    configAgente.permiteAcciones && usuarioTienePermiso(usuario, "ia.acciones");
  const modoEfectivo: ModoAgente = puedeAccionar ? modo : "consultas";

  // Si el usuario intentó forzar acciones sin tener permiso `ia.acciones` o en un agente solo lectura:
  if (!puedeAccionar && modo === "acciones") {
    return {
      ok: true,
      mensaje: {
        id: crypto.randomUUID(),
        rol: "assistant",
        contenido:
          usuario.idioma === "en"
            ? "Your account or role is configured for Q&A mode only. Action mode requires the AI actions permission in Settings."
            : "Tu cuenta o rol está configurado solo en modo Consultas. Para ejecutar acciones con Elly AI se requiere el permiso correspondiente en Configuración.",
        hora: fechaConHora(new Date(), null, usuario.idioma),
      },
    };
  }

  // Si estamos en modo ACCIONES:
  let accionDetectada: AccionSugerida | null = null;
  if (modoEfectivo === "acciones") {
    accionDetectada = interpretarAccion(texto, usuario);
  }

  let respuestaTexto = "";
  const ambito = ambitoDe(usuario.rol);
  const previaObjetivo = nuevaConversacion
    ? null
    : (await obtenerConversacionUsuario(usuario.id, ambito, conversacionPedida))?.id ?? null;
  let conversacionFinalId: string | null = previaObjetivo;

  // 1. Caso: Modo Acción con acción detectada
  if (modoEfectivo === "acciones" && accionDetectada) {
    respuestaTexto =
      usuario.idioma === "en"
        ? `Identified action: **${accionDetectada.etiqueta}**.\n\n${accionDetectada.descripcion}\n\nClick the button below to navigate to this screen.`
        : `Acción identificada: **${accionDetectada.etiqueta}**.\n\n${accionDetectada.descripcion}\n\nPuedes pulsar el botón de abajo para ir directamente a este módulo.`;

    const guardada = await asegurarConversacionUsuario(
      usuario.id,
      ambito,
      previaObjetivo,
      tituloDePregunta(texto),
    );
    if (guardada) {
      conversacionFinalId = guardada.id;
      await guardarMensajeEnConversacion(guardada.id, "user", texto);
      await guardarMensajeEnConversacion(guardada.id, "assistant", respuestaTexto);
    }
  } else if (usuario.rol === "estudiante") {
    // 2. Caso: Estudiante (Consultas con base de conocimiento)
    const estudiante = await estudianteDeUsuario(usuario.id);
    const historial = previaObjetivo
      ? await mensajesDeConversacionUsuario(usuario.id, "estudiantil", previaObjetivo, 15)
      : [];

    const instruccionesBase = await instruccionesPara(
      estudiante,
      usuario.idioma,
    );
    const instruccionesCompletas = `${instruccionesBase}\n\n${await reglamentoActual()}`;

    const turnos: TurnoIA[] = [
      ...historial.map((h) => ({
        rol: (h.rol === "assistant" ? "assistant" : "user") as "user" | "assistant",
        contenido: h.contenido,
      })),
      { rol: "user", contenido: texto },
    ];

    const res = await conversarComo(usuario, instruccionesCompletas, turnos, previaObjetivo);

    if (res.estado === "cuota") return { ok: false, error: "cuota" };
    if (res.estado === "limite") return { ok: false, error: "limite" };
    if (res.estado === "entrada_invalida") return { ok: false, error: "entradaInvalida" };

    if (res.estado === "ok") {
      respuestaTexto = res.texto;
    } else {
      // Fallback semántico institucional cuando la clave de IA no está configurada en local
      respuestaTexto = responderConsultaEstudiantilFallback(
        texto,
        estudiante.nombre,
        usuario.idioma,
      );
    }

    const guardada = await asegurarConversacionUsuario(
      usuario.id,
      "estudiantil",
      previaObjetivo,
      tituloDePregunta(texto),
    );

    if (guardada) {
      conversacionFinalId = guardada.id;
      await guardarMensajeEnConversacion(guardada.id, "user", texto);
      await guardarMensajeEnConversacion(guardada.id, "assistant", respuestaTexto);
      if (res.estado !== "ok" && !("uso" in res && res.uso)) {
        await registrarUso(
          { id: usuario.id, rol: usuario.rol },
          agenteDeRol(usuario.rol),
          guardada.id,
          {
            modelo: "offline-fallback",
            entrada: Math.ceil(texto.length / 4),
            salida: Math.ceil(respuestaTexto.length / 4),
            cache: 0,
            latenciaMs: 100,
          },
        ).catch(() => {});
      }
    }
  } else {
    // 3. Caso: Personal institucional (Consultas o Acciones sin coincidencia directa)
    const historial = previaObjetivo
      ? await historialParaModelo(usuario, "interno", previaObjetivo)
      : [];

    const instruccionesBase = await instruccionesInternas(
      usuario,
      usuario.idioma,
    );
    const instruccionesCompletas = `${instruccionesBase}\n\n${await reglamentoActual()}\n\nModo actual del asistente: ${modoEfectivo}. Si el usuario pide una acción que no puedes ejecutar directamente, indícale en qué menú o pantalla se realiza.`;

    const turnos: TurnoIA[] = [
      ...historial.map((h) => ({
        rol: (h.rol === "assistant" ? "assistant" : "user") as "user" | "assistant",
        contenido: h.contenido,
      })),
      { rol: "user", contenido: texto },
    ];

    const res = await conversarComo(usuario, instruccionesCompletas, turnos, previaObjetivo);

    if (res.estado === "cuota") return { ok: false, error: "cuota" };
    if (res.estado === "limite") return { ok: false, error: "limite" };
    if (res.estado === "entrada_invalida") return { ok: false, error: "entradaInvalida" };

    if (res.estado === "ok") {
      respuestaTexto = res.texto;
    } else {
      // Fallback semántico para el departamento
      respuestaTexto = responderConsultaInternaFallback(
        texto,
        usuario.rol,
        usuario.nombre,
        modoEfectivo,
        usuario.idioma,
      );
    }

    const guardada = await asegurarConversacionUsuario(
      usuario.id,
      "interno",
      previaObjetivo,
      tituloDePregunta(texto),
    );

    if (guardada) {
      conversacionFinalId = guardada.id;
      await guardarMensajeEnConversacion(guardada.id, "user", texto);
      await guardarMensajeEnConversacion(guardada.id, "assistant", respuestaTexto);
      if (res.estado !== "ok" && !("uso" in res && res.uso)) {
        await registrarUso(
          { id: usuario.id, rol: usuario.rol },
          agenteDeRol(usuario.rol),
          guardada.id,
          {
            modelo: "offline-fallback",
            entrada: Math.ceil(texto.length / 4),
            salida: Math.ceil(respuestaTexto.length / 4),
            cache: 0,
            latenciaMs: 100,
          },
        ).catch(() => {});
      }
    }
  }

  const consumoActual = await miConsumo({ id: usuario.id, rol: usuario.rol }).catch(() => undefined);

  // Notificar actualización de vistas de chat
  revalidatePath("/chat-ia");
  revalidatePath("/portal/estudiante/chat");

  return {
    ok: true,
    conversacionId: conversacionFinalId,
    consumo: consumoActual,
    mensaje: {
      id: crypto.randomUUID(),
      rol: "assistant",
      contenido: respuestaTexto,
      hora: fechaConHora(new Date(), null, usuario.idioma),
      accion: accionDetectada,
    },
    accion: accionDetectada,
  };
}

/**
 * Detecta si lo escrito es una orden de navegación («abre la tesorería»). No usa
 * el modelo: es una coincidencia de palabras, así que responde al instante y
 * funciona aunque no haya clave de IA.
 */
export async function sugerirNavegacion(
  comando: string,
): Promise<AccionSugerida | null> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "ia.usar") || !usuarioTienePermiso(usuario, "ia.acciones")) {
    return null;
  }

  return interpretarAccion(comando.slice(0, MAXIMO_CARACTERES_PREGUNTA), usuario);
}

/**
 * Limpia los mensajes de la conversación indicada (o la más reciente si no se indica).
 */
export async function limpiarHistorialWidget(
  conversacionId?: string | null,
): Promise<{ ok: boolean }> {
  const usuario = await requerirUsuario();
  if (usuario.suplantando) return { ok: false };
  const ambito = ambitoDe(usuario.rol);
  const objetivo = conversacionId
    ? (await obtenerConversacionUsuario(usuario.id, ambito, conversacionId))?.id ?? null
    : await ultimaConversacionUsuario(usuario.id, ambito);

  if (objetivo) {
    await consultar("DELETE FROM mensaje_ia WHERE conversacion_id = $1", [objetivo]);
  }

  return { ok: true };
}

/**
 * Fallback semántico para estudiantes cuando no hay clave API de Anthropic configurada.
 */
function responderConsultaEstudiantilFallback(
  pregunta: string,
  nombre: string,
  idioma: "es" | "en",
): string {
  const p = pregunta.toLowerCase();

  if (p.includes("regla") || p.includes("requisito") || p.includes("beca")) {
    return idioma === "en"
      ? `Hello ${nombre}. The scholarship regulations require:\n- Maintain a GPA of at least 3.00 / 4.00.\n- Minimum 80% class and workshop attendance.\n- Complete the monthly community service task (hours are not counted).\n- Attendance at monthly meetings.`
      : `Hola ${nombre}. Las normativas de la beca de la Fundación Global Effect establecen:\n- Mantener un índice académico (GPA) igual o superior a 3.00 / 4.00.\n- Mínimo 80% de asistencia obligatoria a clases y talleres.\n- Cumplir la tarea de servicio comunitario del mes (no se cuentan horas).\n- Asistir a las reuniones generales mensuales de la Fundación.`;
  }

  if (p.includes("servicio") || p.includes("hora")) {
    return idioma === "en"
      ? `Community service means completing one task each month; hours are not counted. Upload your evidence in «Monthly service» and administration reviews it.`
      : `El servicio comunitario es cumplir una tarea al mes; no se cuentan horas. Sube tu evidencia en «Servicio mensual» y Administración la revisa.`;
  }

  if (p.includes("reprob") || p.includes("perder") || p.includes("bajo")) {
    return idioma === "en"
      ? `If you fail a subject or your GPA drops below the minimum, administration is notified and follows up with you. Any consequence is decided by the Foundation, case by case.`
      : `Si repruebas una materia o tu índice baja del mínimo, Administración recibe el aviso y te da seguimiento. Las consecuencias las decide la Fundación, caso por caso.`;
  }

  if (p.includes("solicitud") || p.includes("carta") || p.includes("permiso") || p.includes("cita")) {
    return idioma === "en"
      ? `To request study certificates, recommendation letters, or appointments with administration, go to «My requests» in your student portal.`
      : `Para cartas de estudio, constancias, permisos o citas con administración, puedes solicitarlas directamente desde la sección «Mis solicitudes» en tu portal de estudiante.`;
  }

  return idioma === "en"
    ? `I'm your assistant at Fundación Global Effect. You can ask me about your scholarship rules, grades, schedule, or community service.`
    : `Soy tu asistente de la Fundación Global Effect. Puedes consultarme sobre los requisitos de tu beca, materias, calificaciones, servicio comunitario o trámites de solicitudes.`;
}

/**
 * Fallback semántico para personal interno y otros departamentos.
 */
function responderConsultaInternaFallback(
  pregunta: string,
  rol: Rol,
  nombre: string,
  modo: ModoAgente,
  idioma: "es" | "en",
): string {
  const p = pregunta.toLowerCase();

  if (rol === "contabilidad") {
    if (p.includes("retencion") || p.includes("dgii") || p.includes("itbis") || p.includes("isr")) {
      return idioma === "en"
        ? `In Accounting, DGII withholdings apply: 100% ITBIS on physical persons for services, 10% ISR on professional services, and 2% on technical services.`
        : `En Contabilidad se aplican las retenciones de la DGII: 100% de ITBIS en servicios prestados por personas físicas, 10% de ISR para honorarios profesionales y 2% para servicios técnicos.`;
    }
    if (p.includes("cxp") || p.includes("pagar") || p.includes("factura")) {
      return idioma === "en"
        ? `Accounts Payable (CxP) are classified into 30, 60, and 90+ days. In Action Mode you can say "Take me to Accounts Payable" to inspect pending invoices.`
        : `Las Cuentas por Pagar (CxP) están categorizadas a 30, 60 y 90+ días. En Modo Acciones puedes decir "Llévame a Cuentas por Pagar" para gestionarlas directamente.`;
    }
  }

  if (rol === "docente") {
    if (p.includes("nota") || p.includes("calific") || p.includes("escala")) {
      return idioma === "en"
        ? `The academic grading scale goes from 0 to 100: A (90-100), B (80-89), C (70-79, risk), and F (<70, fail).`
        : `La escala de calificaciones es de 0 a 100 puntos: A (90-100 Excelente), B (80-89 Buena), C (70-79 En riesgo) y F (<70 Reprobada).`;
    }
  }

  if (modo === "acciones") {
    return idioma === "en"
      ? `Action mode active for ${nombre} (${rol}). You can ask me to navigate to any module by voice or text (e.g., "Take me to Accounts Payable", "Open Tasks", "Go to Grades").`
      : `Modo de acciones activo para ${nombre} (${rol}). Puedes indicarme un comando por voz o texto (por ejemplo: «Llévame a Cuentas por Pagar», «Abrir tareas», «Ver calificaciones»).`;
  }

  return idioma === "en"
    ? `Institutional assistant active for ${nombre} (${rol}). Feel free to ask about Foundation metrics, departmental procedures, or switch to Action Mode.`
    : `Asistente institucional activo para ${nombre} (${rol}). Puedes consultarme sobre métricas de la Fundación, normativas de tu departamento o cambiar al Modo Acciones para navegar.`;
}

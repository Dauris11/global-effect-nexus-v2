import { consultar, consultarUna } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { hayClaveIA, modeloIA, proveedorActivo } from "@/lib/modelo-ia";
import { esRol, type Rol } from "@/lib/rbac";
import { parametros } from "@/server/parametros/consultas";

/**
 * Lecturas del tablero de Elly AI. Solo metadatos de uso y de acciones: el
 * CONTENIDO de las conversaciones no sale de aquí. Dirección ve cuánto y cómo se
 * usa, no qué le preguntó cada persona al asistente.
 */

export const INICIO_MES_RD =
  "(date_trunc('month', now() AT TIME ZONE 'America/Santo_Domingo') AT TIME ZONE 'America/Santo_Domingo')";
const HOY_RD = "(now() AT TIME ZONE 'America/Santo_Domingo')::date";

export type ResumenMes = {
  llamadas: number;
  tokens: number;
  costo: number | null;
  personas: number;
};

export type ResumenMesDetalle = ResumenMes & {
  tokensEntrada: number;
  tokensSalida: number;
  tokensCache: number;
  conversaciones: number;
  /**
   * Preguntas que la gente le hizo a Elly este mes. NO sale de `ai_uso`: muchas respuestas (atajos de acción,
   * consultas directas a la base, el modo sin clave) no llaman al modelo y no gastan tokens, y el medidor marcaba 0
   * con Elly en uso (ronda 4).
   */
  consultas: number;
  accionesPropuestas: number;
  accionesEjecutadas: number;
};

export async function resumenDelMes(): Promise<ResumenMes> {
  const fila = await consultarUna<{
    llamadas: string;
    tokens: string;
    costo: string | null;
    personas: string;
  }>(
    `SELECT count(*) AS llamadas,
            COALESCE(SUM(tokens_entrada + tokens_salida), 0) AS tokens,
            SUM(costo_usd) AS costo,
            count(DISTINCT usuario_id) AS personas
       FROM ai_uso WHERE created_at >= ${INICIO_MES_RD}`,
  );

  return {
    llamadas: Number(fila?.llamadas ?? 0),
    tokens: Number(fila?.tokens ?? 0),
    costo: fila?.costo === null || fila?.costo === undefined ? null : Number(fila.costo),
    personas: Number(fila?.personas ?? 0),
  };
}

export async function resumenDelMesDetalle(): Promise<ResumenMesDetalle> {
  const [uso, convs, acciones] = await Promise.all([
    consultarUna<{
      llamadas: string;
      tokens: string;
      entrada: string;
      salida: string;
      cache: string;
      costo: string | null;
      personas: string;
    }>(
      `SELECT count(*) AS llamadas,
              COALESCE(SUM(tokens_entrada + tokens_salida), 0) AS tokens,
              COALESCE(SUM(tokens_entrada), 0) AS entrada,
              COALESCE(SUM(tokens_salida), 0) AS salida,
              COALESCE(SUM(tokens_cache), 0) AS cache,
              SUM(costo_usd) AS costo,
              count(DISTINCT usuario_id) AS personas
         FROM ai_uso WHERE created_at >= ${INICIO_MES_RD}`,
    ),
    // Solo se cuentan filas: el contenido de los mensajes no se lee (ver arriba). `personas` une a quien preguntó,
    // a quien gastó tokens y a quien pidió una acción, para no dejar fuera las respuestas sin modelo.
    consultarUna<{ n: string; consultas: string; personas: string }>(
      `SELECT (SELECT count(*) FROM conversacion_ia WHERE updated_at >= ${INICIO_MES_RD}) AS n,
              (SELECT count(*) FROM mensaje_ia
                WHERE rol = 'user' AND created_at >= ${INICIO_MES_RD}) AS consultas,
              (SELECT count(DISTINCT quien) FROM (
                 SELECT c.usuario_id AS quien
                   FROM mensaje_ia m JOIN conversacion_ia c ON c.id = m.conversacion_id
                  WHERE m.rol = 'user' AND m.created_at >= ${INICIO_MES_RD}
                 UNION SELECT usuario_id FROM ai_uso WHERE created_at >= ${INICIO_MES_RD}
                 UNION SELECT usuario_id FROM ai_accion WHERE created_at >= ${INICIO_MES_RD}
               ) q WHERE quien IS NOT NULL) AS personas`,
    ),
    consultarUna<{ propuestas: string; ejecutadas: string }>(
      `SELECT count(*) AS propuestas,
              count(*) FILTER (WHERE estado = 'ejecutada' AND deshecha_el IS NULL) AS ejecutadas
         FROM ai_accion
        WHERE created_at >= ${INICIO_MES_RD}`,
    ),
  ]);

  return {
    llamadas: Number(uso?.llamadas ?? 0),
    tokens: Number(uso?.tokens ?? 0),
    tokensEntrada: Number(uso?.entrada ?? 0),
    tokensSalida: Number(uso?.salida ?? 0),
    tokensCache: Number(uso?.cache ?? 0),
    costo: uso?.costo === null || uso?.costo === undefined ? null : Number(uso.costo),
    personas: Number(convs?.personas ?? uso?.personas ?? 0),
    conversaciones: Number(convs?.n ?? 0),
    consultas: Number(convs?.consultas ?? 0),
    accionesPropuestas: Number(acciones?.propuestas ?? 0),
    accionesEjecutadas: Number(acciones?.ejecutadas ?? 0),
  };
}

export type FilaConsumo = { clave: string; llamadas: number; tokens: number; costo: number | null };

async function agrupado(columna: "agente_clave" | "modelo" | "rol"): Promise<FilaConsumo[]> {
  // `columna` sale de una lista cerrada de arriba, nunca de la petición.
  const filas = await consultar<{ clave: string; llamadas: string; tokens: string; costo: string | null }>(
    `SELECT COALESCE(${columna}, '—') AS clave, count(*) AS llamadas,
            SUM(tokens_entrada + tokens_salida) AS tokens, SUM(costo_usd) AS costo
       FROM ai_uso WHERE created_at >= ${INICIO_MES_RD}
      GROUP BY 1 ORDER BY tokens DESC`,
  );

  return filas.map((f) => ({
    clave: f.clave,
    llamadas: Number(f.llamadas),
    tokens: Number(f.tokens),
    costo: f.costo === null ? null : Number(f.costo),
  }));
}

export const consumoPorAgente = () => agrupado("agente_clave");
export const consumoPorModelo = () => agrupado("modelo");
export const consumoPorRol = () => agrupado("rol");

export async function consumoPorDia(dias = 14) {
  const filas = await consultar<{ dia: string; tokens: string }>(
    `SELECT d::date::text AS dia,
            COALESCE(SUM(u.tokens_entrada + u.tokens_salida), 0) AS tokens
       FROM generate_series(${HOY_RD} - ($1::int - 1), ${HOY_RD}, '1 day') d
       LEFT JOIN ai_uso u ON (u.created_at AT TIME ZONE 'America/Santo_Domingo')::date = d::date
      GROUP BY 1 ORDER BY 1`,
    [dias],
  );

  return filas.map((f) => ({ dia: f.dia, tokens: Number(f.tokens) }));
}

export async function mayoresConsumidores(limite = 8) {
  const filas = await consultar<{ nombre: string; rol: string; tokens: string; costo: string | null }>(
    `SELECT COALESCE(us.nombre, '—') AS nombre, u.rol,
            SUM(u.tokens_entrada + u.tokens_salida) AS tokens, SUM(u.costo_usd) AS costo
       FROM ai_uso u LEFT JOIN usuario us ON us.id = u.usuario_id
      WHERE u.created_at >= ${INICIO_MES_RD}
      GROUP BY us.nombre, u.rol ORDER BY tokens DESC LIMIT $1`,
    [limite],
  );

  return filas.map((f) => ({
    nombre: f.nombre,
    rol: f.rol,
    tokens: Number(f.tokens),
    costo: f.costo === null ? null : Number(f.costo),
  }));
}

export type LimiteConsumoUsuario = {
  usuarioId: string;
  nombre: string;
  email: string;
  rol: Rol;
  llamadas: number;
  conversaciones: number;
  tokensEntrada: number;
  tokensSalida: number;
  tokensMes: number;
  costo: number | null;
  topeUsuario: number | null;
  topeRol: number | null;
  topeEfectivo: number | null;
  avisoPct: number;
  anuladaHasta: string | null;
};

/**
 * Todos los usuarios activos con su consumo del mes en RD, número de chats y
 * límite vigente (cuota individual o cuota de su rol). Sirve para el reporte del
 * propietario y para configurar límites por persona.
 */
export async function consumoYLimitesPorUsuario(): Promise<LimiteConsumoUsuario[]> {
  const filas = await consultar<{
    usuario_id: string;
    nombre: string;
    email: string;
    rol: string;
    llamadas: string;
    conversaciones: string;
    tokens_entrada: string;
    tokens_salida: string;
    tokens_mes: string;
    costo: string | null;
    tope_usuario: string | null;
    tope_rol: string | null;
    aviso_usuario: number | null;
    aviso_rol: number | null;
    anulada_usuario: string | null;
    anulada_rol: string | null;
  }>(
    `SELECT u.id AS usuario_id,
            u.nombre,
            u.email::text AS email,
            r.nombre AS rol,
            COALESCE(uso.llamadas, 0) AS llamadas,
            COALESCE(conv.total, 0) AS conversaciones,
            COALESCE(uso.entrada, 0) AS tokens_entrada,
            COALESCE(uso.salida, 0) AS tokens_salida,
            COALESCE(uso.tokens, 0) AS tokens_mes,
            uso.costo,
            cu.tokens_mes::text AS tope_usuario,
            cr.tokens_mes::text AS tope_rol,
            cu.aviso_pct AS aviso_usuario,
            cr.aviso_pct AS aviso_rol,
            cu.anulada_hasta::text AS anulada_usuario,
            cr.anulada_hasta::text AS anulada_rol
       FROM usuario u
       JOIN rol r ON r.id = u.rol_id
       LEFT JOIN LATERAL (
         SELECT count(*) AS llamadas,
                SUM(tokens_entrada) AS entrada,
                SUM(tokens_salida) AS salida,
                SUM(tokens_entrada + tokens_salida) AS tokens,
                SUM(costo_usd) AS costo
           FROM ai_uso a
          WHERE a.usuario_id = u.id
            AND a.created_at >= ${INICIO_MES_RD}
       ) uso ON true
       LEFT JOIN LATERAL (
         SELECT count(*) AS total
           FROM conversacion_ia c
          WHERE c.usuario_id = u.id
       ) conv ON true
       LEFT JOIN ai_cuota cu ON cu.usuario_id = u.id
       LEFT JOIN ai_cuota cr ON cr.rol = r.nombre
      WHERE u.activo = true
      ORDER BY COALESCE(uso.tokens, 0) DESC, u.nombre ASC`,
  );

  const ahora = Date.now();

  return filas.flatMap((f) => {
    if (!esRol(f.rol)) return [];

    const tieneUsuario = f.tope_usuario !== null;
    const topeUsuario = f.tope_usuario !== null ? Number(f.tope_usuario) : null;
    const topeRol = f.tope_rol !== null ? Number(f.tope_rol) : null;
    const anuladaRaw = tieneUsuario ? f.anulada_usuario : f.anulada_rol;
    const anuladaActiva = Boolean(anuladaRaw && new Date(anuladaRaw).getTime() > ahora);

    return [
      {
        usuarioId: f.usuario_id,
        nombre: f.nombre,
        email: f.email,
        rol: f.rol,
        llamadas: Number(f.llamadas),
        conversaciones: Number(f.conversaciones),
        tokensEntrada: Number(f.tokens_entrada),
        tokensSalida: Number(f.tokens_salida),
        tokensMes: Number(f.tokens_mes),
        costo: f.costo === null ? null : Number(f.costo),
        topeUsuario,
        topeRol,
        topeEfectivo: anuladaActiva ? null : (topeUsuario ?? topeRol),
        avisoPct: (tieneUsuario ? f.aviso_usuario : f.aviso_rol) ?? 80,
        anuladaHasta: anuladaActiva ? anuladaRaw : null,
      },
    ];
  });
}

export type CuotaFila = {
  id: string;
  alcance: "rol" | "usuario";
  quien: string;
  tokensMes: number;
  avisoPct: number;
  anuladaHasta: string | null;
};

export async function cuotas(): Promise<CuotaFila[]> {
  const filas = await consultar<{
    id: string;
    rol: string | null;
    nombre: string | null;
    tokens_mes: string;
    aviso_pct: number;
    anulada_hasta: string | null;
  }>(
    `SELECT c.id, c.rol, u.nombre, c.tokens_mes, c.aviso_pct, c.anulada_hasta::text
       FROM ai_cuota c LEFT JOIN usuario u ON u.id = c.usuario_id
      ORDER BY c.rol NULLS LAST, u.nombre`,
  );

  return filas.map((f) => ({
    id: f.id,
    alcance: f.rol ? "rol" : "usuario",
    quien: f.rol ?? f.nombre ?? "—",
    tokensMes: Number(f.tokens_mes),
    avisoPct: f.aviso_pct,
    anuladaHasta: f.anulada_hasta,
  }));
}

export type PrecioFila = {
  modelo: string;
  entrada: number;
  salida: number;
  cache: number;
  vigenteDesde: string;
};

export async function precios(): Promise<PrecioFila[]> {
  const filas = await consultar<{
    modelo: string;
    usd_entrada_mtok: string;
    usd_salida_mtok: string;
    usd_cache_lectura_mtok: string;
    vigente_desde: string;
  }>(`SELECT modelo, usd_entrada_mtok, usd_salida_mtok, usd_cache_lectura_mtok, vigente_desde::text
        FROM ai_precio_modelo ORDER BY modelo`);

  return filas.map((f) => ({
    modelo: f.modelo,
    entrada: Number(f.usd_entrada_mtok),
    salida: Number(f.usd_salida_mtok),
    cache: Number(f.usd_cache_lectura_mtok),
    vigenteDesde: f.vigente_desde,
  }));
}

export type AgenteFila = {
  clave: string;
  roles: string[];
  instrucciones: string | null;
  modelo: string | null;
  maxTokens: number | null;
  limiteHora: number;
  permiteAcciones: boolean;
  maxPasosAccion: number;
  estiloRespuesta: "conciso" | "normal" | "detallado";
  activo: boolean;
};

export async function agentes(): Promise<AgenteFila[]> {
  const filas = await consultar<{
    clave: string;
    roles: string[];
    instrucciones: string | null;
    modelo: string | null;
    max_tokens: number | null;
    limite_hora: number;
    permite_acciones: boolean | null;
    max_pasos_accion: number | null;
    estilo_respuesta: string | null;
    activo: boolean;
  }>(`SELECT clave, roles, instrucciones, modelo, max_tokens, limite_hora,
             permite_acciones, max_pasos_accion, estilo_respuesta, activo
        FROM ai_agente ORDER BY clave`);

  return filas.map((f) => ({
    clave: f.clave,
    roles: f.roles,
    instrucciones: f.instrucciones,
    modelo: f.modelo,
    maxTokens: f.max_tokens,
    limiteHora: f.limite_hora,
    permiteAcciones: f.permite_acciones ?? f.clave !== "agente_estudiante",
    maxPasosAccion: f.max_pasos_accion ?? 8,
    estiloRespuesta:
      f.estilo_respuesta === "conciso" || f.estilo_respuesta === "detallado"
        ? f.estilo_respuesta
        : "normal",
    activo: f.activo,
  }));
}

export type AccionReciente = {
  id: string;
  cuando: string;
  persona: string;
  agente: string;
  herramienta: string;
  estado: string;
  reversible: boolean;
  deshecha: boolean;
};

export async function accionesRecientes(limite = 15): Promise<AccionReciente[]> {
  const filas = await consultar<{
    id: string;
    created_at: string;
    nombre: string | null;
    agente_clave: string | null;
    herramienta: string;
    estado: string;
    reversible: boolean;
    deshecha_el: string | null;
  }>(
    `SELECT a.id, a.created_at::text, u.nombre, a.agente_clave, a.herramienta,
            a.estado, a.reversible, a.deshecha_el::text
       FROM ai_accion a LEFT JOIN usuario u ON u.id = a.usuario_id
      ORDER BY a.created_at DESC LIMIT $1`,
    [limite],
  );

  return filas.map((f) => ({
    id: f.id,
    cuando: f.created_at,
    persona: f.nombre ?? "—",
    agente: f.agente_clave ?? "—",
    herramienta: f.herramienta,
    estado: f.estado,
    reversible: f.reversible,
    deshecha: Boolean(f.deshecha_el),
  }));
}

export type DocumentoConocimiento = {
  documentoId: string;
  titulo: string;
  fuente: string | null;
  version: string | null;
  agentes: string[];
  fragmentos: number;
  verificadoEl: string | null;
  sinVerificar: boolean;
  activo: boolean;
};

/** Un documento = los fragmentos que comparten `fuente_id`. */
export async function documentosDeConocimiento(
  agentesVisibles: readonly string[] | null,
): Promise<DocumentoConocimiento[]> {
  const dias = Number((await parametros())["asistente.dias_sin_verificar"]);
  // Los agentes se leen con una subconsulta y no con array_agg(agentes)[1]: agregar
  // arreglos da uno bidimensional, indexar con [1] devuelve NULL y la página
  // reventaba al recorrerlos.
  const filas = await consultar<{
    documento_id: string;
    titulo: string | null;
    fuente: string | null;
    version: string | null;
    agentes: string[];
    fragmentos: string;
    verificado_el: string | null;
    sin_verificar: boolean;
    activo: boolean;
  }>(
    `SELECT fuente_id AS documento_id, max(titulo) AS titulo, max(fuente) AS fuente,
            max(version) AS version,
            -- Los agentes son iguales en todos los fragmentos del documento.
            (SELECT g.agentes FROM fragmento_conocimiento g
              WHERE g.fuente_id = fragmento_conocimiento.fuente_id
              ORDER BY g.orden, g.created_at LIMIT 1) AS agentes,
            count(*) AS fragmentos, max(verificado_el)::text AS verificado_el,
            (max(verificado_el) IS NULL
               OR max(verificado_el) < current_date - $2::int) AS sin_verificar,
            bool_and(activo) AS activo
       FROM fragmento_conocimiento
      WHERE fuente_id IS NOT NULL
        AND ($1::text[] IS NULL OR agentes && $1::text[])
      GROUP BY fuente_id ORDER BY max(created_at) DESC`,
    [agentesVisibles ? [...agentesVisibles] : null, dias],
  );

  return filas.map((f) => ({
    documentoId: f.documento_id,
    titulo: f.titulo ?? "—",
    fuente: f.fuente,
    version: f.version,
    agentes: f.agentes ?? [],
    fragmentos: Number(f.fragmentos),
    verificadoEl: f.verificado_el,
    sinVerificar: f.sin_verificar,
    activo: f.activo,
  }));
}

export type DocumentoEditable = {
  documentoId: string;
  titulo: string;
  fuente: string;
  version: string;
  vigenteHasta: string;
  verificadoEl: string;
  agentes: string[];
  texto: string;
};

/**
 * Un documento listo para editar: los fragmentos se vuelven a unir por `orden`
 * (separados por línea en blanco, que es como `trocear` los cortó). Los
 * documentos anteriores a la 0091 se numeraron por orden físico de inserción;
 * quien edita ve el texto completo antes de guardar.
 */
export async function documentoParaEditar(
  documentoId: string,
): Promise<DocumentoEditable | null> {
  const filas = await consultar<{
    titulo: string | null;
    fuente: string | null;
    version: string | null;
    agentes: string[];
    vigente_hasta: string | null;
    verificado_el: string | null;
    contenido: string;
  }>(
    `SELECT titulo, fuente, version, agentes, contenido,
            vigente_hasta::text AS vigente_hasta, verificado_el::text AS verificado_el
       FROM fragmento_conocimiento
      WHERE fuente_id = $1 AND fuente_tipo = 'documento'
      ORDER BY orden, created_at, id`,
    [documentoId],
  );

  const primera = filas[0];

  if (!primera) return null;

  return {
    documentoId,
    titulo: primera.titulo ?? "",
    fuente: primera.fuente ?? "",
    version: primera.version ?? "",
    vigenteHasta: primera.vigente_hasta ?? "",
    verificadoEl: primera.verificado_el ?? "",
    agentes: primera.agentes,
    texto: filas.map((f) => f.contenido).join("\n\n"),
  };
}

export type ModuloUsoIA =
  | "contabilidad"
  | "academico"
  | "expedientes"
  | "operaciones"
  | "calendario"
  | "conocimiento"
  | "documentos"
  | "otros";

const MODULO_DE_HERRAMIENTA: Record<string, ModuloUsoIA> = {
  comprobantes_pendientes: "contabilidad",
  senales_contables: "contabilidad",
  resumen_gasto: "contabilidad",
  catalogos_contables: "contabilidad",
  consultar_cxp: "contabilidad",
  resumen_financiero_contable: "contabilidad",
  registrar_recibo: "contabilidad",
  contabilizar_recibo: "contabilidad",
  anular_recibo: "contabilidad",
  programar_pago_cxp: "contabilidad",
  registrar_pago_cxp: "contabilidad",
  registrar_proveedor: "contabilidad",
  preparar_carga_calificaciones: "academico",
  confirmar_carga_calificaciones: "academico",
  materias_pendientes_estudiante: "academico",
  registrar_calificaciones_estudiante: "academico",
  estudiantes_en_riesgo: "academico",
  becados_sin_clases_360: "academico",
  buscar_estudiantes: "expedientes",
  consultar_patrocinadores: "expedientes",
  asignar_beca_patrocinador: "expedientes",
  actualizar_situacion_expediente: "expedientes",
  mis_pendientes: "operaciones",
  buscar_personal: "operaciones",
  reasignar_tarea: "operaciones",
  marcar_requisitos_mes: "operaciones",
  mover_activo: "operaciones",
  recordar_requisito_mes: "operaciones",
  configurar_reunion_mensual: "operaciones",
  reprogramar_proyecto: "operaciones",
  pedir_fecha_tarea: "operaciones",
  cartas_pendientes: "expedientes",
  enviar_carta: "expedientes",
  vincular_carta: "expedientes",
  revisar_carta: "expedientes",
  escribir_patrocinador: "expedientes",
  comedor_hoy: "operaciones",
  dar_plato_libre: "operaciones",
  cambiar_lista_comedor: "operaciones",
  transporte_hoy: "operaciones",
  cerrar_viaje: "operaciones",
  invitar_estudiante: "expedientes",
  poner_carrera: "expedientes",
  pedir_notas_becados: "academico",
  poner_notas_finales: "academico",
  entregas_por_calificar: "academico",
  calificar_entrega: "academico",
  mis_tareas: "operaciones",
  crear_tarea: "operaciones",
  crear_proyecto: "operaciones",
  reprogramar_tarea: "operaciones",
  completar_tarea: "operaciones",
  consultar_inventario: "operaciones",
  listar_solicitudes: "operaciones",
  gestionar_solicitud: "operaciones",
  consultar_calendario: "calendario",
  crear_evento: "calendario",
  cancelar_evento: "calendario",
  agendar_reunion: "calendario",
  buscar_conocimiento: "conocimiento",
  leer_documento_adjunto: "documentos",
};

export type ConsumoTipoUso = {
  conversacional: { llamadas: number; tokens: number; costo: number | null };
  conHerramientas: { llamadas: number; tokens: number; costo: number | null };
};

export type ConsumoPorModuloIA = {
  modulo: ModuloUsoIA;
  usos: number;
  ejecutadas: number;
  propuestas: number;
  rechazadas: number;
};

export type HerramientaUsoIA = {
  herramienta: string;
  modulo: ModuloUsoIA;
  usos: number;
  ejecutadas: number;
  propuestas: number;
  rechazadas: number;
  fallidas: number;
};

export type TopConversacionIA = {
  id: string;
  titulo: string;
  ambito: string;
  usuarioNombre: string;
  rol: string;
  mensajes: number;
  tokens: number;
  costo: number | null;
};

export type DesgloseConsumoIA = {
  porTipoUso: ConsumoTipoUso;
  porModulo: ConsumoPorModuloIA[];
  herramientasTop: HerramientaUsoIA[];
  topConversaciones: TopConversacionIA[];
};

/**
 * Responde «en qué se consume la IA» durante el mes en curso (RD):
 *   · Consultas directas (sin herramientas) vs flujos que usaron herramientas/acciones
 *   · Áreas/módulos del sistema donde Elly intervino
 *   · Ranking de herramientas ejecutadas/propuestas
 *   · Conversaciones / temas con mayor consumo de tokens
 */
export async function desgloseConsumoIA(): Promise<DesgloseConsumoIA> {
  const [tipos, herramientas, conversaciones] = await Promise.all([
    consultar<{
      con_herramientas: boolean;
      llamadas: string;
      tokens: string;
      costo: string | null;
    }>(
      `SELECT (u.conversacion_id IS NOT NULL AND EXISTS (
                SELECT 1 FROM ai_accion a
                 WHERE a.conversacion_id = u.conversacion_id
                   AND a.created_at >= ${INICIO_MES_RD}
              )) AS con_herramientas,
              count(*) AS llamadas,
              COALESCE(SUM(u.tokens_entrada + u.tokens_salida), 0) AS tokens,
              SUM(u.costo_usd) AS costo
         FROM ai_uso u
        WHERE u.created_at >= ${INICIO_MES_RD}
        GROUP BY 1`,
    ),
    consultar<{
      herramienta: string;
      usos: string;
      ejecutadas: string;
      propuestas: string;
      rechazadas: string;
      fallidas: string;
    }>(
      `SELECT herramienta,
              count(*) AS usos,
              count(*) FILTER (WHERE estado = 'ejecutada' AND deshecha_el IS NULL) AS ejecutadas,
              count(*) FILTER (WHERE estado = 'propuesta') AS propuestas,
              count(*) FILTER (WHERE estado = 'rechazada') AS rechazadas,
              count(*) FILTER (WHERE estado = 'fallida') AS fallidas
         FROM ai_accion
        WHERE created_at >= ${INICIO_MES_RD}
        GROUP BY herramienta
        ORDER BY usos DESC
        LIMIT 25`,
    ),
    consultar<{
      id: string;
      titulo: string | null;
      ambito: string;
      usuario_nombre: string | null;
      rol: string | null;
      mensajes: string;
      tokens: string;
      costo: string | null;
    }>(
      `SELECT c.id,
              c.titulo,
              c.ambito,
              us.nombre AS usuario_nombre,
              r.nombre AS rol,
              (SELECT count(*) FROM mensaje_ia m WHERE m.conversacion_id = c.id AND m.rol <> 'system') AS mensajes,
              COALESCE(SUM(u.tokens_entrada + u.tokens_salida), 0) AS tokens,
              SUM(u.costo_usd) AS costo
         FROM ai_uso u
         JOIN conversacion_ia c ON c.id = u.conversacion_id
         LEFT JOIN usuario us ON us.id = u.usuario_id
         LEFT JOIN rol r ON r.id = us.rol_id
        WHERE u.created_at >= ${INICIO_MES_RD}
        GROUP BY c.id, c.titulo, c.ambito, us.nombre, r.nombre
        ORDER BY tokens DESC
        LIMIT 10`,
    ),
  ]);

  const filaTipo = (con: boolean) => {
    const f = tipos.find((t) => t.con_herramientas === con);
    return {
      llamadas: Number(f?.llamadas ?? 0),
      tokens: Number(f?.tokens ?? 0),
      costo: f?.costo === null || f?.costo === undefined ? null : Number(f.costo),
    };
  };

  const herramientasTop: HerramientaUsoIA[] = herramientas.map((h) => ({
    herramienta: h.herramienta,
    modulo: MODULO_DE_HERRAMIENTA[h.herramienta] ?? "otros",
    usos: Number(h.usos),
    ejecutadas: Number(h.ejecutadas),
    propuestas: Number(h.propuestas),
    rechazadas: Number(h.rechazadas),
    fallidas: Number(h.fallidas),
  }));

  const mapaModulo = new Map<ModuloUsoIA, ConsumoPorModuloIA>();
  for (const h of herramientasTop) {
    const actual = mapaModulo.get(h.modulo) ?? {
      modulo: h.modulo,
      usos: 0,
      ejecutadas: 0,
      propuestas: 0,
      rechazadas: 0,
    };
    actual.usos += h.usos;
    actual.ejecutadas += h.ejecutadas;
    actual.propuestas += h.propuestas;
    actual.rechazadas += h.rechazadas;
    mapaModulo.set(h.modulo, actual);
  }

  return {
    porTipoUso: {
      conversacional: filaTipo(false),
      conHerramientas: filaTipo(true),
    },
    porModulo: [...mapaModulo.values()].sort((a, b) => b.usos - a.usos),
    herramientasTop,
    topConversaciones: conversaciones.map((c) => ({
      id: c.id,
      titulo: c.titulo?.trim() || "—",
      ambito: c.ambito,
      usuarioNombre: c.usuario_nombre ?? "—",
      rol: c.rol ?? "—",
      mensajes: Number(c.mensajes),
      tokens: Number(c.tokens),
      costo: c.costo === null ? null : Number(c.costo),
    })),
  };
}

export type RangoMedicionesIA =
  | "hoy"
  | "ayer"
  | "7d"
  | "30d"
  | "esta_semana"
  | "semana_pasada"
  | "este_mes"
  | "mes_pasado"
  | "este_anio"
  | "anio_pasado"
  | "ultimos_n";

export type AgruparMedicionesIA = "dia" | "semana" | "mes" | "anio";
export type UnidadRelativaIA = "dias" | "semanas" | "meses";

export type MedicionesIA = {
  iaActiva: boolean;
  proveedorActivo: string;
  modeloActivo: string;
  rango: RangoMedicionesIA;
  agrupar: AgruparMedicionesIA;
  desde: string;
  hasta: string;
  n: number;
  unidad: UnidadRelativaIA;
  presupuesto: {
    mensualUsd: number;
    gastadoMesUsd: number;
    pctConsumido: number;
    restanteUsd: number;
  };
  kpis: {
    peticiones: number;
    peticionesPrev: number;
    deltaPeticionesPct: number | null;
    tokensTotal: number;
    tokensEntrada: number;
    tokensSalida: number;
    costoTotalUsd: number;
    costoPrevUsd: number;
    deltaCostoPct: number | null;
    promedioPorPeticionUsd: number;
    modeloPrincipal: string;
    tarifaPrincipal: { entrada: number; salida: number } | null;
  };
  tendencia: {
    clave: string;
    etiqueta: string;
    costoUsd: number;
    tokens: number;
    peticiones: number;
  }[];
  desgloseOperaciones: {
    clave: string;
    agenteClave: string;
    herramienta: string | null;
    peticiones: number;
    tokens: number;
    costoUsd: number;
    porcentaje: number;
  }[];
  bitacora: {
    id: string;
    fechaHora: string;
    agenteClave: string;
    herramientas: string[];
    usuarioNombre: string;
    rol: string;
    modelo: string;
    tokensEntrada: number;
    tokensSalida: number;
    tokensTotal: number;
    costoUsd: number;
  }[];
};

function sumarDias(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));

  return dt.toISOString().slice(0, 10);
}

function resolverVentanaRD(args: {
  rango?: string;
  n?: number;
  unidad?: string;
}): { rango: RangoMedicionesIA; desde: string; hasta: string; prevDesde: string; prevHasta: string; n: number; unidad: UnidadRelativaIA } {
  const hoy = claveDia();
  const [anio, mes, dia] = hoy.split("-").map(Number);
  const validos: readonly RangoMedicionesIA[] = [
    "hoy", "ayer", "7d", "30d", "esta_semana", "semana_pasada",
    "este_mes", "mes_pasado", "este_anio", "anio_pasado", "ultimos_n",
  ];
  const rango: RangoMedicionesIA = (validos as readonly string[]).includes(args.rango ?? "")
    ? (args.rango as RangoMedicionesIA)
    : "30d";
  const unidad: UnidadRelativaIA =
    args.unidad === "dias" || args.unidad === "semanas" || args.unidad === "meses"
      ? args.unidad
      : "meses";
  const n = Math.min(Math.max(Math.trunc(Number(args.n) || 3), 1), 60);

  let desde = sumarDias(hoy, -29);
  let hasta = hoy;

  if (rango === "hoy") {
    desde = hoy;
    hasta = hoy;
  } else if (rango === "ayer") {
    desde = sumarDias(hoy, -1);
    hasta = sumarDias(hoy, -1);
  } else if (rango === "7d") {
    desde = sumarDias(hoy, -6);
    hasta = hoy;
  } else if (rango === "esta_semana") {
    const dow = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
    const diffLunes = dow === 0 ? 6 : dow - 1;

    desde = sumarDias(hoy, -diffLunes);
    hasta = hoy;
  } else if (rango === "semana_pasada") {
    const dow = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
    const diffLunes = dow === 0 ? 6 : dow - 1;
    const esteLunes = sumarDias(hoy, -diffLunes);

    desde = sumarDias(esteLunes, -7);
    hasta = sumarDias(esteLunes, -1);
  } else if (rango === "este_mes") {
    desde = `${hoy.slice(0, 8)}01`;
    hasta = hoy;
  } else if (rango === "mes_pasado") {
    const finMesPasado = new Date(Date.UTC(anio, mes - 1, 0)).toISOString().slice(0, 10);

    desde = `${finMesPasado.slice(0, 8)}01`;
    hasta = finMesPasado;
  } else if (rango === "este_anio") {
    desde = `${anio}-01-01`;
    hasta = hoy;
  } else if (rango === "anio_pasado") {
    desde = `${anio - 1}-01-01`;
    hasta = `${anio - 1}-12-31`;
  } else if (rango === "ultimos_n") {
    if (unidad === "dias") {
      desde = sumarDias(hoy, -(n - 1));
    } else if (unidad === "semanas") {
      desde = sumarDias(hoy, -(n * 7 - 1));
    } else {
      const inicio = new Date(Date.UTC(anio, mes - 1 - n, dia + 1));

      desde = inicio.toISOString().slice(0, 10);
    }
    hasta = hoy;
  }

  const msDia = 86_400_000;
  const diasSpan = Math.max(
    1,
    Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / msDia) + 1,
  );
  const prevHasta = sumarDias(desde, -1);
  const prevDesde = sumarDias(prevHasta, -(diasSpan - 1));

  return { rango, desde, hasta, prevDesde, prevHasta, n, unidad };
}

export const EXPR_COSTO = `COALESCE(
  u.costo_usd,
  ((u.tokens_entrada * pm.usd_entrada_mtok)
   + (u.tokens_salida * pm.usd_salida_mtok)
   + (COALESCE(u.tokens_cache, 0) * pm.usd_cache_lectura_mtok)) / 1000000.0,
  0
)`;

/**
 * Datos completos para la consola ejecutiva «Consumo y Mediciones de IA»:
 * presupuesto mensual USD, KPIs del período con comparación contra período previo,
 * serie de tendencia agrupada por día/semana/mes/año, desglose por operación y
 * bitácora detallada de cada llamada.
 */
export async function panelMedicionesIA(args: {
  rango?: string;
  agrupar?: string;
  n?: number;
  unidad?: string;
} = {}): Promise<MedicionesIA> {
  const { rango, desde, hasta, prevDesde, prevHasta, n, unidad } = resolverVentanaRD(args);
  const agrupar: AgruparMedicionesIA =
    args.agrupar === "semana" || args.agrupar === "mes" || args.agrupar === "anio"
      ? args.agrupar
      : "dia";
  const pasoSql =
    agrupar === "semana"
      ? "1 week"
      : agrupar === "mes"
        ? "1 month"
        : agrupar === "anio"
          ? "1 year"
          : "1 day";
  const truncSql =
    agrupar === "semana"
      ? "week"
      : agrupar === "mes"
        ? "month"
        : agrupar === "anio"
          ? "year"
          : "day";

  const [valsParams, mesActual, resumenPeriodo, resumenPrevio, serieRaw, opsRaw, bitacoraRaw, listaPrecios] =
    await Promise.all([
      parametros(),
      consultarUna<{ costo: string }>(
        `SELECT COALESCE(SUM(${EXPR_COSTO}), 0) AS costo
           FROM public.ai_uso u
           LEFT JOIN public.ai_precio_modelo pm ON pm.modelo = u.modelo
          WHERE u.created_at >= ${INICIO_MES_RD}`,
      ),
      consultarUna<{
        peticiones: string;
        entrada: string;
        salida: string;
        tokens: string;
        costo: string;
      }>(
        `SELECT count(*) AS peticiones,
                COALESCE(SUM(u.tokens_entrada), 0) AS entrada,
                COALESCE(SUM(u.tokens_salida), 0) AS salida,
                COALESCE(SUM(u.tokens_entrada + u.tokens_salida), 0) AS tokens,
                COALESCE(SUM(${EXPR_COSTO}), 0) AS costo
           FROM public.ai_uso u
           LEFT JOIN public.ai_precio_modelo pm ON pm.modelo = u.modelo
          WHERE (u.created_at AT TIME ZONE 'America/Santo_Domingo')::date BETWEEN $1::date AND $2::date`,
        [desde, hasta],
      ),
      consultarUna<{ peticiones: string; costo: string }>(
        `SELECT count(*) AS peticiones,
                COALESCE(SUM(${EXPR_COSTO}), 0) AS costo
           FROM public.ai_uso u
           LEFT JOIN public.ai_precio_modelo pm ON pm.modelo = u.modelo
          WHERE (u.created_at AT TIME ZONE 'America/Santo_Domingo')::date BETWEEN $1::date AND $2::date`,
        [prevDesde, prevHasta],
      ),
      consultar<{
        bucket: string;
        costo: string;
        tokens: string;
        peticiones: string;
      }>(
        `WITH serie AS (
           SELECT date_trunc('${truncSql}', gs::date)::date AS b
             FROM generate_series($1::date, $2::date, '${pasoSql}'::interval) gs
            GROUP BY 1
         ), uso AS (
           SELECT date_trunc('${truncSql}', (u.created_at AT TIME ZONE 'America/Santo_Domingo')::date)::date AS b,
                  COALESCE(SUM(${EXPR_COSTO}), 0) AS costo,
                  COALESCE(SUM(u.tokens_entrada + u.tokens_salida), 0) AS tokens,
                  count(*) AS peticiones
             FROM public.ai_uso u
             LEFT JOIN public.ai_precio_modelo pm ON pm.modelo = u.modelo
            WHERE (u.created_at AT TIME ZONE 'America/Santo_Domingo')::date BETWEEN $1::date AND $2::date
            GROUP BY 1
         )
         SELECT serie.b::text AS bucket,
                COALESCE(uso.costo, 0) AS costo,
                COALESCE(uso.tokens, 0) AS tokens,
                COALESCE(uso.peticiones, 0) AS peticiones
           FROM serie
           LEFT JOIN uso ON uso.b = serie.b
          ORDER BY serie.b`,
        [desde, hasta],
      ),
      consultar<{
        agente_clave: string;
        herramienta: string | null;
        peticiones: string;
        tokens: string;
        costo: string;
      }>(
        `WITH llamada_op AS (
           SELECT u.id,
                  COALESCE(u.agente_clave, 'agente_admin') AS agente_clave,
                  (SELECT a.herramienta
                     FROM public.ai_accion a
                    WHERE a.conversacion_id = u.conversacion_id
                      AND a.created_at BETWEEN u.created_at - interval '15 seconds' AND u.created_at + interval '15 seconds'
                    ORDER BY a.created_at DESC
                    LIMIT 1) AS herramienta,
                  (u.tokens_entrada + u.tokens_salida) AS tokens,
                  ${EXPR_COSTO} AS costo
             FROM public.ai_uso u
             LEFT JOIN public.ai_precio_modelo pm ON pm.modelo = u.modelo
            WHERE (u.created_at AT TIME ZONE 'America/Santo_Domingo')::date BETWEEN $1::date AND $2::date
         )
         SELECT agente_clave,
                herramienta,
                count(*) AS peticiones,
                COALESCE(SUM(tokens), 0) AS tokens,
                COALESCE(SUM(costo), 0) AS costo
           FROM llamada_op
          GROUP BY agente_clave, herramienta
          ORDER BY SUM(costo) DESC, SUM(tokens) DESC
          LIMIT 12`,
        [desde, hasta],
      ),
      consultar<{
        id: string;
        fecha_hora: string;
        agente_clave: string;
        usuario_nombre: string | null;
        rol: string;
        modelo: string;
        entrada: string;
        salida: string;
        total: string;
        costo: string;
        herramientas: string[] | null;
      }>(
        `SELECT u.id,
                to_char(u.created_at AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD HH24:MI:SS') AS fecha_hora,
                COALESCE(u.agente_clave, '—') AS agente_clave,
                us.nombre AS usuario_nombre,
                u.rol,
                u.modelo,
                u.tokens_entrada AS entrada,
                u.tokens_salida AS salida,
                (u.tokens_entrada + u.tokens_salida) AS total,
                ${EXPR_COSTO} AS costo,
                ARRAY(
                  SELECT DISTINCT a.herramienta
                    FROM public.ai_accion a
                   WHERE a.conversacion_id = u.conversacion_id
                     AND a.created_at BETWEEN u.created_at - interval '15 seconds' AND u.created_at + interval '15 seconds'
                ) AS herramientas
           FROM public.ai_uso u
           LEFT JOIN public.usuario us ON us.id = u.usuario_id
           LEFT JOIN public.ai_precio_modelo pm ON pm.modelo = u.modelo
          WHERE (u.created_at AT TIME ZONE 'America/Santo_Domingo')::date BETWEEN $1::date AND $2::date
          ORDER BY u.created_at DESC
          LIMIT 200`,
        [desde, hasta],
      ),
      precios(),
    ]);

  const mensualUsd = Number(valsParams["asistente.presupuesto_mensual_usd"]);
  const gastadoMesUsd = Number(mesActual?.costo ?? 0);
  const pctConsumido = mensualUsd > 0 ? Math.min(100, (gastadoMesUsd / mensualUsd) * 100) : 0;
  const restanteUsd = Math.max(0, mensualUsd - gastadoMesUsd);

  const peticiones = Number(resumenPeriodo?.peticiones ?? 0);
  const peticionesPrev = Number(resumenPrevio?.peticiones ?? 0);
  const deltaPeticionesPct =
    peticionesPrev > 0 ? Math.round(((peticiones - peticionesPrev) / peticionesPrev) * 100) : null;

  const tokensEntrada = Number(resumenPeriodo?.entrada ?? 0);
  const tokensSalida = Number(resumenPeriodo?.salida ?? 0);
  const tokensTotal = Number(resumenPeriodo?.tokens ?? 0);

  const costoTotalUsd = Number(resumenPeriodo?.costo ?? 0);
  const costoPrevUsd = Number(resumenPrevio?.costo ?? 0);
  const deltaCostoPct =
    costoPrevUsd > 0 ? Math.round(((costoTotalUsd - costoPrevUsd) / costoPrevUsd) * 100) : null;

  const promedioPorPeticionUsd = peticiones > 0 ? costoTotalUsd / peticiones : 0;
  const modeloPrincipal = bitacoraRaw[0]?.modelo ?? modeloIA();
  const precioMatch = listaPrecios.find((p) => p.modelo === modeloPrincipal) ?? listaPrecios[0] ?? null;

  const totalPesoOps =
    costoTotalUsd > 0
      ? costoTotalUsd
      : opsRaw.reduce((acc, o) => acc + Number(o.tokens), 0);

  const desgloseOperaciones = opsRaw.map((o) => {
    const costo = Number(o.costo);
    const tokens = Number(o.tokens);
    const parte = costoTotalUsd > 0 ? costo : tokens;

    return {
      clave: `${o.agente_clave}:${o.herramienta ?? "consulta"}`,
      agenteClave: o.agente_clave,
      herramienta: o.herramienta,
      peticiones: Number(o.peticiones),
      tokens,
      costoUsd: costo,
      porcentaje: totalPesoOps > 0 ? (parte / totalPesoOps) * 100 : 0,
    };
  });

  return {
    iaActiva: hayClaveIA(),
    proveedorActivo: proveedorActivo(),
    modeloActivo: modeloIA(),
    rango,
    agrupar,
    desde,
    hasta,
    n,
    unidad,
    presupuesto: {
      mensualUsd,
      gastadoMesUsd,
      pctConsumido,
      restanteUsd,
    },
    kpis: {
      peticiones,
      peticionesPrev,
      deltaPeticionesPct,
      tokensTotal,
      tokensEntrada,
      tokensSalida,
      costoTotalUsd,
      costoPrevUsd,
      deltaCostoPct,
      promedioPorPeticionUsd,
      modeloPrincipal,
      tarifaPrincipal: precioMatch ? { entrada: precioMatch.entrada, salida: precioMatch.salida } : null,
    },
    tendencia: serieRaw.map((s) => ({
      clave: s.bucket,
      etiqueta: s.bucket,
      costoUsd: Number(s.costo),
      tokens: Number(s.tokens),
      peticiones: Number(s.peticiones),
    })),
    desgloseOperaciones,
    bitacora: bitacoraRaw.map((b) => ({
      id: b.id,
      fechaHora: b.fecha_hora,
      agenteClave: b.agente_clave,
      herramientas: b.herramientas ?? [],
      usuarioNombre: b.usuario_nombre ?? "—",
      rol: b.rol,
      modelo: b.modelo,
      tokensEntrada: Number(b.entrada),
      tokensSalida: Number(b.salida),
      tokensTotal: Number(b.total),
      costoUsd: Number(b.costo),
    })),
  };
}

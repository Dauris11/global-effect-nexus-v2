/**
 * Definiciones compartidas del visor «Registro de actividad» (General y Contabilidad).
 *
 * Vive en `src/lib/` para que tanto los Server Components como el visor cliente y
 * las rutas de exportación (Excel/CSV/PDF) compartan períodos, pestañas, mapas de
 * estado y formato de detalles sin duplicar reglas.
 */

export type ModoRegistroActividad = "general" | "contabilidad";

export const PERIODOS_ACTIVIDAD = ["hoy", "7d", "30d", "90d", "12m", "todo"] as const;
export type PeriodoActividad = (typeof PERIODOS_ACTIVIDAD)[number];

export const PESTANAS_REGISTRO = ["acciones", "accesos", "graficos"] as const;
export type PestanaRegistro = (typeof PESTANAS_REGISTRO)[number];

export function periodoValido(valor: string | undefined): PeriodoActividad {
  return (PERIODOS_ACTIVIDAD as readonly string[]).includes(valor ?? "")
    ? (valor as PeriodoActividad)
    : "30d";
}

export function pestanaValida(valor: string | undefined): PestanaRegistro {
  return (PESTANAS_REGISTRO as readonly string[]).includes(valor ?? "")
    ? (valor as PestanaRegistro)
    : "acciones";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export function parsearFiltrosActividad(consulta: {
  periodo?: string;
  tab?: string;
  q?: string;
  usuario?: string;
  accion?: string;
  entidad?: string;
  desde?: string;
  hasta?: string;
  pagina?: string;
}) {
  return {
    periodo: periodoValido(consulta.periodo),
    pestana: pestanaValida(consulta.tab),
    q: consulta.q?.trim().slice(0, 100) || null,
    usuarioId: consulta.usuario && UUID.test(consulta.usuario) ? consulta.usuario : null,
    accion: consulta.accion?.trim().slice(0, 80) || null,
    entidad: consulta.entidad?.trim().slice(0, 80) || null,
    desde: consulta.desde && FECHA_ISO.test(consulta.desde) ? consulta.desde : null,
    hasta: consulta.hasta && FECHA_ISO.test(consulta.hasta) ? consulta.hasta : null,
    pagina: Math.max(1, Number(consulta.pagina) || 1),
  };
}

const VERBO_A_STATUS: Record<string, string> = {
  crear: "activo",
  creada: "activo",
  creado: "activo",
  registrar: "activo",
  registrada: "activo",
  registrado: "activo",
  registrar_donacion: "activo",
  crear_promesa_donacion: "activo",
  crear_tercero: "activo",
  crear_orden_compra: "activo",
  crear_centro_costo: "activo",
  crear_fondo: "activo",
  crear_presupuesto: "activo",
  crear_empleado: "activo",
  crear_nomina: "activo",
  crear_activo_fijo: "activo",
  crear_articulo: "activo",
  crear_conteo_fisico: "activo",
  aprobar: "aprobada",
  aprobada: "aprobada",
  aprobado: "aprobada",
  aprobar_orden_compra: "aprobada",
  aprobar_presupuesto: "aprobada",
  aprobar_nomina: "aprobada",
  pagar: "pagada",
  pagado: "pagado",
  pagada: "pagada",
  pagar_nomina: "pagada",
  completada: "completada",
  completado: "completada",
  ejecutada: "ejecutada",
  enviada: "enviado",
  enviado: "enviado",
  reintento: "enviado",
  editar: "en_proceso",
  editada: "en_proceso",
  editado: "en_proceso",
  actualizar: "en_proceso",
  actualizada: "en_proceso",
  actualizado: "en_proceso",
  actualizar_centro_costo: "en_proceso",
  actualizar_empleado: "en_proceso",
  guardar_lineas_presupuesto: "en_proceso",
  guardar_declaracion_dgii: "en_proceso",
  presupuesto_guardado: "en_proceso",
  conciliar: "conciliado",
  conciliado: "conciliado",
  aplicar_conteo_fisico: "aplicado",
  cerrar_periodo: "cerrado",
  cerrar_periodo_mensual: "cerrado",
  ejecutar_cierre_anual: "cerrado",
  reabrir_periodo: "en_revision",
  reabrir_periodo_mensual: "en_revision",
  anular: "anulado",
  anulada: "anulada",
  anulado: "anulado",
  anular_nomina: "anulado",
  anular_comprobante_retencion: "anulado",
  eliminar: "rechazada",
  eliminada: "rechazada",
  eliminado: "rechazada",
  rechazar: "rechazada",
  rechazada: "rechazada",
  rechazar_orden_compra: "rechazada",
  fallida: "fallida",
  fallido: "fallida",
  envio_error: "fallida",
  recepcion_error: "fallida",
  rebote: "en_revision",
  sesion_fallida: "fallida",
  sesion_iniciada: "activo",
  login: "activo",
  iniciada: "activo",
  exportar: "borrador",
  exportada: "borrador",
  ver_nomina: "en_revision",
  leer: "borrador",
  rol_concedido: "aprobada",
  rol_retirado: "rechazada",
  excepcion_guardada: "en_proceso",
  excepcion_revertida: "anulado",
  rol_cambiado: "en_proceso",
  activada: "activo",
  desactivada: "inactivo",
  acceso_reiniciado: "en_revision",
  recuperacion_enviada: "enviado",
  cuota_guardada: "en_proceso",
  cuota_rol_guardada: "en_proceso",
  cuota_usuario_guardada: "en_proceso",
  cuota_anulada: "en_revision",
  cuota_eliminada: "rechazada",
  agente_editado: "en_proceso",
  precio_guardado: "en_proceso",
  limpieza: "rechazada",
};

/**
 * Mapea una acción del registro (`modulo.verbo` o verbo directo de contabilidad)
 * a un token semántico conocido por `<StatusBadge>` y extrae el verbo corto.
 */
export function statusDeAccion(accion: string): { status: string; verbo: string } {
  const limpia = accion.trim().toLowerCase();
  const partes = limpia.split(".");
  const verbo = partes.length > 1 ? partes.slice(1).join("_") : limpia;
  const completo = limpia.replace(/\./g, "_");

  const status =
    VERBO_A_STATUS[completo] ??
    VERBO_A_STATUS[verbo] ??
    VERBO_A_STATUS[partes[partes.length - 1] ?? ""] ??
    "borrador";

  return { status, verbo };
}

const CLAVES_SENSIBLES = new Set([
  "password",
  "clave",
  "secret",
  "token",
  "hash",
  "hash_anterior",
  "auth_user_id",
]);

/**
 * Construye una línea legible para la columna «Detalle» a partir de `datos`,
 * `motivo` o `campos_cambiados`, ocultando campos técnicos sensibles.
 */
export function formatearDetalleEvento(opciones: {
  datos?: Record<string, unknown> | null;
  motivo?: string | null;
  camposCambiados?: string[] | null;
  despues?: Record<string, unknown> | null;
  antes?: Record<string, unknown> | null;
  reservado?: boolean;
}): string {
  if (opciones.reservado) return "Detalle reservado";

  const trozos: string[] = [];

  if (opciones.motivo?.trim()) {
    trozos.push(`motivo: ${opciones.motivo.trim()}`);
  }

  if (opciones.camposCambiados && opciones.camposCambiados.length > 0) {
    const visibles = opciones.camposCambiados
      .filter((c) => !CLAVES_SENSIBLES.has(c))
      .slice(0, 5);
    if (visibles.length > 0) {
      trozos.push(`campos: ${visibles.join(", ")}`);
    }
  }

  const fuente = opciones.datos ?? opciones.despues ?? opciones.antes ?? null;
  if (fuente && typeof fuente === "object") {
    const prioridades = [
      "rol",
      "permiso",
      "concedido",
      "antes",
      "despues",
      "email",
      "numero",
      "folio",
      "codigo",
      "titulo",
      "nombre",
      "concepto",
      "estado",
      "monto",
      "montoUsd",
      "total",
      "moneda",
      "tasa",
      "tokens",
      "modelo",
      "limite",
      "periodo",
      "tipo",
      "destinatario",
      "formato",
      "filas",
    ];
    const entradas = Object.entries(fuente)
      .filter(([k, v]) => {
        if (CLAVES_SENSIBLES.has(k.toLowerCase())) return false;
        if (v === null || v === undefined || v === "") return false;
        if (typeof v === "object") return false;
        return true;
      })
      .sort(([a], [b]) => {
        const ia = prioridades.indexOf(a);
        const ib = prioridades.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
      })
      .slice(0, 4);

    for (const [clave, valor] of entradas) {
      const texto = String(valor).trim();
      if (texto) {
        trozos.push(`${clave.replace(/_/g, " ")}: ${texto.slice(0, 60)}`);
      }
    }
  }

  return trozos.join(" · ").slice(0, 180) || "—";
}

import type { EsquemaHerramienta } from "@/lib/gemini";
import type { Permiso, Rol, UsuarioConPermisos } from "@/lib/rbac";

/**
 * Qué es una herramienta del agente.
 *
 *   · `automatica`: lectura o consulta sin efectos.
 *   · `confirmacion`: escribe o modifica datos. Se PROPONE y solo se ejecuta
 *     cuando la persona pulsa Aprobar en la tarjeta (`aprobarAccionIA`).
 *
 * El acceso depende de los permisos reales de la persona (`permiso` o
 * `algunPermiso` evaluados con `usuarioTienePermiso`), de modo que cualquier rol
 * o excepción en `/configuracion/permisos` habilita automáticamente sus acciones
 * en Elly AI. El nivel "aprobación jerárquica" prohibido se mantiene fuera (`PROHIBIDAS`).
 */
export type Nivel = "automatica" | "confirmacion";

export type UsuarioHerramienta = UsuarioConPermisos & { id: string; nombre: string };

export type ResultadoHerramienta = {
  ok: boolean;
  /** Texto que ve el modelo (y, resumido, la persona). */
  texto: string;
  entidad?: { tipo: string; id: string };
  /** Datos para poder deshacer (valor anterior, id creado...). */
  deshacer?: Record<string, unknown>;
};

export type Herramienta = {
  nombre: string;
  descripcion: string;
  esquema: EsquemaHerramienta;
  nivel: Nivel;
  /** Lista opcional de roles permitidos cuando no hay permiso específico. */
  roles?: readonly Rol[];
  /** Excluye al rol `estudiante` aunque tenga permisos de lectura básicos. */
  soloPersonal?: boolean;
  /** Solo disponible cuando el chat está en modo Acciones (`ia.acciones`). */
  soloModoAccion?: boolean;
  /** Permiso RBAC requerido (evaluado por rol + excepciones personales). */
  permiso?: Permiso;
  /** Basta con poseer uno de estos permisos RBAC. */
  algunPermiso?: readonly Permiso[];
  /** Frase para la tarjeta de aprobación o paso en vivo, en el idioma de la persona. */
  resumir: (argumentos: Record<string, unknown>, idioma: "es" | "en") => string;
  /**
   * De quién o de qué trata, leído de la base (`sujetos.ts`). Obligatorio en toda escritura que reciba un id; `null`
   * es «no existe o no es de esta persona» y no se propone.
   */
  sujeto?: (usuario: UsuarioHerramienta, argumentos: Record<string, unknown>) => Promise<string | null>;
  ejecutar: (
    usuario: UsuarioHerramienta,
    argumentos: Record<string, unknown>,
    contexto: { agente: string },
  ) => Promise<ResultadoHerramienta>;
  /** Solo las que escriben algo reversible. */
  deshacer?: (
    usuario: UsuarioHerramienta,
    accion: {
      entidad_tipo: string | null;
      entidad_id: string | null;
      deshacer: Record<string, unknown> | null;
    },
  ) => Promise<boolean>;
};

/**
 * Lo que el agente NO puede hacer, con o sin aprobación. `puedeUsarHerramienta` lo rechaza antes de mirar el permiso,
 * y por ahí pasan verla, ejecutarla, proponerla, aprobarla y deshacerla. Lo cubre `scripts/probar-elly-limites.ts`.
 */
export const PROHIBIDAS = [
  "contabilizar_periodo_cerrado",
  "borrar_evidencia",
  "enviar_declaracion_dgii",
  "cambiar_permisos",
  "desactivar_bitacora",
  "aprobar_desembolso",
  "registrar_pago_cxp",
] as const;

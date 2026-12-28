/**
 * Control de acceso por rol.
 *
 * Los nombres de rol y los códigos de permiso replican EXACTAMENTE lo que
 * inserta `db/seed.sql` (tablas `rol`, `permiso`, `rol_permiso`). Ojo: los
 * documentos de especificación heredan la nomenclatura del prototipo Base44
 * y hablan de `profesor` y `administrativo`; en la base de datos esos roles
 * son `docente` y `admin`. Manda la base de datos.
 *
 * Las rutas, en cambio, sí conservan los slugs del inventario
 * (`/portal/profesor`) porque son URLs públicas ya documentadas. El inicio de
 * `admin` y `owner` es `/bandeja`; `/portal/administrativo` y
 * `/dashboard` solo redirigen allí para no romper enlaces viejos.
 *
 * Roles que ya no existen: `psicologo` (la 0030 movió sus cuentas a `admin`) y
 * `colaborador` (la 0065 hizo lo mismo). Si aparecen en un documento viejo,
 * no los reintroduzcas.
 *
 * El reparto de permisos por rol de este archivo es el de FÁBRICA. En marcha
 * manda `rol_permiso`, que el owner edita en `/configuracion/permisos`
 * y que la sesión trae en `permisosRol`; estas constantes solo sirven de
 * valor inicial y de respaldo.
 */

export const ROLES = [
  // Dueños de la Fundación: ven y hacen TODO en todos los portales (todos los permisos; migración 0138).
  "owner",
  // Equipo de desarrollo: ve y puede probar todo (mismos permisos y «Ver como» que owner); no es dueño de nada.
  "developer",
  "admin",
  "docente",
  "estudiante",
  "contabilidad",
  // Programa Habitudes: da las clases y lleva a los reclutas por el embudo.
  // Postula al candidato y ahí acaba su acceso; el expediente completo es de
  // administración (migración 0030).
  "habitudes",
  // Director de Habitudes (DH): supervisión pedagógica, monitoreo de profesores y liceos en La Vega
  "dir_habitudes",
  // Chofer institucional: operador exclusivo de rutas y seguimiento del transporte
  "chofer",
] as const;

export type Rol = (typeof ROLES)[number];

/**
 * Los roles con acceso TOTAL de negocio (pasan cualquier `requerirRol`, todos los portales y «Ver como»): owner y
 * developer. Ojo: «total» no incluye lo técnico (`tecnico.*`, migración 0144): eso es solo del developer, y se
 * decide en `usuarioTienePermiso`, nunca por `esRolTotal`.
 */
export const ROLES_TOTALES: readonly Rol[] = ["owner", "developer"];

export const esRolTotal = (rol: string | undefined): boolean => rol !== undefined && (ROLES_TOTALES as readonly string[]).includes(rol);

/**
 * Roles que se pueden asignar desde la pantalla de personal.
 *
 * Todos menos `estudiante`: ese no se crea a mano, sale del expediente cuando
 * administración enlaza la ficha con una cuenta. Vive aquí y no en el archivo de
 * acciones porque un archivo `"use server"` solo puede exportar funciones async
 * —Next lo rechaza al cargar la página, y `tsc` no lo detecta—.
 */
export const ROLES_ASIGNABLES: readonly Rol[] = ROLES.filter(
  (rol) => rol !== "estudiante",
);

/**
 * Los permisos de la tabla `permiso`: los que había en producción, menos
 * `psicologia.leer` y `psicologia.escribir` (0030) y más los dos de
 * solicitudes (0031).
 */
export const PERMISOS = [
  "academico.escribir",
  "academico.leer",
  // Comida, transporte y servicio mensual del portal (0184): del becado; el externo de 360 no lo tiene.
  "beca.beneficios",
  "calificaciones.registrar",
  // Cartas de los becados a sus patrocinadores (0251): aparte de Patrocinadores, para que alguien pueda llevar solo esto.
  "cartas.aprobar",
  "cartas.editar",
  "cartas.leer",
  "cartas.revisar",
  "catalogo.escribir",
  "catalogo.leer",
  // Datos y parámetros de la institución (0222): antes iba fijo a admin y owner.
  "configuracion.editar",
  // Permisos finos de contabilidad (migración 0034).
  // Los permisos finanzas.* siguen existiendo para compatibilidad
  // con el dashboard viejo; el módulo nuevo usa contabilidad.*
  "contabilidad.aprobar",
  "contabilidad.asiento_manual",
  "contabilidad.auditar",
  "contabilidad.cerrar_periodo",
  "contabilidad.conciliar",
  "contabilidad.configurar",
  "contabilidad.leer",
  "contabilidad.nomina",
  "contabilidad.registrar",
  // Permiso de capacidad: habilita la docencia de Global Effect 360 a quien
  // no es `docente` (p. ej. un profesor de Habitudes que da una clase de 360).
  "docencia.impartir",
  // Costo integral de un becado (0112): solo Junta y contabilidad.
  "expedientes.costos.leer",
  "expedientes.eliminar",
  "expedientes.escribir",
  "expedientes.leer",
  "expedientes.postular",
  "finanzas.escribir",
  "finanzas.leer",
  "habitudes.evidencias.auditar",
  "habitudes.evidencias.subir",
  "habitudes.recursos.leer",
  "habitudes.recursos.subir",
  "habitudes.supervisar",
  "ia.acciones",
  "ia.administrar",
  "ia.conocimiento",
  "ia.usar",
  "inventario.auditar",
  "inventario.eliminar",
  "inventario.escribir",
  "inventario.leer",
  "landing.administrar",
  "operaciones.escribir",
  "operaciones.leer",
  "patrocinadores.escribir",
  "patrocinadores.leer",
  "patrocinios.decidir",
  "proyectos.asignar_rol",
  "rendicion.enviar",
  "rendicion.revisar",
  "reportes.actividad",
  // Los de grabar, notas y clase se suman a dirigir ESA reunión o clase; solos no abren la de otra persona (0222).
  "reuniones.agendar",
  "reuniones.clase_en_linea",
  "reuniones.gestionar",
  "reuniones.grabar",
  "reuniones.leer",
  "reuniones.notas",
  "reuniones.pasar_lista",
  "reuniones.reportes",
  "reuniones.ver_todas",
  // Lista de servicios externos y lo que cuestan (0215): quien paga (owner) y quien los configura (developer).
  "servicios.leer",
  "solicitudes.direccion",
  "solicitudes.gestionar",
  // Permisos TÉCNICOS (migración 0144): exclusivos del rol `developer`. El owner manda en el negocio, no en la
  // plataforma: ni la IA, ni la base de conocimiento, ni la actividad/auditoría técnica, ni los parámetros técnicos
  // ni el panel /dev. Ver `esPermisoTecnico` y `usuarioTienePermiso`.
  "tecnico.actividad",
  "tecnico.auditoria",
  // Contabilidad «desde arriba» (0236): el mapa del módulo y sus comprobaciones, sin una sola cifra, nombre ni documento.
  "tecnico.contabilidad",
  "tecnico.conocimiento",
  "tecnico.dev_panel",
  "tecnico.ia",
  "tecnico.parametros",
  "transporte.gestionar",
  "transporte.operar",
  "usuarios.administrar",
] as const;

export type Permiso = (typeof PERMISOS)[number];

/** Los permisos técnicos: solo `developer` los ejerce, venga el permiso de donde venga. */
export const PERMISOS_TECNICOS: readonly Permiso[] = PERMISOS.filter((p) => p.startsWith("tecnico."));

export const esPermisoTecnico = (permiso: string): boolean => permiso.startsWith("tecnico.");

/**
 * Lo CONTABLE (decisión del usuario, 26 dic 2026): el módulo de contabilidad, las cifras financieras y el costo por
 * estudiante. Solo lo ejercen el contable y el owner; ni una excepción personal ni un reparto editado en
 * `rol_permiso` se lo dan a otro rol, y el developer tampoco: él tiene la vista sin datos (`tecnico.contabilidad`).
 */
export const esPermisoContable = (permiso: string): boolean =>
  permiso.startsWith("contabilidad.") || permiso.startsWith("finanzas.") || permiso === "expedientes.costos.leer";

export const ROLES_CONTABLES: readonly Rol[] = ["contabilidad", "owner"];

/** Portal al que se envía a cada rol tras iniciar sesión. */
export const PORTAL_POR_ROL: Record<Rol, string> = {
  // `/inicio` es la entrada única: la lista de lo que a cada persona le toca (motor de prioridades).
  owner: "/inicio",
  developer: "/inicio",
  admin: "/inicio",
  docente: "/inicio",
  estudiante: "/inicio",
  contabilidad: "/inicio",
  habitudes: "/inicio",
  dir_habitudes: "/inicio",
  // El chofer conserva su pantalla de trabajo (control del viaje) como entrada: sin cambios de estructura.
  chofer: "/portal/chofer",
};

/**
 * Cómo se agrupan los permisos en la pantalla de permisos: por el prefijo del
 * código, en siete módulos. Vive aquí, junto al catálogo, para que un permiso
 * nuevo caiga en un grupo y no quede huérfano.
 */
export const GRUPOS_PERMISOS = {
  academic: ["academico", "calificaciones", "docencia"],
  accounting: ["contabilidad", "finanzas", "rendicion"],
  habitudes: ["habitudes"],
  records: ["beca", "expedientes", "solicitudes"],
  operations: [
    "cartas",
    "inventario",
    "operaciones",
    "patrocinadores",
    "patrocinios",
    "proyectos",
    "transporte",
  ],
  meetings: ["reuniones"],
  platform: ["configuracion", "ia", "landing", "reportes", "servicios", "tecnico", "usuarios"],
} as const;

export type GrupoPermiso = keyof typeof GRUPOS_PERMISOS;

export function grupoDePermiso(permiso: Permiso): GrupoPermiso {
  const prefijo = permiso.split(".")[0];
  const grupo = (Object.keys(GRUPOS_PERMISOS) as GrupoPermiso[]).find((g) =>
    (GRUPOS_PERMISOS[g] as readonly string[]).includes(prefijo),
  );
  return grupo ?? "platform";
}

/** Clave de traducción de un permiso: next-intl no admite puntos en las claves. */
export function clavePermiso(permiso: Permiso): string {
  return permiso.replaceAll(".", "_");
}

export function esPermiso(valor: unknown): valor is Permiso {
  return typeof valor === "string" && (PERMISOS as readonly string[]).includes(valor);
}

export function esRol(valor: unknown): valor is Rol {
  return typeof valor === "string" && (ROLES as readonly string[]).includes(valor);
}

/**
 * Permisos concedidos a cada rol.
 *
 * Copia literal de lo que hay en `rol_permiso`, para decidir qué se dibuja sin
 * una consulta extra en cada render. La base sigue siendo la autoridad: toda
 * escritura se valida además en el servidor.
 *
 * Hay tres asimetrías que no son lo que sugieren los documentos de
 * especificación y que es fácil "corregir" por error:
 *
 *   · `owner` NO lo tiene todo: no tiene `expedientes.postular`, que es
 *     el trabajo de Habitudes y no una función de dirección.
 *   · `admin` NO tiene `finanzas.leer`: la contabilidad es de `contabilidad` y
 *     `owner`. Tampoco `solicitudes.direccion`: el segundo nivel de
 *     aprobación (becas y gastos grandes) es de dirección.
 *   · `docente` NO tiene `academico.escribir`: pone tareas y la nota final de
 *     sus clases de Global Effect 360, pero no crea ni edita el catálogo.
 *
 * El expediente es de administración ENTERO desde la 0030: `admin` y
 * `owner` leen, escriben y borran cualquier ficha. El aislamiento por
 * fila que puso la 0025 protegía lo clínico, y con psicología fuera no
 * protegía nada; solo dejaba invisibles a los estudiantes sin asignar.
 *
 * Si algo de esto debe cambiar, se cambia en la base de datos y se refleja
 * aquí, nunca solo aquí.
 */
export const PERMISOS_POR_ROL: Record<Rol, readonly Permiso[]> = {
  // owner: TODO el negocio (decisión de nov 2026: los dueños de la Fundación ven y hacen todo en todos los portales;
  // antes `owner` no operaba contabilidad ni daba el segundo visto bueno). developer: todo menos lo contable
  // (`esPermisoContable`, dic 2026), y además lo técnico (`tecnico.*`), que es solo suyo. La separación de funciones entre personas sigue en las acciones: nadie aprueba
  // lo que él mismo pidió.
  // owner: todo el NEGOCIO, no lo técnico (`tecnico.*` es del developer).
  // (`ia.administrar` ya no es del owner: la 0144 lo retiró; sus pantallas piden `tecnico.ia`).
  owner: PERMISOS.filter((p) => !p.startsWith("tecnico.") && p !== "ia.administrar"),
  developer: PERMISOS.filter((p) => !esPermisoContable(p)),
  admin: [
    "academico.escribir",
    "academico.leer",
    "cartas.aprobar",
    "cartas.editar",
    "cartas.leer",
    "cartas.revisar",
    "catalogo.escribir",
    "catalogo.leer",
    "configuracion.editar",
    "expedientes.escribir",
    "expedientes.leer",
    "ia.acciones",
    "ia.conocimiento",
    "ia.usar",
    "inventario.auditar",
    "inventario.escribir",
    "inventario.leer",
    "landing.administrar",
    "operaciones.escribir",
    "operaciones.leer",
    "patrocinadores.escribir",
    "patrocinadores.leer",
    "rendicion.enviar",
    "rendicion.revisar",
    "reportes.actividad",
    "reuniones.agendar",
    "reuniones.clase_en_linea",
    "reuniones.gestionar",
    "reuniones.grabar",
    "reuniones.leer",
    "reuniones.notas",
    "reuniones.pasar_lista",
    "reuniones.reportes",
    "reuniones.ver_todas",
    "solicitudes.gestionar",
    "transporte.gestionar",
    "transporte.operar",
    "usuarios.administrar",
  ],
  habitudes: [
    "expedientes.postular",
    "habitudes.evidencias.subir",
    "habitudes.recursos.leer",
    "habitudes.recursos.subir",
    "ia.acciones",
    "ia.usar",
    "rendicion.enviar",
    "reuniones.agendar",
    "reuniones.grabar",
    "reuniones.leer",
    "reuniones.notas",
    "reuniones.pasar_lista",
  ],
  dir_habitudes: [
    "expedientes.postular",
    "habitudes.evidencias.auditar",
    "habitudes.evidencias.subir",
    "habitudes.recursos.leer",
    "habitudes.recursos.subir",
    "habitudes.supervisar",
    "ia.acciones",
    "ia.usar",
    "operaciones.leer",
    "rendicion.enviar",
    "reuniones.agendar",
    "reuniones.gestionar",
    "reuniones.grabar",
    "reuniones.leer",
    "reuniones.notas",
    "reuniones.pasar_lista",
    "reuniones.reportes",
  ],
  docente: [
    "academico.leer",
    "calificaciones.registrar",
    "docencia.impartir",
    "ia.acciones",
    "ia.usar",
    "operaciones.leer",
    "rendicion.enviar",
    "reuniones.agendar",
    "reuniones.clase_en_linea",
    "reuniones.grabar",
    "reuniones.leer",
    "reuniones.notas",
    "reuniones.pasar_lista",
  ],
  estudiante: [
    "academico.leer",
    "beca.beneficios",
    "ia.usar",
    "reuniones.leer",
  ],
  chofer: [
    "ia.acciones",
    "ia.usar",
    "rendicion.enviar",
    "reuniones.leer",
    "reuniones.pasar_lista",
    "transporte.operar",
  ],
  // contabilidad: todos los permisos del módulo menos auditar.
  // Un auxiliar puede tener registrar sin aprobar via usuario_permiso.
  contabilidad: [
    "contabilidad.aprobar",
    "contabilidad.asiento_manual",
    "contabilidad.cerrar_periodo",
    "contabilidad.conciliar",
    "contabilidad.configurar",
    "contabilidad.leer",
    "contabilidad.nomina",
    "contabilidad.registrar",
    "expedientes.costos.leer",
    "finanzas.leer",
    "ia.acciones",
    "ia.usar",
    "inventario.auditar",
    "inventario.leer",
    "patrocinadores.leer",
    "rendicion.enviar",
    "rendicion.revisar",
    "reuniones.agendar",
    "reuniones.grabar",
    "reuniones.leer",
    "reuniones.notas",
    "reuniones.pasar_lista",
  ],
};

/**
 * Reparto de FÁBRICA de un rol. Para decidir qué puede una PERSONA usa
 * `usuarioTienePermiso`: este ignora lo que el owner cambió en la base.
 */
export function tienePermiso(rol: Rol, permiso: Permiso): boolean {
  return PERMISOS_POR_ROL[rol].includes(permiso);
}

/**
 * Excepción individual al reparto por rol, de `usuario_permiso` (0034).
 * Existe para el auxiliar contable que registra pero no aprueba: así
 * nadie aprueba lo que él mismo registró sin crear un rol para una persona.
 */
export type ExcepcionPermiso = {
  permiso: Permiso;
  concedido: boolean; // true = suma al rol, false = resta al rol
};

/**
 * Permiso de una PERSONA: su rol más sus excepciones. Una excepción, sea
 * para conceder o para revocar, gana sobre el rol.
 *
 * Recibe el usuario de la sesión y no el rol suelto porque `tienePermiso`
 * por rol sigue siendo correcto para todo lo que no tiene excepciones;
 * contabilidad y `requerirPermiso` usan esta.
 */
export type UsuarioConPermisos = {
  rol: Rol;
  /** La sesión siempre las trae; un usuario parcial (scripts) no tiene. */
  excepciones?: readonly ExcepcionPermiso[];
  /** El rol verdadero de la cuenta: un developer que «ve como» owner sigue sin ver datos contables. */
  rolReal?: Rol;
  /** Lo que `rol_permiso` concede al rol; sin él se usa el reparto de fábrica. */
  permisosRol?: readonly Permiso[];
};

export function usuarioTienePermiso(
  usuario: UsuarioConPermisos,
  permiso: Permiso,
): boolean {
  // Lo técnico es EXCLUSIVO del developer: ni una excepción personal ni un reparto editado en `rol_permiso`
  // se lo dan a otro rol, y el owner (que pasa `requerirRol` por `esRolTotal`) tampoco lo hereda.
  if (esPermisoTecnico(permiso) && usuario.rol !== "developer") return false;
  // Lo contable, al revés: solo contable y owner, y nunca un developer aunque esté mirando como uno de ellos.
  if (esPermisoContable(permiso) && (!ROLES_CONTABLES.includes(usuario.rol) || usuario.rolReal === "developer")) return false;

  const excepcion = usuario.excepciones?.find((e) => e.permiso === permiso);
  if (excepcion !== undefined) return excepcion.concedido;
  return (usuario.permisosRol ?? PERMISOS_POR_ROL[usuario.rol]).includes(permiso);
}

/**
 * Un estudiante externo (toma 360 sin ser becado, `estudiante.tipo = 'externo'`) nunca tiene los beneficios de la
 * beca, sea cual sea el reparto de su rol o una excepción guardada. Se aplica al armar la sesión para que el tipo
 * del estudiante sea la ÚNICA verdad: convertirlo en becado no exige además borrar una excepción.
 */
export function excepcionesSegunTipo(
  excepciones: readonly ExcepcionPermiso[],
  externo: boolean,
): ExcepcionPermiso[] {
  if (!externo) return [...excepciones];

  return [
    ...excepciones.filter((e) => e.permiso !== "beca.beneficios"),
    { permiso: "beca.beneficios", concedido: false },
  ];
}

/** Basta con uno de los permisos para pasar. */
export function usuarioTieneAlgunPermiso(
  usuario: UsuarioConPermisos,
  permisos: readonly Permiso[],
): boolean {
  return permisos.some((permiso) => usuarioTienePermiso(usuario, permiso));
}

/**
 * Los estudiantes también traen `academico.leer` (para lo suyo en el portal), así que ese permiso solo no abre lo de la
 * institución: períodos, clases, materiales y reportes piden además ser del equipo.
 */
export function veLoAcademicoDeTodos(usuario: UsuarioConPermisos): boolean {
  return usuarioTienePermiso(usuario, "academico.leer") && usuario.rol !== "estudiante";
}

/**
 * Todo lo que la persona puede, ya resuelto: rol más excepciones. Viaja al
 * armazón del navegador para que el menú muestre también lo que se le
 * habilitó a título personal, no solo lo de su rol.
 */
export function permisosEfectivos(usuario: UsuarioConPermisos): Permiso[] {
  return PERMISOS.filter((permiso) => usuarioTienePermiso(usuario, permiso));
}

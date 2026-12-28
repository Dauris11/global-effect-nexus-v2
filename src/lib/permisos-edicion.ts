import {
  esPermisoContable,
  esPermisoTecnico,
  esRolTotal,
  ROLES_CONTABLES,
  usuarioTienePermiso,
  type Permiso,
  type Rol,
  type UsuarioConPermisos,
} from "@/lib/rbac";

/*
 * Quién puede tocar qué en la pantalla de Permisos (20 dic 2026: se abrió al admin, antes solo owner).
 * El owner y el developer siguen sin topes. Un admin entra con `usuarios.administrar`, pero sin estos
 * límites podría darse a sí mismo, o a su propio rol, cualquier permiso: una escalada con un clic.
 * Lo comparten la acción (que es la que manda) y la pantalla (que solo apaga lo que no puede guardar).
 */

export type AutorPermisos = UsuarioConPermisos & { id: string };

/** Contabilidad se maneja como la cuenta misma (`validarCambioDeCuenta`): solo owner y developer. */
const soloLoTocaUnRolTotal = (rol: Rol): boolean => esRolTotal(rol) || rol === "contabilidad";

/** Un rol total no se edita nunca; un admin tampoco edita el suyo ni el de contabilidad. */
export function puedeTocarRol(autor: AutorPermisos, rol: Rol): boolean {
  if (esRolTotal(rol)) return false;
  return esRolTotal(autor.rol) || (rol !== autor.rol && !soloLoTocaUnRolTotal(rol));
}

/** Un admin no se cambia a sí mismo ni toca cuentas owner, developer o de contabilidad. */
export function puedeTocarPersona(autor: AutorPermisos, persona: { id: string; rol: Rol }): boolean {
  if (esRolTotal(autor.rol)) return true;
  return persona.id !== autor.id && !soloLoTocaUnRolTotal(persona.rol);
}

/**
 * Nadie reparte lo técnico; un admin solo reparte (o retira) lo que él mismo tiene. Lo contable solo lo reparte
 * quien lo ejerce (el owner) y solo a contabilidad: dárselo a otro rol no tendría efecto (`usuarioTienePermiso`). El
 * developer también ajusta a un contable, porque puede crear la cuenta; él sigue sin ver los datos.
 */
export function puedeRepartirPermiso(autor: AutorPermisos, permiso: Permiso, destino: Rol): boolean {
  if (esPermisoTecnico(permiso)) return false;
  if (esPermisoContable(permiso)) {
    return ROLES_CONTABLES.includes(destino) && (usuarioTienePermiso(autor, permiso) || (destino === "contabilidad" && esRolTotal(autor.rol)));
  }
  return esRolTotal(autor.rol) || usuarioTienePermiso(autor, permiso);
}

/**
 * Lo que un admin puede dar a UNA persona aunque él no lo tenga (28 dic 2026): dar clases de 360 y ser profesor de Habitudes son
 * trabajos que asigna Administración, no poderes suyos. Solo a quien ya es del equipo de aulas o de apoyo, y nunca a un rol entero.
 */
const DELEGABLES: readonly Permiso[] = [
  "docencia.impartir",
  "calificaciones.registrar",
  "expedientes.postular",
  "habitudes.evidencias.subir",
  "habitudes.recursos.leer",
  "habitudes.recursos.subir",
];
const PUEDE_RECIBIRLO: readonly Rol[] = ["docente", "habitudes", "dir_habitudes", "chofer"];

export function puedeDarAPersona(autor: AutorPermisos, permiso: Permiso, persona: { id: string; rol: Rol }): boolean {
  return (
    puedeTocarPersona(autor, persona) &&
    (puedeRepartirPermiso(autor, permiso, persona.rol) || (autor.rol === "admin" && DELEGABLES.includes(permiso) && PUEDE_RECIBIRLO.includes(persona.rol)))
  );
}

/** Funciones que se dan de una vez, con un botón. Por debajo son cambios personales, como los de la lista. */
export const FUNCIONES_POR_PERSONA = {
  clases360: ["docencia.impartir", "calificaciones.registrar", "reuniones.clase_en_linea"],
  profesorHabitudes: ["expedientes.postular", "habitudes.evidencias.subir", "habitudes.recursos.leer", "habitudes.recursos.subir"],
  cartas: ["cartas.leer", "cartas.editar", "cartas.revisar", "cartas.aprobar"],
} as const satisfies Record<string, readonly Permiso[]>;
export type FuncionPersona = keyof typeof FUNCIONES_POR_PERSONA;
/** `solo`: además se le retira lo demás de su rol, para una cuenta que hace únicamente eso. */
export type ModoFuncion = "dar" | "quitar" | "solo";

/** Con «solo» conserva lo de cualquiera del equipo: sus reuniones y preguntarle a Elly. */
const BASICOS: readonly Permiso[] = ["ia.usar", "reuniones.leer"];

export function permisosQueCambia(funcion: FuncionPersona, modo: ModoFuncion, delRol: readonly Permiso[]): { dar: Permiso[]; retirar: Permiso[] } {
  const suyos: readonly Permiso[] = FUNCIONES_POR_PERSONA[funcion];

  return {
    dar: modo === "quitar" ? [] : suyos.filter((p) => !delRol.includes(p)),
    retirar: modo === "solo" ? delRol.filter((p) => !suyos.includes(p) && !BASICOS.includes(p)) : [],
  };
}

/** Una cuenta de estudiante o una contable no se convierte en esto. */
export function puedeDarFuncion(autor: AutorPermisos, persona: { id: string; rol: Rol }, funcion: FuncionPersona, modo: ModoFuncion, delRol: readonly Permiso[]): boolean {
  if (!PUEDE_RECIBIRLO.includes(persona.rol)) return false;
  const { dar, retirar } = permisosQueCambia(funcion, modo, delRol);

  return [...FUNCIONES_POR_PERSONA[funcion], ...dar, ...retirar].every((p) => puedeDarAPersona(autor, p, persona));
}

/**
 * Asistente del contable (decisión del usuario, 23 dic 2026): el rol `contabilidad` SIN esto. Registra, concilia y
 * consulta; aprobar, escribir asientos a mano, cerrar, configurar y la nómina siguen siendo del contable. Se guarda
 * como cambios personales (`usuario_permiso`), no como un rol nuevo, así que cada permiso se puede devolver suelto.
 */
export const PERMISOS_QUE_NO_TIENE_EL_ASISTENTE = [
  "contabilidad.aprobar",
  "contabilidad.asiento_manual",
  "contabilidad.cerrar_periodo",
  "contabilidad.configurar",
  "contabilidad.nomina",
] as const satisfies readonly Permiso[];

/** ¿Puede este autor hacer (o deshacer) asistente del contable a esa persona? */
export function puedeHacerAsistente(autor: AutorPermisos, persona: { id: string; rol: Rol }): boolean {
  return (
    persona.rol === "contabilidad" &&
    puedeTocarPersona(autor, persona) &&
    PERMISOS_QUE_NO_TIENE_EL_ASISTENTE.every((p) => puedeRepartirPermiso(autor, p, persona.rol))
  );
}

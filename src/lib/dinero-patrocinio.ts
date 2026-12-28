/**
 * Quién ve cuánto aporta un patrocinador y de cuánto es cada beca.
 *
 * Solo los dueños y contabilidad (decisión de la Fundación, 27 dic 2026): Administración lleva a los patrocinadores sin
 * cifras, y el equipo de desarrollo tampoco las ve con «Ver como», por eso se mira también el rol real. Se decide por rol
 * y no por permiso porque `patrocinadores.leer` lo comparten todos ellos.
 */
const ROLES_CON_CIFRAS: readonly string[] = ["owner", "contabilidad"];

export function veDineroPatrocinio(usuario: { rol: string; rolReal?: string | null } | null): boolean {
  return usuario !== null && ROLES_CON_CIFRAS.includes(usuario.rol) && ROLES_CON_CIFRAS.includes(usuario.rolReal ?? usuario.rol);
}

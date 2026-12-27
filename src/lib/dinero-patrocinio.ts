/**
 * Quién ve cuánto aporta un patrocinador y de cuánto es cada beca.
 *
 * El equipo de desarrollo mantiene la pantalla pero no ve las cifras, tampoco con «Ver como»: por eso se mira también
 * el rol real. Se decide por rol y no por permiso porque `patrocinadores.leer` lo comparten quienes sí las necesitan.
 */
export function veDineroPatrocinio(usuario: { rol: string; rolReal?: string | null } | null): boolean {
  return usuario !== null && usuario.rol !== "developer" && usuario.rolReal !== "developer";
}

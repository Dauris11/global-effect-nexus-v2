import { obtenerUsuarioActual } from "@/lib/auth";
import { veDineroPatrocinio } from "@/lib/dinero-patrocinio";

/**
 * Si quien abre la pantalla ve los montos de patrocinio. Lo preguntan las consultas y no cada página, para que ninguna
 * pantalla nueva tenga que acordarse. Sin sesión (un trabajo programado) la respuesta es no.
 */
export async function verMontos(): Promise<boolean> {
  return veDineroPatrocinio(await obtenerUsuarioActual());
}

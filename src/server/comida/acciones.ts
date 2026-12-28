"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { registrar } from "@/lib/auditoria";
import { requerirBeneficiosBeca, requerirPermiso } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { ipDeCabeceras } from "@/lib/frecuencia";
import { pasaPuertaPublica } from "@/lib/tope-publico";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { proponerPlatoLibre } from "@/server/ia/plato-libre";
import { inscribirEnBase, inscribirEstudianteEnBase, inscribirPorNombreEnBase, inscripcionDeHoy, retirarPorIdEnBase, revisarEsperaEnBase } from "@/server/comida/nucleo";
import { avisar, cuentasDeEstudiantes } from "@/server/compartidos/avisar";

/**
 * Inscripción al almuerzo del día, quitarse de la lista y revisar la lista de espera.
 *
 * La puerta pública (`/comida`) es la única escritura del sistema que NO exige sesión: el comedor
 * está abierto a quien venga. Las reglas (horario, duplicados, espera) viven en `nucleo.ts` y se
 * aplican aquí en el servidor: validarlas solo en el navegador no serviría de nada cuando la acción
 * se puede invocar directamente.
 *
 * Quitarse, en cambio, solo desde el portal: en la puerta pública cualquiera podría escribir el
 * nombre de otro y dejarlo sin almuerzo.
 */

export type EstadoComida = {
  estado: "inicial" | "ok" | "espera" | "duplicado" | "homonimo" | "fuera_de_hora" | "invalido" | "no_persona" | "retirado" | "no_inscrito";
};

const normalizar = (nombre: string) => nombre.trim().replace(/\s+/g, " ");

function refrescar() {
  // Solo las pantallas de la comida: con `("/", "layout")` cada plato apuntado vaciaba la caché de todo el portal.
  for (const ruta of ["/comida", "/operaciones/comida", "/portal/estudiante/comida"]) revalidatePath(`/[locale]${ruta}`, "page");
}

/** Que Elly no pueda proponerlo no puede impedir que alguien se apunte o se quite. */
const avisarComida = async (estudianteId: string | null | undefined, clave: string, excepto: string) =>
  avisar(await cuentasDeEstudiantes(estudianteId ? [estudianteId] : []), { clave, tipo: "comida", enlace: "/portal/estudiante/comida", excepto });
/** De quién es una línea de la lista; los invitados no tienen expediente. */
const estudianteDeLinea = async (id: string) => (await consultarUna<{ e: string | null }>(`SELECT estudiante_id AS e FROM inscripcion_comida WHERE id = $1`, [id]).catch(() => null))?.e;
const ofrecerPlatoLibre = () => proponerPlatoLibre().catch((error) => console.error("[comida] plato libre", error));

function aEstado(resultado: Awaited<ReturnType<typeof inscribirEnBase>>): EstadoComida {
  if (resultado === "inscrito") return { estado: "ok" };

  return { estado: resultado };
}

export async function inscribirseAComida(_previo: EstadoComida, datos: FormData): Promise<EstadoComida> {
  // Sin sesión y sin tope, un script llenaba la lista con nombres falsos y mandaba a los becados a la
  // espera. 6 por IP cada 10 min alcanza para quien apunta a su grupo desde un mismo teléfono; con Turnstile puesto son 60.
  const puerta = await pasaPuertaPublica(`comida_publica:${ipDeCabeceras(await headers())}`, 6, String(datos.get("cf-turnstile-response") ?? ""));

  if (puerta !== "pasa") return { estado: puerta === "tope" ? "invalido" : "no_persona" };

  const resultado = await inscribirPorNombreEnBase(normalizar(String(datos.get("nombre") ?? "")).slice(0, 80));
  if (resultado === "espera") await ofrecerPlatoLibre();

  if (resultado === "inscrito" || resultado === "espera") refrescar();

  return aEstado(resultado);
}

/**
 * Inscripción desde el portal del estudiante. El nombre sale del expediente de la sesión, NUNCA del
 * formulario: así nadie apunta a otro. El doble plato se evita por su expediente, también si antes se
 * apuntó en la puerta pública.
 */
export async function inscribirmeAComida(_previo: EstadoComida, _datos: FormData): Promise<EstadoComida> {
  void _datos;
  const usuario = await requerirBeneficiosBeca();
  const estudiante = await estudianteDeUsuario(usuario.id);
  // Sin expediente no hay a quién apuntar (y solo con el nombre podría ser otro). La Academia tiene cuenta, pero no almuerzo.
  if (!estudiante.id || !estudiante.becadoActivo) return { estado: "invalido" };
  // El de la sesión es el de Mi perfil, que cada quien cambia a su gusto; en el comedor se sirve por el del expediente.
  const expediente = await consultarUna<{ nombre: string }>("SELECT nombre FROM estudiante WHERE id = $1", [estudiante.id]);
  if (!expediente) return { estado: "invalido" };
  const resultado = await inscribirEnBase(normalizar(expediente.nombre), estudiante.id);
  if (resultado === "espera") await ofrecerPlatoLibre();

  if (resultado === "inscrito" || resultado === "espera") refrescar();

  return aEstado(resultado);
}

/** El estudiante se quita de la lista (o de la espera) de hoy. Sale tachado en la lista impresa. */
export async function quitarmeDeComida(_previo: EstadoComida, _datos: FormData): Promise<EstadoComida> {
  void _datos;
  const usuario = await requerirBeneficiosBeca();
  const estudiante = await estudianteDeUsuario(usuario.id);
  const fila = estudiante.id ? await inscripcionDeHoy(estudiante.id) : null;
  const resultado = fila ? await retirarPorIdEnBase(fila) : "no_inscrito";

  if (resultado !== "ok") return { estado: resultado };

  await ofrecerPlatoLibre();
  refrescar();

  return { estado: "retirado" };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Administración apunta a un becado en la lista de hoy (o en la espera, si ya cerró). Queda quién lo hizo en la auditoría. */
export async function inscribirEstudiante(estudianteId: string): Promise<EstadoComida> {
  const usuario = await requerirPermiso("operaciones.escribir");
  if (!UUID.test(estudianteId)) return { estado: "invalido" };

  const resultado = await inscribirEstudianteEnBase(estudianteId);
  if (resultado !== "inscrito" && resultado !== "espera") return { estado: resultado };

  await registrar({ usuarioId: usuario.id, accion: "comida.inscrito_por_administracion", entidad: "estudiante", entidadId: estudianteId, datos: { estado: resultado } });
  if (resultado === "espera") await ofrecerPlatoLibre();
  await avisarComida(estudianteId, resultado === "espera" ? "comidaEspera" : "comidaInscrito", usuario.id);
  refrescar();

  return aEstado(resultado);
}

/** Administración quita a alguien de la lista o de la espera de hoy. No se borra: sale tachado. */
export async function quitarDeLaLista(id: string): Promise<EstadoComida> {
  const usuario = await requerirPermiso("operaciones.escribir");
  if (!UUID.test(id)) return { estado: "invalido" };

  const resultado = await retirarPorIdEnBase(id);
  if (resultado !== "ok") return { estado: resultado };

  await registrar({ usuarioId: usuario.id, accion: "comida.quitado_por_administracion", entidad: "inscripcion_comida", entidadId: id });
  await ofrecerPlatoLibre();
  await avisarComida(await estudianteDeLinea(id), "comidaQuitado", usuario.id);
  refrescar();

  return { estado: "retirado" };
}

/**
 * Administración aprueba o rechaza a alguien de la lista de espera. Aprobar solo si un inscrito del
 * cierre dejó su plato libre (lo comprueba el núcleo con las filas bloqueadas).
 */
export async function revisarEspera(
  id: string,
  decision: "inscrito" | "rechazado",
): Promise<{ ok: boolean; motivo?: "sin_cupo" | "ya_revisada" | "invalido" }> {
  const usuario = await requerirPermiso("operaciones.escribir");

  if (!UUID.test(id)) return { ok: false, motivo: "invalido" };
  if (decision !== "inscrito" && decision !== "rechazado") return { ok: false, motivo: "invalido" };

  const resultado = await revisarEsperaEnBase(id, decision, usuario.id);

  if (resultado !== "ok") return { ok: false, motivo: resultado };

  await registrar({
    usuarioId: usuario.id,
    accion: decision === "inscrito" ? "comida.espera_aprobada" : "comida.espera_rechazada",
    entidad: "inscripcion_comida",
    entidadId: id,
  });
  await avisarComida(await estudianteDeLinea(id), decision === "inscrito" ? "comidaPlato" : "comidaSinPlato", usuario.id);
  refrescar();

  return { ok: true };
}

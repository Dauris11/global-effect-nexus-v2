"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { registrar } from "@/lib/auditoria";
import { requerirBeneficiosBeca, requerirPermiso } from "@/lib/auth";
import { ipDeCabeceras, permitirFrecuencia } from "@/lib/frecuencia";
import { esPersona } from "@/lib/turnstile";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { proponerPlatoLibre } from "@/server/ia/plato-libre";
import { inscribirEnBase, retirarEnBase, revisarEsperaEnBase } from "@/server/comida/nucleo";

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
  estado: "inicial" | "ok" | "espera" | "duplicado" | "fuera_de_hora" | "invalido" | "no_persona" | "retirado" | "no_inscrito";
};

const normalizar = (nombre: string) => nombre.trim().replace(/\s+/g, " ");

function refrescar() {
  // El contador de la portada, `/comida`, la lista del comedor y la página del estudiante.
  revalidatePath("/", "layout");
}

/** Que Elly no pueda proponerlo no puede impedir que alguien se apunte o se quite. */
const ofrecerPlatoLibre = () => proponerPlatoLibre().catch((error) => console.error("[comida] plato libre", error));

function aEstado(resultado: Awaited<ReturnType<typeof inscribirEnBase>>): EstadoComida {
  if (resultado === "inscrito") return { estado: "ok" };

  return { estado: resultado };
}

export async function inscribirseAComida(_previo: EstadoComida, datos: FormData): Promise<EstadoComida> {
  // Sin sesión y sin tope, un script llenaba la lista con nombres falsos y mandaba a los becados a la
  // espera. 6 por IP cada 10 min alcanza para quien apunta a su grupo desde un mismo teléfono.
  if (!(await permitirFrecuencia(`comida_publica:${ipDeCabeceras(await headers())}`, 6, 10 * 60_000))) return { estado: "invalido" };
  if (!(await esPersona(String(datos.get("cf-turnstile-response") ?? "")))) return { estado: "no_persona" };

  const resultado = await inscribirEnBase(normalizar(String(datos.get("nombre") ?? "")).slice(0, 80), null);
  if (resultado === "espera") await ofrecerPlatoLibre();

  if (resultado === "inscrito" || resultado === "espera") refrescar();

  return aEstado(resultado);
}

/**
 * Inscripción desde el portal del estudiante. El nombre sale del expediente de la sesión, NUNCA del
 * formulario: así nadie apunta a otro, y como es el mismo `nombre` de la puerta pública, `UNIQUE
 * (nombre, fecha)` sigue evitando el doble plato.
 */
export async function inscribirmeAComida(_previo: EstadoComida, _datos: FormData): Promise<EstadoComida> {
  void _datos;
  const usuario = await requerirBeneficiosBeca();
  const estudiante = await estudianteDeUsuario(usuario.id);
  const resultado = await inscribirEnBase(normalizar(estudiante.nombre), estudiante.id);
  if (resultado === "espera") await ofrecerPlatoLibre();

  if (resultado === "inscrito" || resultado === "espera") refrescar();

  return aEstado(resultado);
}

/** El estudiante se quita de la lista (o de la espera) de hoy. Sale tachado en la lista impresa. */
export async function quitarmeDeComida(_previo: EstadoComida, _datos: FormData): Promise<EstadoComida> {
  void _datos;
  const usuario = await requerirBeneficiosBeca();
  const estudiante = await estudianteDeUsuario(usuario.id);
  const resultado = await retirarEnBase(normalizar(estudiante.nombre));

  if (resultado !== "ok") return { estado: resultado };

  await ofrecerPlatoLibre();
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

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return { ok: false, motivo: "invalido" };
  if (decision !== "inscrito" && decision !== "rechazado") return { ok: false, motivo: "invalido" };

  const resultado = await revisarEsperaEnBase(id, decision, usuario.id);

  if (resultado !== "ok") return { ok: false, motivo: resultado };

  await registrar({
    usuarioId: usuario.id,
    accion: decision === "inscrito" ? "comida.espera_aprobada" : "comida.espera_rechazada",
    entidad: "inscripcion_comida",
    entidadId: id,
  });
  refrescar();

  return { ok: true };
}

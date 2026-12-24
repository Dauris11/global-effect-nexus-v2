"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";

import { redirigir } from "@/i18n/navigation";
import { requerirRol } from "@/lib/auth";
import {
  MAXIMO_CARACTERES_PREGUNTA,
  type EstadoChat,
} from "@/lib/ia";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import { conversarComo } from "@/server/ia/agente";
import {
  obtenerConversacionUsuario,
  ultimaConversacionUsuario,
} from "@/server/ia/conversaciones";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import {
  asegurarConversacion,
  guardarMensaje,
  instruccionesPara,
  mensajesDeConversacion,
  preguntasEnLaUltimaHora,
  turnosDe,
} from "@/server/ia/estudiante";

/**
 * Pregunta del estudiante al asistente.
 *
 * Orden de las comprobaciones, que importa: primero el rol, después el permiso
 * `ia.usar`, después la ficha y solo al final el límite de uso. Así nadie
 * descubre cuánto le queda de cuota en un portal al que no debería entrar.
 *
 * La pregunta se guarda DESPUÉS de que el modelo responda, no antes: si la
 * llamada falla, la conversación queda como estaba y el estudiante puede
 * reintentar, en vez de arrastrar una pregunta sin respuesta en el historial.
 */

/** Preguntas por hora y por estudiante. Es un tope de gasto, no de abuso. */
const LIMITE_POR_HORA = 20;

/**
 * El estado vive en `@/lib/ia` y aquí solo se reexporta.
 *
 * Lo comparten los dos chats, y el componente que los dibuja necesita un solo
 * tipo (ver su cabecera allí). Se reexporta para no romper a quien ya lo
 * importaba desde aquí.
 */
export type { EstadoChat } from "@/lib/ia";

export async function preguntarAlAsistente(
  _previo: EstadoChat,
  datos: FormData,
): Promise<EstadoChat> {
  const usuario = await requerirRol(["estudiante"]);

  if (!usuarioTienePermiso(usuario, "ia.usar")) return { estado: "sin_permiso" };

  const estudiante = await estudianteDeUsuario(usuario.id);

  const pregunta = String(datos.get("pregunta") ?? "").trim();

  if (!pregunta) return { estado: "vacia" };
  if (pregunta.length > MAXIMO_CARACTERES_PREGUNTA) return { estado: "larga" };

  if ((await preguntasEnLaUltimaHora(usuario.id)) >= LIMITE_POR_HORA) {
    return { estado: "limite" };
  }

  // El historial se lee antes de llamar al modelo y la pregunta nueva se añade
  // al final en memoria: es lo que el modelo necesita ver, sin haber escrito
  // todavía nada en la base.
  const nueva = String(datos.get("nueva_conversacion") ?? "") === "1";
  const pedida = String(datos.get("conversacion_id") ?? "").trim() || null;
  const conversacionPrevia = nueva
    ? null
    : pedida
      ? (await obtenerConversacionUsuario(usuario.id, "estudiantil", pedida))?.id ?? null
      : await ultimaConversacionUsuario(usuario.id, "estudiantil");
  const historial = conversacionPrevia
    ? await mensajesDeConversacion(conversacionPrevia, 20, usuario.id)
    : [];

  const instrucciones = await instruccionesPara(estudiante, usuario.idioma);
  const respuesta = await conversarComo(
    usuario,
    instrucciones,
    [...turnosDe(historial), { rol: "user", contenido: pregunta }],
    conversacionPrevia,
  );

  if (respuesta.estado === "cuota" || respuesta.estado === "limite") {
    return { estado: "limite" };
  }
  if (respuesta.estado === "entrada_invalida") return { estado: "entrada_invalida" };
  if (respuesta.estado === "sin_clave") return { estado: "sin_clave" };
  if (respuesta.estado === "rechazada") return { estado: "rechazada" };
  if (respuesta.estado === "fallo") return { estado: "error" };

  const conversacionId =
    conversacionPrevia ??
    (await asegurarConversacion(usuario.id, tituloDe(pregunta), null, true));

  if (!conversacionId) return { estado: "error" };

  await guardarMensaje(conversacionId, "user", pregunta);
  await guardarMensaje(
    conversacionId,
    "assistant",
    respuesta.texto,
    respuesta.tokens,
  );

  revalidatePath("/[locale]/portal/estudiante/chat", "page");
  if (!conversacionPrevia) {
    redirigir(`/portal/estudiante/chat?chat=${conversacionId}`, await getLocale());
  }

  return { estado: "ok" };
}

/** Título de la conversación: la primera pregunta, recortada. */
function tituloDe(pregunta: string): string {
  return pregunta.length <= 60 ? pregunta : `${pregunta.slice(0, 57)}...`;
}

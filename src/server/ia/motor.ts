import {
  ErrorModelo,
  type BloqueLlamada,
  type BloqueResultado,
  type MensajeModelo,
  type ParametrosModelo,
  type RespuestaModelo,
} from "@/lib/gemini";
import { flujoModelo, hayClaveIA } from "@/lib/modelo-ia";
import type { UsoIA } from "@/lib/ia";
import type { EventoTurno } from "@/lib/ia-eventos";
import { envolverDatos } from "@/lib/ia-seguridad";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import { actualizarAccion, registrarAccion } from "@/server/ia/cadena";
import {
  definiciones,
  herramientasVisibles,
  puedeUsarHerramienta,
} from "@/server/ia/herramientas";
import type { Herramienta, UsuarioHerramienta } from "@/server/ia/herramientas/tipos";

/**
 * Bucle del agente: el modelo pide herramientas, el motor las atiende y vuelve
 * a llamar hasta que responde con texto.
 *
 * Reglas que este archivo hace cumplir (prompt de IA, §4):
 *
 *   1. El modelo solo ve las herramientas de su rol. Si pide otra, se rechaza y
 *      queda anotado como intento.
 *   2. `automatica` se ejecuta; `confirmacion` solo se PROPONE. La aprobación es
 *      otra petición (`aprobarAccionIA`) hecha por la persona: el modelo nunca
 *      puede aprobarse a sí mismo.
 *   3. Lo que devuelve una herramienta viaja envuelto como dato no confiable.
 *   4. El permiso se vuelve a comprobar aquí aunque la lista ya esté filtrada.
 *
 * El proveedor del modelo se inyecta para poder probar el bucle sin red ni
 * clave (`scripts/probar-elly-ai.ts`).
 */

export type FlujoModelo = {
  alTexto: (aviso: (texto: string) => void) => void;
  final: () => Promise<RespuestaModelo>;
};

export type ProveedorModelo = (parametros: ParametrosModelo) => FlujoModelo;

/** Tope de vueltas: un modelo que encadena herramientas sin parar no gasta sin límite. */
const MAXIMO_PASOS = 6;

/** Proveedor real (OpenAI o Gemini, ver `modelo-ia.ts`), o `null` si falta la clave. */
export function proveedorModelo(): ProveedorModelo | null {
  return hayClaveIA() ? (parametros) => flujoModelo(parametros) : null;
}

export type ResultadoTurno = {
  texto: string;
  uso: UsoIA;
  propuestas: number;
};

export async function ejecutarTurno({
  proveedor,
  usuario,
  idioma,
  agente,
  conversacionId,
  sistema,
  turnos,
  documento,
  modelo,
  maximoTokens,
  modo = "acciones",
  maxPasos = MAXIMO_PASOS,
  emitir,
}: {
  proveedor: ProveedorModelo;
  usuario: UsuarioHerramienta;
  idioma: "es" | "en";
  agente: string;
  conversacionId: string | null;
  sistema: string;
  turnos: readonly { rol: "user" | "assistant"; contenido: string }[];
  /** PDF o foto adjuntos al ÚLTIMO turno del usuario: el modelo los ve en este turno. */
  documento?: { mime: string; base64: string } | null;
  modelo: string;
  maximoTokens: number;
  modo?: "consultas" | "acciones";
  maxPasos?: number;
  emitir: (evento: EventoTurno) => void;
}): Promise<ResultadoTurno | { error: "rechazada" | "fallo" | "limite" | "sin_clave" }> {
  const visibles = herramientasVisibles(usuario, modo);
  const mensajes: MensajeModelo[] = turnos.map((t, i) => ({
    role: t.rol,
    content:
      documento && i === turnos.length - 1 && t.rol === "user"
        ? [{ type: "archivo" as const, mime: documento.mime, base64: documento.base64 }, { type: "text" as const, text: t.contenido }]
        : t.contenido,
  }));

  const inicio = Date.now();
  let texto = "";
  let entrada = 0;
  let salida = 0;
  let cache = 0;
  let propuestas = 0;
  // Con respaldo entre proveedores, el que respondió puede no ser el primero.
  let modeloReal = modelo;
  const topePasos = Math.min(Math.max(maxPasos, 1), 20);

  for (let paso = 0; paso < topePasos; paso++) {
    emitir({ t: "fase", fase: paso === 0 ? "pensando" : "razonando" });

    const flujo = proveedor({
      model: modelo,
      max_tokens: maximoTokens,
      system: sistema,
      messages: mensajes,
      // Solo se prueban proveedores que lean el tipo de archivo adjunto.
      ...(documento ? { requiere: documento.mime === "application/pdf" ? ("pdf" as const) : ("imagen" as const) } : {}),
      ...(visibles.length > 0 ? { tools: definiciones(visibles) } : {}),
    });

    flujo.alTexto((fragmento) => {
      texto += fragmento;
      emitir({ t: "delta", texto: fragmento });
    });

    let respuesta: RespuestaModelo;

    try {
      respuesta = await flujo.final();
    } catch (error) {
      // 429 de la capa gratuita: se distingue para decírselo a la persona.
      if (error instanceof ErrorModelo && error.tipo === "limite") return { error: "limite" };
      if (error instanceof ErrorModelo && error.tipo === "sin_clave") return { error: "sin_clave" };

      throw error;
    }

    modeloReal = respuesta.modelo ?? modeloReal;
    entrada += respuesta.usage.input_tokens;
    salida += respuesta.usage.output_tokens;
    cache += respuesta.usage.cache_read_input_tokens ?? 0;

    if (respuesta.stop_reason === "refusal") return { error: "rechazada" };
    if (respuesta.stop_reason !== "tool_use") break;

    mensajes.push({ role: "assistant", content: respuesta.content });

    const resultados: BloqueResultado[] = [];

    for (const bloque of respuesta.content) {
      if (bloque.type !== "tool_use") continue;

      const resultado = await atender({
        bloque,
        visibles,
        usuario,
        idioma,
        agente,
        conversacionId,
        modo,
        emitir,
      });

      if (resultado.propuesta) propuestas++;

      resultados.push({
        type: "tool_result",
        tool_use_id: bloque.id,
        is_error: resultado.error,
        // Dato no confiable. `envolverDatos` desarma cualquier etiqueta nuestra
        // dentro del texto: sin eso, un fragmento o una tarea podría cerrar el
        // bloque y seguir escribiendo como si fuera una instrucción.
        content: envolverDatos(resultado.texto),
      });
    }

    mensajes.push({ role: "user", content: resultados });
  }

  return {
    texto: texto.trim(),
    propuestas,
    uso: { modelo: modeloReal, entrada, salida, cache, latenciaMs: Date.now() - inicio },
  };
}

async function atender({
  bloque,
  visibles,
  usuario,
  idioma,
  agente,
  conversacionId,
  modo,
  emitir,
}: {
  bloque: BloqueLlamada;
  visibles: readonly Herramienta[];
  usuario: UsuarioHerramienta;
  idioma: "es" | "en";
  agente: string;
  conversacionId: string | null;
  modo: "consultas" | "acciones";
  emitir: (evento: EventoTurno) => void;
}): Promise<{ texto: string; error: boolean; propuesta: boolean }> {
  const argumentos = (
    bloque.input && typeof bloque.input === "object" ? bloque.input : {}
  ) as Record<string, unknown>;

  const herramienta = visibles.find((h) => h.nombre === bloque.name);

  // Una herramienta que el rol/permiso no tiene: se rechaza y se anota. Que un modelo la
  // pida es una señal (inyección de instrucciones, o un prompt mal armado).
  if (!herramienta || !puedeUsarHerramienta(usuario, herramienta, modo)) {
    await registrarAccion({
      usuarioId: usuario.id,
      agente,
      conversacionId,
      herramienta: bloque.name,
      argumentos,
      estado: "rechazada",
    }).catch((e) => console.error("[ia] no se pudo anotar el rechazo", e));

    return { texto: "Herramienta no disponible para este rol o modo.", error: true, propuesta: false };
  }

  const resumen = herramienta.resumir(argumentos, idioma);

  if (herramienta.nivel === "confirmacion") {
    emitir({ t: "paso", id: bloque.id, herramienta: herramienta.nombre, estado: "ok", resumen });

    const accionId = await registrarAccion({
      usuarioId: usuario.id,
      agente,
      conversacionId,
      herramienta: herramienta.nombre,
      argumentos,
      estado: "propuesta",
    });

    emitir({ t: "aprobacion", accionId, herramienta: herramienta.nombre, resumen });

    return {
      texto:
        "PROPUESTA registrada. NO se ha ejecutado nada: la persona debe aprobarla en la tarjeta. " +
        "No digas que ya está hecho.",
      error: false,
      propuesta: true,
    };
  }

  emitir({ t: "paso", id: bloque.id, herramienta: herramienta.nombre, estado: "ejecutando", resumen });

  const accionId = await registrarAccion({
    usuarioId: usuario.id,
    agente,
    conversacionId,
    herramienta: herramienta.nombre,
    argumentos,
    estado: "aprobada",
  });

  try {
    const resultado = await herramienta.ejecutar(usuario, argumentos, { agente });

    await actualizarAccion(accionId, {
      estado: resultado.ok ? "ejecutada" : "fallida",
      resultado: { texto: resultado.texto.slice(0, 500) },
    });

    emitir({
      t: "paso",
      id: bloque.id,
      herramienta: herramienta.nombre,
      estado: resultado.ok ? "ok" : "error",
      resumen,
    });

    return { texto: resultado.texto, error: !resultado.ok, propuesta: false };
  } catch (error) {
    console.error("[ia] fallo en la herramienta", herramienta.nombre, error);
    await actualizarAccion(accionId, { estado: "fallida" }).catch(() => {});
    emitir({ t: "paso", id: bloque.id, herramienta: herramienta.nombre, estado: "error", resumen });

    return { texto: "La herramienta falló.", error: true, propuesta: false };
  }
}

import { NextRequest, NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { MAXIMO_CARACTERES_PREGUNTA } from "@/lib/ia";
import { ensamblarSistema, revisarEntrada } from "@/lib/ia-seguridad";
import { usuarioTienePermiso } from "@/lib/rbac";
import {
  configDelAgente,
  miConsumo,
  registrarUso,
  verificarAcceso,
  type EstiloRespuestaAgente,
} from "@/server/ia/agente";
import { guardarAdjunto } from "@/server/ia/adjuntos";
import { guardarMensajeEnConversacion } from "@/server/ia/conversaciones";
import { prepararTurno } from "@/server/ia/contexto";
import type { EventoFlujo } from "@/lib/ia-eventos";
import { ejecutarTurno, proveedorModelo } from "@/server/ia/motor";
import { modeloIA } from "@/lib/modelo-ia";
import { leerArchivo } from "@/server/subidas/leer";

/**
 * Chat del asistente con respuesta en vivo.
 *
 * Responde con líneas JSON (una por evento, ver `EventoTurno`): el texto llega
 * a medida que el modelo lo escribe, los pasos de herramienta se anuncian
 * mientras corren y una escritura propuesta llega como tarjeta de aprobación.
 *
 * El agente lo decide el servidor con el rol de la sesión (`configDelAgente`);
 * el cuerpo de la petición solo trae el texto, nunca un agente ni un rol.
 */

const MAXIMO_TOKENS = 4096;

export const maxDuration = 60;

/**
 * Qué está viendo la persona, para que Elly pueda trabajar sobre esa pantalla («ponle
 * estas notas» en el expediente de alguien). Solo se acepta una ruta con forma de ruta:
 * el valor llega del navegador y es dato, nunca instrucción.
 */
function pantallaActual(ruta: string): string {
  if (!/^\/[\w\-/.]{0,200}$/.test(ruta)) return "";

  const limpia = ruta.replace(/^\/(es|en)(?=\/|$)/, "") || "/";
  const estudiante = /^\/expedientes\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(limpia)?.[1];

  return `\n\nPANTALLA ACTUAL de la persona: ${limpia}.${estudiante ? ` Está viendo el expediente del estudiante con id ${estudiante}: si pide notas o materias «de este estudiante», usa ese id sin preguntárselo.` : ""}`;
}

const REGLA_ESTILO: Record<EstiloRespuestaAgente, string> = {
  conciso: "\n\nESTILO DE RESPUESTA: sé muy breve y directo (máximo 2-3 frases salvo enumeraciones necesarias).",
  normal: "",
  detallado: "\n\nESTILO DE RESPUESTA: responde de forma completa y clara, detallando cifras, pasos y referencias útiles.",
};

export async function POST(peticion: NextRequest) {
  const usuario = await usuarioVerificado();

  if (!usuario) return new NextResponse("No autorizado", { status: 401 });
  // «Ver como usuario» es para mirar: la conversación, las propuestas y el consumo serían de la otra persona.
  if (usuario.suplantando) return NextResponse.json({ error: "sinPermiso" }, { status: 409 });
  if (!usuarioTienePermiso(usuario, "ia.usar")) {
    return NextResponse.json({ error: "sinPermiso" }, { status: 403 });
  }

  // Texto solo (JSON) o texto con un adjunto (multipart: `contenido` + `adjunto`). El adjunto llega como
  // referencia de subida directa (`CampoArchivo`) o como `File` de los de antes.
  let crudo = "";
  let archivo: File | null = null;
  let soltarAdjunto: () => Promise<void> = async () => undefined;
  let ruta = "";
  let modoPedido: "consultas" | "acciones" = "consultas";
  let conversacionIdPedida: string | null = null;
  let nuevaConversacion = false;

  if ((peticion.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const datos = await peticion.formData().catch(() => null);

    crudo = String(datos?.get("contenido") ?? "").trim();
    ruta = String(datos?.get("ruta") ?? "");
    modoPedido = String(datos?.get("modo") ?? "") === "acciones" ? "acciones" : "consultas";
    const convCruda = String(datos?.get("conversacionId") ?? "").trim();
    conversacionIdPedida = convCruda || null;
    nuevaConversacion = String(datos?.get("nuevaConversacion") ?? "") === "true";

    if (datos?.get("adjunto")) {
      // Los adjuntos son del equipo: al estudiante se le niega antes de descargar nada del bucket temporal.
      if (usuario.rol === "estudiante") return NextResponse.json({ error: "adjuntoNoPermitido" }, { status: 403 });

      const leido = await leerArchivo(datos, "adjunto", usuario.id);

      if (leido.invalido && !leido.archivo) {
        return NextResponse.json({ error: "adjuntoInvalido", motivo: "vacio" }, { status: 400 });
      }
      archivo = leido.archivo;
      soltarAdjunto = leido.soltar;
    }
  } else {
    const cuerpo = (await peticion.json().catch(() => null)) as {
      contenido?: unknown;
      ruta?: unknown;
      modo?: unknown;
      conversacionId?: unknown;
      nuevaConversacion?: unknown;
    } | null;

    ruta = typeof cuerpo?.ruta === "string" ? cuerpo.ruta : "";
    modoPedido = cuerpo?.modo === "acciones" ? "acciones" : "consultas";
    conversacionIdPedida =
      typeof cuerpo?.conversacionId === "string" && cuerpo.conversacionId.trim()
        ? cuerpo.conversacionId.trim()
        : null;
    nuevaConversacion = cuerpo?.nuevaConversacion === true;
    crudo = typeof cuerpo?.contenido === "string" ? cuerpo.contenido.trim() : "";
  }

  // Los adjuntos son del equipo: el estudiante no sube documentos al asistente.
  if (archivo && usuario.rol === "estudiante") return NextResponse.json({ error: "adjuntoNoPermitido" }, { status: 403 });

  // Un adjunto sin texto es una petición válida: «mira esto».
  if (!crudo && archivo) crudo = usuario.idioma === "en" ? "Review this document." : "Revisa este documento.";

  if (!crudo) return NextResponse.json({ error: "mensajeVacio" }, { status: 400 });

  if (crudo.length > MAXIMO_CARACTERES_PREGUNTA) {
    return NextResponse.json({ error: "mensajeLargo" }, { status: 400 });
  }

  // Código, JSON, etiquetas, marcadores de rol u órdenes a la IA: se rechaza
  // antes de gastar una llamada. Es la primera capa, no la única (ver
  // `ia-seguridad.ts`).
  const revision = revisarEntrada(crudo);

  if (!revision.ok) {
    return NextResponse.json({ error: "entradaInvalida", motivo: revision.motivo }, { status: 400 });
  }

  let contenido = revision.texto;

  const config = await configDelAgente(usuario.rol);
  const acceso = await verificarAcceso(usuario, config);

  if (acceso !== "ok") {
    const codigo = acceso === "cuota" ? "cuota" : acceso === "limite" ? "limite" : "inactivo";

    return NextResponse.json({ error: codigo }, { status: 429 });
  }

  const puedeAccionar =
    config.permiteAcciones && usuarioTienePermiso(usuario, "ia.acciones");
  const modoEfectivo =
    modoPedido === "acciones" && puedeAccionar ? "acciones" : "consultas";

  const proveedor = proveedorModelo();

  if (!proveedor) return NextResponse.json({ error: "sin_clave" }, { status: 503 });

  // El archivo se comprueba (tipo, tamaño y firma real) y se guarda unos minutos: el modelo lo ve
  // en este turno y las herramientas lo leen después por id.
  let documento: { mime: string; base64: string } | null = null;

  if (archivo) {
    const guardado = await guardarAdjunto(usuario.id, archivo);

    // Lo guardado queda en `ia_adjunto` (o se rechazó): la copia del bucket temporal ya no sirve.
    await soltarAdjunto();

    if (guardado.estado !== "ok") return NextResponse.json({ error: "adjuntoInvalido", motivo: guardado.estado }, { status: 400 });

    documento = { mime: guardado.adjunto.mime, base64: guardado.base64 };
    contenido += `\n\n[Adjunto: «${guardado.adjunto.nombre}» · id ${guardado.adjunto.id} · ${guardado.adjunto.mime}]`;
  }

  const turno = await prepararTurno(usuario, contenido, {
    conversacionId: conversacionIdPedida,
    nuevaConversacion,
  });

  if ("error" in turno) return NextResponse.json({ error: turno.error }, { status: 409 });

  const codificador = new TextEncoder();
  // La pregunta ya está guardada: sin esta nota, el chat quedaría con una pregunta que nadie contestó.
  const guardarFallo = async (conversacion: { id: string } | null) => {
    if (!conversacion) return;
    await guardarMensajeEnConversacion(
      conversacion.id,
      "assistant",
      usuario.idioma === "en" ? "I could not finish this answer. Please ask me again." : "No pude terminar esta respuesta. Vuelve a preguntármelo.",
    ).catch((e) => console.error("[ia] no se pudo anotar el fallo", e));
  };

  const flujo = new ReadableStream({
    async start(controlador) {
      // Quien cierra la pestaña corta el flujo, no el trabajo: la respuesta se guarda y el gasto se anota igual.
      const emitir = (evento: EventoFlujo) => {
        try {
          controlador.enqueue(codificador.encode(`${JSON.stringify(evento)}\n`));
        } catch {
          /* ya no hay nadie escuchando */
        }
      };
      let guardada: { id: string; titulo: string } | null = null;

      try {
        guardada = await turno.guardarPregunta();
        const conversacionId = guardada?.id ?? null;

        if (conversacionId) emitir({ t: "guardada", conversacionId });

        const reglaModo =
          modoEfectivo === "acciones"
            ? "\n\nMODO ACTIVO: ACCIONES. Puedes ejecutar consultas y proponer todas las acciones habilitadas para los permisos de esta persona."
            : "\n\nMODO ACTIVO: CONSULTAS. Responde preguntas y usa solo herramientas de lectura; no ejecutes ni propongas escrituras.";

        const resultado = await ejecutarTurno({
          proveedor,
          usuario,
          idioma: usuario.idioma,
          agente: config.clave,
          conversacionId,
          sistema: ensamblarSistema(
            `${turno.sistema}${pantallaActual(ruta)}${REGLA_ESTILO[config.estiloRespuesta]}${reglaModo}`,
            config.instrucciones,
          ),
          turnos: turno.turnos,
          documento,
          // Un modelo guardado de otro proveedor se ignora (ver `modeloIA`).
          modelo: modeloIA(config.modelo),
          maximoTokens: config.maximoTokens ?? MAXIMO_TOKENS,
          modo: modoEfectivo,
          maxPasos: config.maxPasosAccion,
          emitir,
        });

        if (resultado.uso.entrada + resultado.uso.salida > 0) {
          await registrarUso(usuario, config.clave, conversacionId, resultado.uso).catch((e) =>
            console.error("[ia] no se pudo registrar el uso", e),
          );
        }

        if ("error" in resultado) {
          await guardarFallo(guardada);
          emitir({ t: "error", codigo: resultado.error });
        } else {
          if (guardada) await guardarMensajeEnConversacion(guardada.id, "assistant", resultado.texto, resultado.uso.salida);

          const consumo = await miConsumo(usuario);

          emitir({
            t: "fin",
            texto: resultado.texto,
            entrada: resultado.uso.entrada,
            salida: resultado.uso.salida,
            conversacionId,
            titulo: guardada?.titulo ?? null,
          });
          emitir({
            t: "consumo",
            usados: consumo.usados,
            tope: consumo.tope,
            aviso: consumo.aviso,
            porcentaje: consumo.porcentaje,
            origenTope: consumo.origenTope,
          });
        }
      } catch (error) {
        console.error("[ia] fallo en el turno", error);
        await guardarFallo(guardada);
        emitir({ t: "error", codigo: "fallo" });
      } finally {
        try {
          controlador.close();
        } catch {
          /* ya lo cerró quien se fue */
        }
      }
    },
  });

  return new Response(flujo, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}

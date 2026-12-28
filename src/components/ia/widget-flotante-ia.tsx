"use client";

import { esRolTotal } from "@/lib/rbac";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  HelpCircle,
  History,
  Lock,
  MessageSquare,
  MessageSquarePlus,
  Paperclip,
  Send,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "@/components/ui/icon";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import {
  estadoEnVivo,
  MensajeIA,
  PasosYTarjetas,
  type MensajeLocal,
  type PasoVisible,
} from "@/components/ia/mensaje-ia";
import { BotonMicrofono, InterruptorModoVoz, type TextosVoz } from "@/components/ia/controles-voz";
import { useDictado, useHabla, useModoVoz } from "@/components/ia/use-voz";
import { useConversacion } from "@/components/ia/use-conversacion";
import { BotonConversar, VentanaConversacion } from "@/components/ia/ventana-conversacion";
import { MedidorConsumo, type ConsumoVisible } from "@/components/ia/medidor-consumo";
import type { TarjetaAccion } from "@/components/ia/tarjeta-accion";
import { AiOrb, type EstadoOrbe } from "@/components/ui/ai-orb";
import { useRouter } from "@/i18n/navigation";
import { leerFlujo } from "@/lib/ia-eventos";
import { codificarReferencia, type ReferenciaSubida } from "@/lib/subidas";
import type { Permiso, Rol } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import {
  cargarConversacionWidget,
  eliminarConversacionWidget,
  enviarMensajeWidget,
  listarConversacionesWidget,
  sugerirNavegacion,
  type AccionSugerida,
  type MensajeWidget,
  type ModoAgente,
  type ResumenConversacion,
} from "@/server/ia/asistente-global";
import { miConsumoIA } from "@/server/ia/aprobaciones";
import { descartarSubida } from "@/server/subidas/acciones";
import { Button } from "@/components/ui/button";

/** Estado del orbe → clave de `widgetIA.orbe` (next-intl no admite guiones raros en claves). */
const CLAVE_ORBE: Record<EstadoOrbe, string> = {
  idle: "listo",
  listening: "escuchando",
  thinking: "pensando",
  reasoning: "razonando",
  "tool-call": "usandoHerramienta",
  "tool-result": "leyendoResultado",
  streaming: "escribiendo",
  "waiting-approval": "esperandoAprobacion",
  error: "error",
  done: "hecho",
};

/** Error del servidor → clave de `widgetIA`. Lo que no esté, es genérico. */
const ERRORES: Record<string, string> = {
  cuota: "errorCuota",
  limite: "errorLimite",
  inactivo: "errorInactivo",
  sinPermiso: "errorInactivo",
  mensajeLargo: "errorLargo",
  entradaInvalida: "errorEntrada",
  adjuntoInvalido: "errorAdjunto",
  adjuntoNoPermitido: "errorAdjunto",
};

export function WidgetFlotanteIA({
  usuario,
}: {
  usuario: {
    id: string;
    nombre: string;
    rol: Rol;
    idioma: "es" | "en";
    puedeAccionar?: boolean;
    permisos?: readonly Permiso[];
  };
}) {
  const t = useTranslations("widgetIA");
  const tRoles = useTranslations("roles");
  const router = useRouter();
  const reducido = useReducedMotion() ?? false;

  const esEstudiante = usuario.rol === "estudiante";
  const puedeAccionar = usuario.puedeAccionar ?? !esEstudiante;

  const [abierto, setAbierto] = useState(false);
  // Al bajar por una lista el botón se aparta (tapaba la última columna y el «Rechazar» de la fila de abajo,
  // revisión de UX dic 2026); vuelve al subir o al llegar al final, donde el contenido ya le deja hueco.
  const [apartado, setApartado] = useState(false);
  useEffect(() => {
    let anterior = window.scrollY;
    const alMover = () => {
      const y = window.scrollY;
      const alFinal = window.innerHeight + y >= document.documentElement.scrollHeight - 96;
      if (alFinal || y < anterior - 4) setApartado(false);
      else if (y > anterior + 4 && y > 80) setApartado(true);
      anterior = y;
    };
    window.addEventListener("scroll", alMover, { passive: true });
    return () => window.removeEventListener("scroll", alMover);
  }, []);
  // En el teléfono este botón no se ve: Elly está en el centro de la barra inferior (`BarraInferior`).
  const escondido = apartado && !abierto;
  // En el teléfono el chat es una hoja a pantalla completa: la página de debajo no debe desplazarse con el dedo
  // mientras se escribe, y Escape (teclado de tablet) lo cierra como cualquier otra hoja.
  useEffect(() => {
    if (!abierto) return;
    // `defaultPrevented`: el Escape que cierra un diálogo abierto desde Elly (borrar un chat) no cierra también Elly.
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setAbierto(false);
    window.addEventListener("keydown", alTeclear);
    const movil = window.matchMedia("(max-width: 767px)").matches;
    const previo = document.body.style.overflow;
    if (movil) document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", alTeclear);
      document.body.style.overflow = previo;
    };
  }, [abierto]);
  const [modo, setModo] = useState<ModoAgente>("consultas");
  const [conversacionId, setConversacionId] = useState<string | null>(null);
  const [conversaciones, setConversaciones] = useState<ResumenConversacion[]>([]);
  const [vistaHistorial, setVistaHistorial] = useState(false);
  const [chatPorEliminar, setChatPorEliminar] = useState<string | null>(null);
  const [eliminandoChat, setEliminandoChat] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeLocal[]>([]);
  const [enVivo, setEnVivo] = useState<MensajeLocal | null>(null);
  const [consumo, setConsumo] = useState<ConsumoVisible | null>(null);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [textoEntrada, setTextoEntrada] = useState("");
  // PDF o foto para que Elly lo lea (solo el equipo; el servidor lo vuelve a comprobar).
  // Sube directo a Storage al elegirlo (`CampoArchivo`, con progreso) y el turno manda solo la referencia:
  // un PDF de 5 MB ya no roza el tope del cuerpo de la petición. El clip muestra u oculta el campo.
  const [adjunto, setAdjunto] = useState<ReferenciaSubida | null>(null);
  const [mostrarAdjunto, setMostrarAdjunto] = useState(false);
  const [subiendoAdjunto, setSubiendoAdjunto] = useState(false);
  const [vueltaAdjunto, setVueltaAdjunto] = useState(0);
  const alCambiarAdjunto = useCallback((refs: ReferenciaSubida[]) => setAdjunto(refs[0] ?? null), []);
  // Desmontar el campo a media subida la aborta sin avisar `onSubiendoCambio(false)`: cerrar lo deja todo a
  // cero a mano, o el envío quedaría bloqueado (o mandaría un adjunto que ya no se ve).
  const cerrarAdjunto = useCallback(() => {
    setMostrarAdjunto(false);
    setAdjunto(null);
    setSubiendoAdjunto(false);
    setVueltaAdjunto((n) => n + 1);
  }, []);
  const [errorAlerta, setErrorAlerta] = useState<string | null>(null);

  // Voz: dictar (voz → texto, del navegador) y hablar (texto → voz, la de Elly o la del navegador).
  const tv = useTranslations("voice");
  const textosVoz: TextosVoz = {
    iniciar: t("iniciarVoz"),
    detener: t("detenerVoz"),
    noSoportada: t("vozNoSoportada"),
    modoActivar: tv("modeOn"),
    modoDesactivar: tv("modeOff"),
    leer: tv("read"),
    detenerLectura: tv("stopReading"),
    escuchando: tv("listening"),
    hablando: tv("speaking"),
    permiso: tv("permission"),
    sinVoz: tv("noSpeech"),
  };
  const habla = useHabla(usuario.idioma);
  const [modoVoz, setModoVoz] = useModoVoz();
  // Qué mensaje se está leyendo, para que solo su botón cambie a «detener».
  const [idLeyendo, setIdLeyendo] = useState<string | null>(null);
  // `handleEnviar` lee el interruptor de lectura en voz alta por referencia: puede
  // terminar después de que la persona lo cambie.
  const modoVozRef = useRef(modoVoz);
  const dictado = useDictado({
    idioma: usuario.idioma,
    alParcial: (texto) => setTextoEntrada(texto),
    alFinal: (texto) => {
      // Lo dictado queda en el campo para revisarlo antes de enviar (la conversación lleva su propio dictado).
      setTextoEntrada(texto);
    },
  });
  const historialCargadoRef = useRef(false);

  const finalMensajesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const campoId = useId();

  // Respaldo de autoajuste vertical si el navegador aún no soporta `field-sizing: content`.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el || (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content"))) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [textoEntrada, abierto, modo]);

  const cargarInicial = useCallback(() => {
    void miConsumoIA().then(setConsumo).catch(() => { });
    if (historialCargadoRef.current) return;

    historialCargadoRef.current = true;
    setCargandoHistorial(true);
    cargarConversacionWidget()
      .then((datos) => {
        setConversacionId(datos.conversacionId);
        setConversaciones(datos.conversaciones);
        setMensajes(datos.mensajes);
      })
      .catch(() => { })
      .finally(() => {
        setCargandoHistorial(false);
      });
  }, []);

  const toggleAbierto = () => {
    const nuevo = !abierto;
    setAbierto(nuevo);
    if (nuevo) cargarInicial();
  };

  // Desplazar al último mensaje automáticamente incluso durante pasos en vivo
  useEffect(() => {
    if (abierto && !vistaHistorial) {
      finalMensajesRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [mensajes.length, enVivo?.contenido, enVivo?.pasos?.length, enVivo?.tarjetas?.length, enviando, abierto, vistaHistorial]);

  // Listener para invocar el widget desde acciones rápidas o atajos
  useEffect(() => {
    const handleAbrir = () => {
      setAbierto(true);
      cargarInicial();
    };
    window.addEventListener("abrir-widget-ia", handleAbrir);
    return () => window.removeEventListener("abrir-widget-ia", handleAbrir);
  }, [cargarInicial]);

  const toggleGrabacionVoz = () => {
    if (!dictado.soporta) {
      setErrorAlerta(t("vozNoSoportada"));
      return;
    }

    setErrorAlerta(null);

    if (dictado.escuchando) {
      dictado.detener();
    } else {
      // Se calla la lectura en curso: si no, el micrófono oiría a Elly.
      habla.parar();
      dictado.iniciar();
    }
  };

  const handleEnviar = async (e?: React.FormEvent, textoManual?: string) => {
    if (e) e.preventDefault();

    const contenidoAEnviar = (textoManual ?? textoEntrada).trim();
    // Enter llama aquí sin pasar por la validez nativa del formulario: la espera de la subida se mira a mano.
    if ((!contenidoAEnviar && !adjunto) || enviando || subiendoAdjunto) return;

    const archivoAEnviar = adjunto;

    if (dictado.escuchando) dictado.detener();
    habla.parar();

    setErrorAlerta(null);
    setTextoEntrada("");
    cerrarAdjunto();

    // Agregar mensaje optimista del usuario
    const mensajeOptimista: MensajeWidget = {
      id: crypto.randomUUID(),
      rol: "user",
      contenido: archivoAEnviar ? `${contenidoAEnviar}\n(${archivoAEnviar.nombre})`.trim() : contenidoAEnviar,
      hora: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    setVistaHistorial(false);
    setMensajes((prev) => [...prev, mensajeOptimista]);
    setEnviando(true);

    const conversacionActiva = conversacionId;
    const esNueva = conversacionActiva === null;

    try {
      // Hablando también se le pueden pedir cosas: la conversación va en modo Acciones si el rol puede actuar.
      // Lo que escribe sigue esperando la aprobación de la persona (tarjeta), y el servidor vuelve a mirar el rol.
      const modoEnvio: ModoAgente = puedeAccionar ? (conversacion.activaRef.current ? "acciones" : modo) : "consultas";

      // Una orden de navegación se resuelve al instante, sin modelo.
      if (!archivoAEnviar && modoEnvio === "acciones" && (await sugerirNavegacion(contenidoAEnviar))) {
        const res = await enviarMensajeWidget({
          contenido: contenidoAEnviar,
          modo: modoEnvio,
          conversacionId: conversacionActiva,
          nuevaConversacion: esNueva,
        });

        if (res.ok && res.mensaje) {
          setMensajes((prev) => [...prev, res.mensaje!]);
          // Con la lectura en voz alta activa, «llévame a…» también se contesta hablando.
          if ((modoVozRef.current || conversacion.activaRef.current) && res.mensaje.contenido.trim()) habla.hablar(res.mensaje.contenido);
          if (res.conversacionId) {
            setConversacionId(res.conversacionId);
            void listarConversacionesWidget().then(setConversaciones).catch(() => { });
          }
          if (res.consumo) setConsumo(res.consumo);
        }

        return;
      }

      // Con adjunto va como formulario (el navegador pone el límite de partes); sin él, JSON como siempre.
      const cuerpo = new FormData();

      if (archivoAEnviar) {
        cuerpo.set("contenido", contenidoAEnviar);
        cuerpo.set("adjunto", codificarReferencia(archivoAEnviar));
        cuerpo.set("ruta", window.location.pathname);
        cuerpo.set("modo", modoEnvio);
        if (conversacionActiva) cuerpo.set("conversacionId", conversacionActiva);
        if (esNueva) cuerpo.set("nuevaConversacion", "true");
      }

      const respuesta = await fetch("/api/ia/chat", {
        method: "POST",
        ...(archivoAEnviar
          ? { body: cuerpo }
          : {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contenido: contenidoAEnviar,
              ruta: window.location.pathname,
              modo: modoEnvio,
              conversacionId: conversacionActiva,
              nuevaConversacion: esNueva,
            }),
          }),
      });

      if (!respuesta.ok) {
        const { error } = (await respuesta.json().catch(() => ({ error: "fallo" }))) as {
          error?: string;
        };

        // Sin clave de IA (desarrollo local) se usan las respuestas de respaldo.
        if (error === "sin_clave") {
          const res = await enviarMensajeWidget({
            contenido: contenidoAEnviar,
            modo,
            conversacionId: conversacionActiva,
            nuevaConversacion: esNueva,
          });

          if (res.ok && res.mensaje) {
            setMensajes((prev) => [...prev, res.mensaje!]);
            if ((modoVozRef.current || conversacion.activaRef.current) && res.mensaje.contenido.trim()) habla.hablar(res.mensaje.contenido);
            if (res.conversacionId) {
              setConversacionId(res.conversacionId);
              void listarConversacionesWidget().then(setConversaciones).catch(() => { });
            }
            if (res.consumo) setConsumo(res.consumo);
          } else {
            setErrorAlerta(t("errorGenerico"));
          }

          return;
        }

        setErrorAlerta(t(ERRORES[error ?? ""] ?? "errorGenerico"));

        return;
      }

      let texto = "";
      let faseActual: MensajeLocal["fase"] = "pensando";
      let conversacionRespuestaId: string | null = conversacionActiva;
      const pasos: PasoVisible[] = [];
      const tarjetas: TarjetaAccion[] = [];
      const pintar = () =>
        setEnVivo({
          id: "vivo",
          rol: "assistant",
          contenido: texto,
          hora: "",
          fase: faseActual,
          pasos: [...pasos],
          tarjetas: [...tarjetas],
        });

      pintar();

      // Con la voz activa, Elly empieza a hablar con la primera frase y no al final de la respuesta.
      const lectura = modoVozRef.current || conversacion.activaRef.current ? habla.hablarEnFlujo() : null;

      await leerFlujo(respuesta, (evento) => {
        if (evento.t === "fase") {
          faseActual = evento.fase;
        } else if (evento.t === "delta") {
          texto += evento.texto;
          lectura?.agregar(texto);
        } else if (evento.t === "paso") {
          const i = pasos.findIndex((p) => p.id === evento.id);
          const paso = { id: evento.id, herramienta: evento.herramienta, estado: evento.estado, resumen: evento.resumen };

          if (i >= 0) pasos[i] = paso;
          else pasos.push(paso);
        } else if (evento.t === "aprobacion") {
          tarjetas.push({ accionId: evento.accionId, resumen: evento.resumen });
        } else if (evento.t === "guardada") {
          // Desde ya, por si la conexión se corta: reintentar sigue en este chat y no abre otro.
          conversacionRespuestaId = evento.conversacionId;
          setConversacionId(evento.conversacionId);
        } else if (evento.t === "fin") {
          if (evento.conversacionId) conversacionRespuestaId = evento.conversacionId;
        } else if (evento.t === "consumo") {
          setConsumo({
            usados: evento.usados,
            tope: evento.tope,
            aviso: evento.aviso,
            porcentaje: evento.porcentaje,
            origenTope: evento.origenTope,
          });
        } else if (evento.t === "error") {
          // El 429 de la capa gratuita se explica: reintentar en un minuto sí sirve.
          setErrorAlerta(t(evento.codigo === "limite" ? "errorLimite" : "errorGenerico"));
        }

        pintar();
      });

      if (conversacionRespuestaId) {
        setConversacionId(conversacionRespuestaId);
        void listarConversacionesWidget().then(setConversaciones).catch(() => { });
      }

      const idRespuesta = crypto.randomUUID();

      if (lectura) {
        lectura.cerrar(texto);
        if (texto.trim()) setIdLeyendo(idRespuesta);
      }

      if (texto.trim() || tarjetas.length > 0 || pasos.length > 0) {
        setMensajes((prev) => [
          ...prev,
          {
            id: idRespuesta,
            rol: "assistant",
            contenido: texto.trim(),
            hora: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            pasos,
            tarjetas,
          },
        ]);
      }
    } catch {
      setErrorAlerta(t("errorGenerico"));
    } finally {
      setEnVivo(null);
      setEnviando(false);
    }
  };

  useEffect(() => {
    modoVozRef.current = modoVoz;
  });

  const conversacion = useConversacion({
    idioma: usuario.idioma,
    habla,
    ocupado: enviando,
    enviar: (texto) => void handleEnviar(undefined, texto),
  });

  const ultimoDeElly = mensajes.findLast((m) => m.rol === "assistant");
  const ultimaRespuesta = enVivo?.contenido || (ultimoDeElly?.contenido ?? "");
  const avisoConversacion =
    errorAlerta ?? (conversacion.error === "permiso" ? tv("permission") : conversacion.error === "sin_voz" ? tv("noSpeech") : null);

  const handleNuevoChat = () => {
    if (enviando) return;
    habla.parar();
    setErrorAlerta(null);
    setConversacionId(null);
    setMensajes([]);
    setVistaHistorial(false);
    textareaRef.current?.focus();
  };

  const handleAbrirHistorial = () => {
    const proximo = !vistaHistorial;
    setVistaHistorial(proximo);
    if (proximo) {
      void listarConversacionesWidget().then(setConversaciones).catch(() => { });
    }
  };

  const handleSeleccionarChat = async (id: string) => {
    if (enviando) return;
    setVistaHistorial(false);
    setCargandoHistorial(true);
    setErrorAlerta(null);
    try {
      const datos = await cargarConversacionWidget(id);
      setConversacionId(datos.conversacionId);
      setConversaciones(datos.conversaciones);
      setMensajes(datos.mensajes);
    } catch {
      setErrorAlerta(t("errorGenerico"));
    } finally {
      setCargandoHistorial(false);
    }
  };

  const handleEliminarChat = async (id: string) => {
    setEliminandoChat(true);
    try {
      const res = await eliminarConversacionWidget(id);
      setConversaciones(res.conversaciones);
      if (conversacionId === id) {
        const siguiente = res.conversaciones[0]?.id ?? null;
        if (siguiente) {
          const datos = await cargarConversacionWidget(siguiente);
          setConversacionId(datos.conversacionId);
          setMensajes(datos.mensajes);
        } else {
          setConversacionId(null);
          setMensajes([]);
        }
      }
      setChatPorEliminar(null);
    } catch {
      setErrorAlerta(t("errorGenerico"));
    } finally {
      setEliminandoChat(false);
    }
  };

  const ejecutarNavegacion = (accion: AccionSugerida) => {
    router.push(accion.ruta);
  };

  // Sugerencias según rol y modo. Solo se ofrece lo que el rol puede hacer:
  // una sugerencia que acaba en «no tienes permiso» es otro botón que no sirve.
  const obtenerSugerencias = (): string[] => {
    if (esEstudiante) {
      return [
        t("sugerencias.estudianteReglas"),
        t("sugerencias.estudianteServicio"),
        t("sugerencias.estudianteReprobar"),
        t("sugerencias.estudianteSolicitud"),
      ];
    }

    if (usuario.rol === "contabilidad") {
      return modo === "acciones"
        ? [
          t("sugerencias.contabilidadMiDia"),
          t("sugerencias.contabilidadCxp"),
          t("sugerencias.contabilidadBancos"),
        ]
        : [
          t("sugerencias.contabilidadPendientes"),
          t("sugerencias.contabilidadSenales"),
          t("sugerencias.contabilidadGasto"),
          t("sugerencias.contabilidadRetenciones"),
        ];
    }

    if (usuario.rol === "chofer") {
      return modo === "acciones"
        ? [t("sugerencias.generalSolicitudes"), t("sugerencias.generalCalendario")]
        : [t("sugerencias.generalTareas"), t("sugerencias.generalAgenda")];
    }

    if (usuario.rol === "habitudes" || usuario.rol === "dir_habitudes" || (usuario.rol === "docente" && usuario.permisos?.includes("docencia.impartir") === false)) {
      return modo === "acciones"
        ? [t("sugerencias.generalCrearTarea"), t("sugerencias.generalSolicitudes")]
        : [t("sugerencias.generalTareas"), t("sugerencias.generalAgenda")];
    }

    if (usuario.rol === "docente") {
      return modo === "acciones"
        ? [t("sugerencias.docenteCalificaciones"), t("sugerencias.docenteMaterias")]
        : [t("sugerencias.docenteEscala"), t("sugerencias.docenteCalificaciones")];
    }

    return modo === "acciones"
      ? [
        t("sugerencias.generalCrearTarea"),
        t("sugerencias.adminDashboard"),
        t("sugerencias.adminTareas"),
        ...(esRolTotal(usuario.rol) ? [t("sugerencias.adminAuditoria")] : []),
      ]
      : [
        t("sugerencias.generalTareas"),
        t("sugerencias.generalAgenda"),
        t("sugerencias.adminProyectos"),
      ];
  };

  const sugerencias = obtenerSugerencias();

  const etiquetaRol = tRoles(usuario.rol);
  const enModoAccion = modo === "acciones" && puedeAccionar;

  // Un solo estado para el orbe: lo que el agente hace AHORA. Se muestra cuando
  // está en modo Acciones, y anuncia el progreso en vivo (aria-live).
  const estadoOrbe: EstadoOrbe = errorAlerta
    ? "error"
    : dictado.escuchando
      ? "listening"
      : enviando
        ? estadoEnVivo(enVivo)
        : textoEntrada.trim()
          ? "listening"
          : mensajes.length > 0
            ? "done"
            : "idle";
  const textoOrbe = t(`orbe.${CLAVE_ORBE[estadoOrbe]}`);
  const textoCabecera = enModoAccion ? textoOrbe : enviando ? t("pensando") : t("subtitulo");

  const transicionPanel = reducido
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 380, damping: 30 };

  return (
    <>
      <motion.button
        type="button"
        // Explícito: `motion` añade `tabindex="0"` en el servidor cuando hay `whileTap` y el cliente lo quita con
        // «reducir movimiento» (la preferencia solo se conoce en el navegador): hidratación distinta. Un botón ya es enfocable.
        tabIndex={0}
        onClick={toggleAbierto}
        aria-label={t("botonFlotante")}
        aria-expanded={abierto}
        data-recorrido="elly"
        animate={
          escondido
            ? { y: 96, opacity: 0 }
            : { y: 0, opacity: 1 }
        }
        // Sin vaivén infinito: junto al orbe animado se veía como un parpadeo. El orbe ya dice que Elly está viva.
        transition={{ duration: reducido ? 0 : 0.2 }
        }
        whileHover={reducido ? undefined : { scale: 1.06 }}
        whileTap={reducido ? undefined : { scale: 0.94 }}
        className={cn("border-linea bg-card shadow-elevada focus-visible:ring-ring fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex size-14 items-center justify-center rounded-full border outline-none focus-visible:ring-2 md:right-6 md:bottom-6", escondido && "pointer-events-none", "max-md:hidden")}
      >
        <AnimatePresence mode="wait" initial={false}>
          {abierto ? (
            <motion.span
              key="cerrar"
              initial={{ opacity: 0, rotate: -90 }}
              animate={{ opacity: 1, rotate: 0 }}
              exit={{ opacity: 0, rotate: 90 }}
              transition={{ duration: reducido ? 0 : 0.15 }}
            >
              <X className="text-tinta size-6" />
            </motion.span>
          ) : (
            <motion.span
              key="orbe"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: reducido ? 0 : 0.15 }}
              className="flex"
            >
              <AiOrb
                estado={enviando ? (enModoAccion ? estadoOrbe : "thinking") : "idle"}
                tamano="md"
                continuo
              />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      <AnimatePresence>
        {abierto && (
          <motion.div
            key="panel"
            role="dialog"
            aria-label={t("titulo")}
            initial={reducido ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducido ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
            transition={transicionPanel}
            style={{ transformOrigin: "bottom right" }}
            className="border-linea bg-background shadow-elevada fixed inset-x-0 bottom-0 z-50 flex h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] w-full flex-col overflow-hidden rounded-t-hoja border pb-[env(safe-area-inset-bottom)] md:inset-x-auto md:right-6 md:bottom-24 md:h-[600px] md:max-h-[calc(100dvh-8rem)] md:w-[420px] md:rounded-hoja md:pb-0"
          >
            <div className="border-linea flex items-center gap-2.5 border-b px-4 py-3">
              {enModoAccion ? (
                <AiOrb estado={estadoOrbe} tamano="md" continuo />
              ) : (
                <span
                  aria-hidden="true"
                  className="bg-marca-50 text-marca-600 flex size-8 shrink-0 items-center justify-center rounded-full"
                >
                  <Sparkles className="size-4" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-tinta text-sm font-semibold">{t("titulo")}</h2>
                  <span className="border-linea bg-muted/70 text-tinta-2 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium">
                    {etiquetaRol}
                  </span>
                </div>
                <p aria-live="polite" className="texto-meta truncate">
                  {textoCabecera}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  disabled={enviando}
                  onClick={handleNuevoChat}
                  aria-label={t("nuevoChat")}
                  title={t("nuevoChat")}
                  className="[@media(pointer:coarse)]:size-11"
                >
                  <MessageSquarePlus className="size-4" />
                </Button>
                <Button
                  variant={vistaHistorial ? "secondary" : "ghost"}
                  size="icon"
                  type="button"
                  onClick={handleAbrirHistorial}
                  aria-label={t("historial")}
                  aria-pressed={vistaHistorial}
                  title={t("historial")}
                  className="[@media(pointer:coarse)]:size-11"
                >
                  <History className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  onClick={() => setAbierto(false)}
                  aria-label={t("cerrar")}
                  title={t("cerrar")}
                  className="[@media(pointer:coarse)]:size-11"
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            {consumo && <MedidorConsumo consumo={consumo} />}

            <div className="border-linea border-b px-4 py-2">
              <div role="tablist" aria-label={t("modo")} className="border-linea/70 bg-muted/80 grid grid-cols-2 gap-1 rounded-full border p-1 text-sm">
                {(["consultas", "acciones"] as const).map((opcion) => {
                  const bloqueado = opcion === "acciones" && !puedeAccionar;
                  const activo = (enModoAccion ? "acciones" : "consultas") === opcion;
                  const Icono = opcion === "consultas" ? HelpCircle : bloqueado ? Lock : Zap;

                  return (
                    <button
                      key={opcion}
                      type="button"
                      role="tab"
                      aria-selected={activo}
                      disabled={bloqueado}
                      onClick={() => setModo(opcion)}
                      className={cn(
                        "focus-visible:ring-ring relative flex h-9 items-center justify-center gap-1.5 rounded-full font-medium outline-none focus-visible:ring-2",
                        activo ? "text-tinta" : "text-tinta-3 hover:text-tinta",
                        bloqueado && "cursor-not-allowed opacity-60",
                      )}
                    >
                      {activo && (
                        <motion.span
                          layoutId="pildora-modo-ia"
                          transition={transicionPanel}
                          className="border-linea/80 bg-card shadow-card absolute inset-0 rounded-full border"
                        />
                      )}
                      <Icono className={cn("relative size-4", activo && "text-marca-600")} />
                      <span className="relative">
                        {opcion === "consultas" ? t("modoConsultas") : t("modoAcciones")}
                      </span>
                    </button>
                  );
                })}
              </div>

              {!puedeAccionar && (
                <p className="texto-meta mt-1.5 text-center">{t("modoAccionesRestringido")}</p>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {vistaHistorial ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-tinta text-sm font-semibold">
                      {t("historialTitulo", { n: conversaciones.length })}
                    </p>
                    <Button type="button" variant="outline" size="sm" onClick={handleNuevoChat}>
                      <MessageSquarePlus className="size-4" />
                      {t("nuevoChat")}
                    </Button>
                  </div>

                  {conversaciones.length === 0 ? (
                    <div className="py-10 text-center">
                      <MessageSquare className="text-tinta-3 mx-auto size-8" />
                      <p className="texto-meta mt-2">{t("sinHistorial")}</p>
                    </div>
                  ) : (
                    <ul className="space-y-1.5">
                      {conversaciones.map((c) => {
                        const activa = c.id === conversacionId;
                        return (
                          <li
                            key={c.id}
                            className={cn(
                              "border-linea flex items-center gap-2 rounded-control border p-2 transition-colors",
                              activa ? "border-marca-500/40 bg-marca-50/70" : "hover:bg-muted/60",
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => void handleSeleccionarChat(c.id)}
                              aria-current={activa ? "true" : undefined}
                              className="min-w-0 flex-1 text-left outline-none"
                            >
                              <p className="text-tinta truncate text-sm font-medium">{c.titulo}</p>
                              <p className="texto-meta truncate">
                                {t("historialDetalle", {
                                  mensajes: c.totalMensajes,
                                  tokens: new Intl.NumberFormat().format(c.tokensUsados),
                                })}
                              </p>
                            </button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => setChatPorEliminar(c.id)}
                              aria-label={t("eliminarChat")}
                              title={t("eliminarChat")}
                            >
                              <Trash2 className="text-tinta-3 size-4" />
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : cargandoHistorial ? (
                <div className="flex h-full flex-col items-center justify-center gap-3">
                  {enModoAccion ? (
                    <AiOrb estado="thinking" tamano="lg" continuo />
                  ) : (
                    <p className="texto-meta">{t("pensando")}</p>
                  )}
                </div>
              ) : mensajes.length === 0 && !enviando ? (
                <div className="flex h-full flex-col items-center justify-center px-2 text-center">
                  {enModoAccion ? (
                    <AiOrb estado={estadoOrbe} tamano="lg" etiqueta={textoOrbe} continuo />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="bg-marca-50 text-marca-600 flex size-14 items-center justify-center rounded-full"
                    >
                      <Sparkles className="size-6" />
                    </span>
                  )}
                  <h3 className="texto-titulo-tarjeta text-tinta mt-4">{t("sinMensajes")}</h3>

                  <ul className="mt-5 flex w-full flex-col gap-2">
                    {sugerencias.map((sugerencia, indice) => (
                      <motion.li
                        key={`${modo}-${sugerencia}`}
                        initial={reducido ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: reducido ? 0 : 0.04 * indice }}
                      >
                        <button
                          type="button"
                          onClick={() => void handleEnviar(undefined, sugerencia)}
                          className="border-linea text-tinta-2 hover:border-tinta hover:text-tinta focus-visible:ring-ring flex min-h-11 w-full items-center gap-2 rounded-control border px-3 text-left text-sm outline-none transition-colors focus-visible:ring-2 active:scale-[0.99]"
                        >
                          <Sparkles className="text-marca-600 size-4 shrink-0" />
                          <span className="line-clamp-1">{sugerencia}</span>
                        </button>
                      </motion.li>
                    ))}
                  </ul>
                </div>
              ) : (
                mensajes.map((m) => (
                  <MensajeIA
                    key={m.id}
                    mensaje={m}
                    alNavegar={ejecutarNavegacion}
                    voz={
                      habla.soporta
                        ? {
                            // Solo el mensaje que suena muestra «detener»: antes todos cambiaban a la vez.
                            hablando: habla.hablando && idLeyendo === m.id,
                            leer: () => {
                              if (habla.hablando && idLeyendo === m.id) {
                                habla.parar();
                                setIdLeyendo(null);
                              } else {
                                habla.hablar(m.contenido);
                                setIdLeyendo(m.id);
                              }
                            },
                            textos: textosVoz,
                          }
                        : undefined
                    }
                  />
                ))
              )}

              <AnimatePresence>
                {enviando && (
                  <motion.div
                    key="en-vivo"
                    initial={reducido ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-start gap-2.5"
                  >
                    {enModoAccion && (
                      <AiOrb estado={estadoOrbe} tamano="md" continuo className="mt-0.5" />
                    )}
                    <div className="bg-muted text-tinta max-w-[86%] min-w-0 rounded-card px-3.5 py-2.5">
                      {enModoAccion ? (
                        <>
                          <div className="mb-1.5 flex items-center gap-2">
                            <AiOrb estado={estadoOrbe} tamano="sm" continuo />
                            <span aria-live="polite" className="text-tinta-2 text-xs font-medium">
                              {textoOrbe}
                            </span>
                          </div>
                          {enVivo?.contenido && (
                            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
                              {enVivo.contenido}
                            </p>
                          )}
                          <PasosYTarjetas pasos={enVivo?.pasos} tarjetas={enVivo?.tarjetas} />
                        </>
                      ) : enVivo?.contenido ? (
                        <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
                          {enVivo.contenido}
                        </p>
                      ) : (
                        <p className="text-tinta-2 text-sm">{t("pensando")}</p>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div ref={finalMensajesRef} />
            </div>

            <AnimatePresence>
              {errorAlerta && (
                <motion.div
                  role="alert"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="bg-tinta text-background flex items-center gap-2 overflow-hidden px-4 py-2 text-sm"
                >
                  <AlertCircle className="size-4 shrink-0" />
                  <span className="flex-1">{errorAlerta}</span>
                  <button
                    type="button"
                    onClick={() => setErrorAlerta(null)}
                    aria-label={t("cerrar")}
                    className="text-background/70 hover:text-background flex size-9 items-center justify-center"
                  >
                    <X className="size-4" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={(e) => void handleEnviar(e)} className="border-linea bg-background border-t p-3">
              {mostrarAdjunto && !esEstudiante && (
                <div className="relative mb-2">
                  <CampoArchivo
                    key={vueltaAdjunto}
                    name="adjunto"
                    tipo="documento"
                    // Lo que acepta `guardarAdjunto`: `TIPOS_DOCUMENTO_OCR` y `MAXIMO_DOCUMENTO_OCR` (5 MB).
                    extensiones={["pdf", "jpg", "jpeg", "png", "webp"]}
                    maxMb={5}
                    reducirImagenes
                    abrirAlMontar
                    onCambio={alCambiarAdjunto}
                    onSubiendoCambio={setSubiendoAdjunto}
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    className="absolute top-1 right-1"
                    onClick={() => {
                      // Lo ya subido se borra ahora del bucket temporal, sin esperar al cron.
                      if (adjunto) void descartarSubida(adjunto.ruta).catch(() => undefined);
                      cerrarAdjunto();
                    }}
                    aria-label={t("quitarAdjunto")}
                    title={t("quitarAdjunto")}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              )}
              <div className="border-linea-fuerte bg-card focus-within:border-marca-500 focus-within:ring-marca-100 rounded-card border px-2.5 pt-2 pb-1.5 shadow-card transition-colors focus-within:ring-[3px]">
                <label htmlFor={campoId} className="sr-only">
                  {modo === "acciones" ? t("placeholderAcciones") : t("placeholderConsultas")}
                </label>
                <textarea
                  id={campoId}
                  ref={textareaRef}
                  value={textoEntrada}
                  onChange={(e) => setTextoEntrada(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      e.preventDefault();
                      void handleEnviar();
                    }
                  }}
                  rows={1}
                  placeholder={modo === "acciones" ? t("placeholderAcciones") : t("placeholderConsultas")}
                  className="text-tinta placeholder:text-tinta-3 block field-sizing-content min-h-10 max-h-32 w-full resize-none bg-transparent px-1 py-1.5 text-base leading-snug focus:outline-none sm:text-sm"
                />

                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5">
                    <BotonMicrofono
                      escuchando={dictado.escuchando}
                      soporta={dictado.soporta}
                      alPulsar={toggleGrabacionVoz}
                      textos={textosVoz}
                    />

                    {habla.soporta && <InterruptorModoVoz activo={modoVoz} alCambiar={setModoVoz} textos={textosVoz} />}

                    {conversacion.soporta && <BotonConversar alPulsar={conversacion.empezar} />}

                    {!esEstudiante && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          type="button"
                          onClick={() => setMostrarAdjunto(true)}
                          aria-label={t("adjuntar")}
                          title={t("adjuntar")}
                          className="text-tinta-3 hover:text-tinta rounded-full [@media(pointer:coarse)]:size-11"
                        >
                          <Paperclip className="size-4" />
                        </Button>
                      </>
                    )}
                  </div>

                  <motion.button
                    type="submit"
                    disabled={enviando || subiendoAdjunto || (!textoEntrada.trim() && !adjunto)}
                    aria-label={t("enviar")}
                    title={t("enviar")}
                    whileTap={reducido ? undefined : { scale: 0.92 }}
                    className="bg-primary hover:bg-(--btn-primary-hover) focus-visible:ring-ring flex size-9 shrink-0 items-center justify-center rounded-full text-primary-foreground outline-none transition-colors focus-visible:ring-2 disabled:opacity-40 [@media(pointer:coarse)]:size-11"
                  >
                    <Send className="size-4" />
                  </motion.button>
                </div>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
      <VentanaConversacion
        abierta={conversacion.activa}
        fase={conversacion.fase}
        oido={conversacion.oido}
        respuesta={ultimaRespuesta}
        aviso={avisoConversacion}
        tarjetas={enviando ? [] : (ultimoDeElly?.tarjetas ?? [])}
        alMicrofono={conversacion.microfono}
        alTerminar={conversacion.terminar}
      />
      <DialogoConfirmacion
        abierto={chatPorEliminar !== null}
        alCambiar={(v) => !v && setChatPorEliminar(null)}
        titulo={t("eliminarChat")}
        mensaje={t("confirmarEliminarChat")}
        etiquetaConfirmar={t("eliminarChat")}
        destructivo
        cargando={eliminandoChat}
        alConfirmar={() => {
          if (chatPorEliminar) return handleEliminarChat(chatPorEliminar);
        }}
      />
    </>
  );
}

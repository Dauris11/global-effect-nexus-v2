import type { Metadata } from "next";
import { ShieldAlert } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { Cabecera } from "@/components/estudiante/cabecera";
import { ChatIA } from "@/components/ia/chat";
import { MedidorConsumo } from "@/components/ia/medidor-consumo";
import { EmptyState } from "@/components/app/empty-state";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requerirRol } from "@/lib/auth";
import { fechaConHora } from "@/lib/fechas";
import { MAXIMO_CARACTERES_PREGUNTA } from "@/lib/ia";
import { PILDORA_FILTRO } from "@/lib/paleta";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { miConsumo } from "@/server/ia/agente";
import {
  listarConversacionesUsuario,
  mensajesDeConversacionUsuario,
} from "@/server/ia/conversaciones";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "studentPortal" });

  return { title: t("chat.title") };
}

/**
 * Chat del estudiante con el asistente de IA.
 *
 * El permiso `ia.usar` se comprueba aquí además de en `/api/ia/chat`. En el
 * menú la entrada ya se filtra por ese permiso, pero la URL se puede escribir a
 * mano, y una pantalla que se abre para luego rechazar cada pregunta es peor que
 * una que explica de entrada que no está disponible.
 *
 * Sobre la privacidad: el aviso de la pantalla no es decorativo. El asistente
 * recibe las materias, las notas y los pendientes del estudiante para poder
 * responder, y él tiene derecho a saberlo. Lo que NO recibe es el expediente, y eso
 * también se dice.
 */
export default async function PaginaChatEstudiante({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ chat?: string; nuevo?: string }>;
}) {
  const { locale } = await params;
  const { chat: chatPedido, nuevo } = await searchParams;
  const idioma: Locale = locale === "en" ? "en" : "es";

  const usuario = await requerirRol(["estudiante"]);
  const [t, tw, tv] = await Promise.all([
    getTranslations({ locale, namespace: "studentPortal" }),
    getTranslations({ locale, namespace: "widgetIA" }),
    getTranslations({ locale, namespace: "voice" }),
  ]);

  if (!usuarioTienePermiso(usuario, "ia.usar")) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title={t("chat.forbidden")}
        className="mx-auto max-w-xl"
        readOnly
      />
    );
  }

  const esNuevo = nuevo === "1";
  const [conversaciones, consumo] = await Promise.all([
    // En «Ver como usuario» el historial es de la otra persona: no se lee.
    usuario.suplantando ? [] : listarConversacionesUsuario(usuario.id, "estudiantil", 20),
    miConsumo({ id: usuario.id, rol: usuario.rol }),
  ]);
  const conversacion = esNuevo
    ? null
    : (conversaciones.find((c) => c.id === chatPedido)?.id ?? conversaciones[0]?.id ?? null);
  const mensajes = conversacion
    ? await mensajesDeConversacionUsuario(usuario.id, "estudiantil", conversacion, 30)
    : [];

  return (
    <div className="animate-entrada space-y-6">
      <Cabecera
        titulo={t("chat.title")}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/portal/estudiante/chat?nuevo=1"
          aria-current={esNuevo ? "page" : undefined}
          className={cn(PILDORA_FILTRO.base, esNuevo ? PILDORA_FILTRO.activa : PILDORA_FILTRO.inactiva)}
        >
          + {tw("nuevoChat")}
        </Link>
        {conversaciones.map((c) => (
          <Link
            key={c.id}
            href={`/portal/estudiante/chat?chat=${c.id}`}
            aria-current={!esNuevo && c.id === conversacion ? "page" : undefined}
            className={cn(
              PILDORA_FILTRO.base,
              "max-w-56 truncate",
              !esNuevo && c.id === conversacion ? PILDORA_FILTRO.activa : PILDORA_FILTRO.inactiva,
            )}
          >
            {c.titulo}
          </Link>
        ))}
      </div>

      <MedidorConsumo consumo={consumo} className="rounded-card border" />

      <ChatIA
        idioma={idioma}
        conversacionId={conversacion}
        nuevaConversacion={esNuevo}
        voz={{
          iniciar: tv("start"),
          detener: tv("stop"),
          noSoportada: tv("notSupported"),
          modoActivar: tv("modeOn"),
          modoDesactivar: tv("modeOff"),
          leer: tv("read"),
          detenerLectura: tv("stopReading"),
          escuchando: tv("listening"),
          hablando: tv("speaking"),
          permiso: tv("permission"),
          sinVoz: tv("noSpeech"),
        }}
        maximo={MAXIMO_CARACTERES_PREGUNTA}
        mensajes={mensajes.map((mensaje) => ({
          id: mensaje.id,
          rol: mensaje.rol,
          contenido: mensaje.contenido,
          hora: fechaConHora(mensaje.created_at, null, idioma),
        }))}
        textos={{
          placeholder: t("chat.placeholder"),
          enviar: t("chat.send"),
          pensando: t("chat.thinking"),
          vacio: t("chat.empty"),
          errorVacia: t("chat.errorEmpty"),
          errorLarga: t("chat.errorTooLong"),
          errorLimite: t("chat.errorLimit"),
          errorCuota: tw("errorCuota"),
          errorSinFicha: t("noRecordHint"),
          errorSinPermiso: t("chat.forbidden"),
          errorSinClave: t("chat.errorNoKey"),
          errorRechazada: t("chat.errorRefused"),
          errorEntrada: t("chat.errorInput"),
          error: t("chat.error"),
        }}
      />
    </div>
  );
}

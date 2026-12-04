import type { Metadata } from "next";
import { ShieldAlert } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { ChatIA } from "@/components/ia/chat";
import { MedidorConsumo } from "@/components/ia/medidor-consumo";
import { Card, CardContent } from "@/components/ui/card";
import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requerirUsuario } from "@/lib/auth";
import { fechaConHora } from "@/lib/fechas";
import { MAXIMO_CARACTERES_PREGUNTA } from "@/lib/ia";
import { PILDORA_FILTRO } from "@/lib/paleta";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { miConsumo } from "@/server/ia/agente";
import { preguntarAlAsistenteInterno } from "@/server/ia/acciones-interno";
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
  const t = await getTranslations({ locale, namespace: "aiChat" });

  return { title: t("title") };
}

/**
 * Chat interno del equipo con el asistente.
 *
 * `ia.usar` se comprueba aquí además de en la Server Action. En el menú la
 * entrada ya se filtra por ese permiso, pero la URL se escribe a mano, y una
 * pantalla que se abre para luego rechazar cada pregunta es peor que una que
 * explica de entrada que no está disponible.
 *
 * El aviso de la pantalla no es decorativo, y dice las dos cosas que hay que
 * saber:
 *
 *   · **Qué ve el asistente**: cifras agregadas de la Fundación, recortadas por
 *     los permisos de quien pregunta. Ni un nombre, ni un expediente.
 *   · **Qué no ve, nunca**: personas. Ni nombres, ni expedientes, ni notas
 *     concretas; para eso están las pantallas, que registran quién consultó.
 *
 * Es la misma pantalla que el chat del estudiante (`@/components/ia/chat`), con
 * otra acción y otro contexto: dos asistentes, una conversación.
 */
export default async function PaginaChatIA({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ chat?: string; nuevo?: string }>;
}) {
  const { locale } = await params;
  const { chat: chatPedido, nuevo } = await searchParams;
  const idioma: Locale = locale === "en" ? "en" : "es";

  const usuario = await requerirUsuario();
  const [t, tw, tv] = await Promise.all([
    getTranslations({ locale, namespace: "aiChat" }),
    getTranslations({ locale, namespace: "widgetIA" }),
    getTranslations({ locale, namespace: "voice" }),
  ]);

  if (!usuarioTienePermiso(usuario, "ia.usar")) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="pt-5">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-marca-500/10 text-marca-700">
              <ShieldAlert className="size-5" />
            </span>
            <div>
              <p className="text-sm font-bold">{t("forbidden")}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  const esNuevo = nuevo === "1";
  const [conversaciones, consumo] = await Promise.all([
    listarConversacionesUsuario(usuario.id, "interno", 20),
    miConsumo({ id: usuario.id, rol: usuario.rol }),
  ]);
  const conversacion = esNuevo
    ? null
    : (conversaciones.find((c) => c.id === chatPedido)?.id ?? conversaciones[0]?.id ?? null);
  const mensajes = conversacion
    ? await mensajesDeConversacionUsuario(usuario.id, "interno", conversacion, 30)
    : [];

  return (
    <div className="animate-entrada space-y-6">
      <EncabezadoPagina titulo={t("title")} />

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/chat-ia?nuevo=1"
          aria-current={esNuevo ? "page" : undefined}
          className={cn(PILDORA_FILTRO.base, esNuevo ? PILDORA_FILTRO.activa : PILDORA_FILTRO.inactiva)}
        >
          + {tw("nuevoChat")}
        </Link>
        {conversaciones.map((c) => (
          <Link
            key={c.id}
            href={`/chat-ia?chat=${c.id}`}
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

      <Card>
        <MedidorConsumo consumo={consumo} />
        <CardContent className="pt-5">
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
            accion={preguntarAlAsistenteInterno}
            maximo={MAXIMO_CARACTERES_PREGUNTA}
            sugerencias={[
              t("prompt.balance"),
              t("prompt.projects"),
              t("prompt.academic"),
              t("prompt.tasks"),
              t("prompt.summary"),
            ]}
            mensajes={mensajes.map((mensaje) => ({
              id: mensaje.id,
              rol: mensaje.rol,
              contenido: mensaje.contenido,
              hora: fechaConHora(mensaje.created_at, null, idioma),
            }))}
            textos={{
              placeholder: t("placeholder"),
              enviar: t("send"),
              pensando: t("thinking"),
              vacio: t("empty"),
              errorVacia: t("errorEmpty"),
              errorLarga: t("errorTooLong"),
              errorLimite: t("errorLimit"),
              // No hay caso de "sin ficha" en el chat interno —quien pregunta
              // es una cuenta del equipo, no un expediente—, pero el
              // componente es el mismo y su tipo lo pide. Se le da el error
              // genérico en vez de un texto que no puede aparecer.
              errorSinFicha: t("error"),
              errorSinPermiso: t("forbidden"),
              errorSinClave: t("errorNoKey"),
              errorRechazada: t("errorRefused"),
              errorEntrada: t("errorInput"),
              error: t("error"),
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}

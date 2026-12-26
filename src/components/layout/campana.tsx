"use client";

import { useEffect, useState } from "react";
import { Bell, BellRing, Check, ChevronRight, Megaphone } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { EVENTO_ENVIAR_AVISO } from "@/components/layout/dialogo-enviar-aviso";
import { Diferido } from "@/components/layout/diferido";
import { usePermisos } from "@/components/layout/proveedor-permisos";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import {
  marcarLeida,
  marcarTodasLeidas,
} from "@/server/notificaciones/acciones";

export type AvisoVisible = {
  id: string;
  titulo: string;
  mensaje: string;
  tipo: string;
  leida: boolean;
  enlace: string | null;
  /** Ya formateada en el servidor, para no cargar date-fns en el navegador. */
  cuando: string;
};

/** Lo que la campana necesita, en una sola consulta: la lista y el total sin leer de la cuenta. */
export type DatosCampana = { avisos: readonly AvisoVisible[]; sinLeer: number };

const CLASES_BOTON =
  "relative flex size-9 items-center justify-center rounded-full transicion-control hover:bg-muted active:scale-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/**
 * La barra superior no espera a los avisos: mientras llegan se ve la campana sola, del mismo tamaño y sin
 * punto, y al llegar aparece el número. Un botón desactivado y no uno que abra una lista vacía: «no tienes
 * avisos» sería mentira durante ese instante.
 */
export function Campana({ datos }: { datos: Promise<DatosCampana> }) {
  const t = useTranslations("notifications");

  return (
    <Diferido
      promesa={datos}
      fallback={
        <button type="button" disabled aria-label={t("title")} className={CLASES_BOTON}>
          <Bell className="size-5 text-tinta" />
        </button>
      }
    >
      {({ avisos, sinLeer }) => <CampanaConAvisos avisos={avisos} sinLeer={sinLeer} />}
    </Diferido>
  );
}

/**
 * Campana de avisos de la barra superior.
 *
 * Cierra el círculo que estaba abierto desde la migración 0003: `notificacion`
 * se escribía —un aviso por asignado al crear una tarea— y **no había forma de
 * leerla desde el sitio**. Estaba anotado como deuda en `docs/estado/progreso.md`.
 *
 * Tres decisiones que se ven al usarla:
 *
 *   · **El punto solo aparece si hay algo sin leer.** Una campana que siempre
 *     lleva un número es una campana que se deja de mirar.
 *   · **Pulsar un aviso lo marca leído Y navega**, en el mismo gesto. Separarlo
 *     en «abrir» y «marcar» obliga a hacer dos veces el mismo trabajo, y nadie
 *     marca nada: la bandeja se queda con cincuenta avisos en negrita.
 *   · **Nada se borra.** Un aviso leído baja en la lista y pierde el resalte,
 *     pero se queda: es el rastro de que a alguien se le dijo algo, y quien lo
 *     recibió tiene derecho a comprobar qué le avisaron y cuándo.
 *
 * El aviso sin enlace —que la tabla admite— no se dibuja como enlace: es un
 * botón que solo lo marca leído. Un `href` vacío llevaría a la propia página y
 * parecería que la aplicación se ha quedado colgada.
 */
function CampanaConAvisos({ avisos, sinLeer }: DatosCampana) {
  const t = useTranslations("notifications");
  const tAviso = useTranslations("notify");
  const permisos = usePermisos();
  const puedeAvisar = permisos?.has("operaciones.escribir") ?? false;
  // Controlado para cerrarlo al tocar un aviso: los avisos no son `DropdownMenuItem` (llevan su formulario) y,
  // sin esto, en el móvil el menú seguía abierto encima de la página a la que se iba.
  const [abierto, setAbierto] = useState(false);

  // Con el portal instalado como app, el número va también en el icono del teléfono (Badging API).
  // Donde no existe (Safari sin instalar, Firefox) no hace nada.
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

    if (sinLeer > 0) void nav.setAppBadge?.(sinLeer).catch(() => {});
    else void nav.clearAppBadge?.().catch(() => {});
  }, [sinLeer]);

  // El contador se pinta en el servidor: sin esto, en el teléfono se quedaba viejo hasta navegar.
  // Se refresca al volver a la app y cuando el service worker recibe un push (lo avisa con `postMessage`).
  const routerAvisos = useRouter();
  useEffect(() => {
    const refrescar = () => {
      if (document.visibilityState === "visible") routerAvisos.refresh();
    };
    const alMensaje = (e: MessageEvent) => {
      if ((e.data as { tipo?: string } | null)?.tipo === "aviso") refrescar();
    };

    document.addEventListener("visibilitychange", refrescar);
    navigator.serviceWorker?.addEventListener("message", alMensaje);
    // La app de escritorio no tiene service worker que avise: lanza este evento.
    window.addEventListener("ge:aviso", refrescar);

    return () => {
      document.removeEventListener("visibilitychange", refrescar);
      navigator.serviceWorker?.removeEventListener("message", alMensaje);
      window.removeEventListener("ge:aviso", refrescar);
    };
  }, [routerAvisos]);

  return (
    <DropdownMenu open={abierto} onOpenChange={setAbierto}>
      <DropdownMenuTrigger
        className={CLASES_BOTON}
        aria-label={
          sinLeer > 0 ? t("unread", { count: sinLeer }) : t("title")
        }
        title={sinLeer > 0 ? t("unread", { count: sinLeer }) : t("title")}
      >
        {sinLeer > 0 ? (
          // `key` con el número: la campana se balancea una vez al llegar un
          // aviso nuevo, no en bucle. Avisar sin insistir.
          <BellRing
            key={`icono-${sinLeer}`}
            className="animate-campaneo size-5 origin-top text-marca-500"
          />
        ) : (
          <Bell className="size-5 text-tinta" />
        )}

        {sinLeer > 0 && (
          // El número, no solo el punto: «tienes avisos» y «tienes doce» son
          // dos cosas distintas para quien decide si mirar ahora o después.
          <span
            key={`contador-${sinLeer}`}
            // 18 px y anclado a la esquina, fuera del trazo de la campana (ronda 4): antes la tapaba.
            className="animate-contador absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-background bg-tinta px-1 text-[10px] leading-none font-semibold text-background"
          >
            {sinLeer > 9 ? "9+" : sinLeer}
          </span>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-[22rem] max-w-[calc(100vw-2rem)] p-0">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <p className="texto-titulo-tarjeta">{t("title")}</p>

          <div className="flex items-center gap-3">
          {/* «Enviar aviso» vivía solo en el cajón de accesos rápidos del móvil, que se retiró (dic 2026): aquí lo
              encuentra quien lo usa en cualquier tamaño, junto a los avisos. Mismo permiso que antes. */}
          {puedeAvisar && (
            <button
              type="button"
              onClick={() => {
                setAbierto(false);
                window.dispatchEvent(new CustomEvent(EVENTO_ENVIAR_AVISO));
              }}
              className="inline-flex min-h-8 items-center gap-1 text-xs font-medium text-marca-700 transition-colors hover:text-marca-600"
            >
              <Megaphone className="size-4" />
              {tAviso("title")}
            </button>
          )}
          {sinLeer > 0 && (
            <form action={marcarTodasLeidas}>
              <button
                type="submit"
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs transition-colors"
              >
                <Check className="size-4" />
                {t("markAll")}
              </button>
            </form>
          )}
          </div>
        </div>

        <DropdownMenuSeparator className="my-0" />

        {avisos.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <span className="bg-muted text-tinta-2 mx-auto flex size-12 items-center justify-center rounded-full">
              <Bell className="size-5" />
            </span>
            <p className="mt-2 text-sm font-medium">{t("empty")}</p>
          </div>
        ) : (
          <ul className="max-h-[min(24rem,60dvh)] overflow-y-auto overscroll-contain">
            {avisos.map((aviso) => (
              <li key={aviso.id} className="border-b last:border-0">
                <form action={marcarLeida}>
                  <input type="hidden" name="id" value={aviso.id} />

                  <Cuerpo aviso={aviso} alElegir={() => setAbierto(false)} />
                </form>
              </li>
            ))}
          </ul>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * El aviso por dentro. Con enlace es un enlace dentro del formulario; sin
 * enlace, el botón que envía el formulario y nada más.
 *
 * El enlace marca leído y DESPUÉS navega, en el mismo gesto. Si el JavaScript
 * no ha cargado todavía, el enlace sigue llevando a su sitio —solo se pierde la
 * marca—, que es el orden correcto de las dos cosas que hace.
 */
function Cuerpo({ aviso, alElegir }: { aviso: AvisoVisible; alElegir: () => void }) {
  const t = useTranslations("notifications");
  const router = useRouter();

  const contenido = (
    <>
      <span
        className={cn(
          "mt-1 size-2 shrink-0 rounded-full",
          aviso.leida ? "bg-transparent" : "bg-marca-500",
        )}
      />

      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-sm",
            aviso.leida ? "font-normal" : "font-semibold",
          )}
        >
          {aviso.titulo}
        </span>
        <span className="text-muted-foreground mt-0.5 block text-xs leading-relaxed">
          {aviso.mensaje}
        </span>
        <span className="text-muted-foreground mt-1 flex items-center gap-1.5 text-meta">
          {/* La etiqueta del tipo se traduce AQUÍ y el título y el mensaje no:
              esos son datos —el nombre de la tarea, el del estudiante— y en la
              tabla hay una sola copia, escrita por quien la generó. Traducir
              una frase al guardarla la congelaría en el idioma de esa persona,
              que no tiene por qué ser el de quien la lee. */}
          <span className="bg-muted rounded-full px-1.5 py-0.5 font-medium">
            {/* Un tipo nuevo sin traducir no rompe la campana: sale como «Aviso». */}
            {t.has(`type.${aviso.tipo}` as never) ? t(`type.${aviso.tipo}` as never) : t("type.info")}
          </span>
          {aviso.cuando}
        </span>
      </span>

      {aviso.enlace && (
        <ChevronRight className="text-muted-foreground mt-1 size-4 shrink-0" />
      )}
    </>
  );

  const clases = cn(
    "hover:bg-muted/60 flex w-full items-start gap-2 px-3 py-2.5 text-left transition-colors duration-(--duracion-instante)",
    !aviso.leida && "bg-marca-50/60",
  );

  if (!aviso.enlace) {
    return (
      <button type="submit" className={clases}>
        {contenido}
      </button>
    );
  }

  const enlace = aviso.enlace;

  return (
    <Link
      href={enlace}
      className={clases}
      onClick={(evento) => {
        if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.button !== 0) return;
        // Marcar y navegar EN ORDEN: enviando el formulario y dejando que el enlace navegue a la vez, la
        // respuesta de la acción (que refresca la página actual) llegaba después y anulaba la navegación en
        // redes lentas: en el móvil el aviso «no hacía nada».
        evento.preventDefault();
        alElegir();
        const datos = new FormData();
        datos.set("id", aviso.id);
        void (aviso.leida ? Promise.resolve() : marcarLeida(datos).catch(() => undefined)).then(() => router.push(enlace));
      }}
    >
      {contenido}
    </Link>
  );
}

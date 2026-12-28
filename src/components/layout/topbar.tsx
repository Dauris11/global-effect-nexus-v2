"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import Image from "next/image";
import {
  CalendarClock,
  CircleHelp,
  Globe2,
  LogOut,
  Menu,
  MessageSquare,
  Palette,
  Search,
  Settings,
  User,
} from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { BuscadorComandos } from "@/components/layout/buscador-comandos";
import { Campana, type DatosCampana } from "@/components/layout/campana";
import { Button } from "@/components/ui/button";
import { AvatarPersona } from "@/components/app/avatar-persona";
import { RolBadge } from "@/components/app/rol-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormularioSoporte } from "@/components/soporte/formulario-soporte";
import { cambiarIdiomaDePantalla } from "@/i18n/cambiar-idioma";
import { Link, usePathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { VerComo } from "@/components/layout/ver-como";
import { usePermisos } from "@/components/layout/proveedor-permisos";
import { menuDe } from "@/lib/nav";
import type { Rol } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { guardarIdioma } from "@/server/perfil/acciones";

/**
 * Barra superior (docs/09-sistema-visual.md §3): blanca, `h-16`, y con la línea
 * de abajo solo cuando la página se ha desplazado —arriba del todo no hay nada
 * que separar—.
 *
 * Tres zonas, como en Airbnb:
 *   · Izquierda: en el móvil, el isotipo (allí no hay barra lateral que lleve
 *     el logo). En escritorio, nada: el logo ya está en la lateral.
 *   · Centro (≥ md): el buscador en píldora. Abre un buscador de comandos sobre
 *     las pantallas del rol, también con Cmd/Ctrl+K.
 *   · Derecha: el aviso de prematrícula si lo hay, la campana y el botón
 *     "menú + avatar", que abre perfil, configuración, idioma y cerrar sesión.
 *
 * El TÍTULO de la página ya no vive aquí: lo pone cada página con
 * `EncabezadoPagina`. En el móvil este título acababa en `text-xs`.
 */

/** El sistema operativo no cambia mientras la página está abierta. */
const sinSuscripcion = () => () => {};

/* Las filas del menú de la cuenta: más altas y redondas que las de un menú de acciones, y de 44 px con el dedo. */
const FILA_CUENTA =
  "min-h-10 cursor-pointer gap-3 rounded-control px-2 font-medium text-tinta pointer-coarse:min-h-11 [&_svg:not([class*='size-'])]:size-[18px] [&_svg]:text-tinta-2";
const SEPARADOR_CUENTA = "-mx-2 my-2 bg-linea";
/* El marcador de radio se quita: el fondo ya dice cuál está puesto. */
const OPCION_IDIOMA =
  "h-8 min-w-11 cursor-pointer justify-center rounded-full px-3 py-0 text-xs font-semibold text-tinta-2 pointer-coarse:h-10 data-[state=checked]:bg-marca-500 data-[state=checked]:text-primary-foreground [&>span]:hidden";

export function TopBar({
  rol,
  rolReal,
  suplantando = false,
  nombre,
  foto,
  aviso,
  campana,
  onCerrarSesion,
}: {
  rol: Rol;
  rolReal: Rol;
  /** Con «Ver como usuario…» activo el control vive en la franja, igual que con un rol prestado. */
  suplantando?: boolean;
  nombre: string;
  /** URL pública de la foto de perfil, o `null` para dibujar la inicial. */
  foto: string | null;
  /**
   * Aviso puntual, ya traducido en el servidor: hoy, la ventana de prematrícula
   * de Global Effect 360. Va en la cabecera y no en una sección porque tiene
   * fecha de caducidad y hay que verlo desde cualquier pantalla.
   */
  aviso: { texto: string; href: string } | null;
  /** Últimos avisos de `notificacion` (ya formateados en el servidor) y el total sin leer, cuando lleguen. */
  campana: Promise<DatosCampana>;
  onCerrarSesion: () => void;
}) {
  const t = useTranslations("nav");
  const tAuth = useTranslations("auth");
  const tComun = useTranslations("common");
  const tSoporte = useTranslations("soporte");
  const ruta = usePathname();
  const idioma = useLocale();

  const [cambiandoIdioma, cambiarIdiomaEn] = useTransition();

  // Primero se guarda en la cuenta y luego se cambia la pantalla; los filtros de la dirección se conservan.
  const cambiarIdioma = (codigo: string) =>
    cambiarIdiomaEn(async () => {
      await guardarIdioma(codigo).catch(() => undefined);
      cambiarIdiomaDePantalla(codigo as Locale, ruta);
    });

  const [buscando, setBuscando] = useState(false);
  const [reportando, setReportando] = useState(false);
  const [desplazada, setDesplazada] = useState(false);
  // El atajo se rotula según el teclado de quien mira: ⌘K a un usuario de
  // Windows no le dice nada (Observaciones #1). Arranca en "Ctrl K", que es
  // lo de la mayoría, y se corrige al montar porque el servidor no lo sabe.
  const esMac = useSyncExternalStore(
    sinSuscripcion,
    () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
    () => false,
  );

  // La línea aparece al desplazarse. Con un oyente pasivo: no bloquea el scroll.
  useEffect(() => {
    const alDesplazar = () => setDesplazada(window.scrollY > 4);
    alDesplazar();
    window.addEventListener("scroll", alDesplazar, { passive: true });
    return () => window.removeEventListener("scroll", alDesplazar);
  }, []);

  // Cmd+K en Mac, Ctrl+K en el resto: el atajo de buscador que ya conoce todo
  // el mundo. Se ignora con modificadores de más para no pisar otros atajos.
  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => {
      if (
        evento.key.toLowerCase() === "k" &&
        (evento.metaKey || evento.ctrlKey) &&
        !evento.shiftKey &&
        !evento.altKey
      ) {
        evento.preventDefault();
        setBuscando((valor) => !valor);
      }
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, []);

  // "Configuración" solo para quien la tiene en su menú: ofrecer una puerta que
  // el servidor va a cerrar no sirve de nada.
  const permisos = usePermisos();
  const tieneConfiguracion = menuDe(rol, permisos).some((area) =>
    area.secciones.some((seccion) =>
      seccion.items.some((item) => item.href === "/configuracion"),
    ),
  );

  return (
    <header
      className={cn(
        "bg-surface sticky top-0 z-30 flex h-[60px] items-center gap-3 px-4 backdrop-blur-md transition-[border-color,box-shadow] md:px-6 lg:px-8",
        "border-b border-linea",
        desplazada && "shadow-card",
      )}
    >
      <div className="pointer-events-none shrink-0 select-none md:hidden">
        <Image src="/isotipo.webp" alt={tComun("appName")} width={212} height={212} className="size-10" />
      </div>

      {/* La píldora de búsqueda, centrada en el espacio libre. */}
      <div className="hidden flex-1 justify-center md:flex">
        <button
          type="button"
          onClick={() => setBuscando(true)}
          className="flex h-9 w-full max-w-md items-center gap-3 rounded-full border border-linea bg-canvas pr-1 pl-4 text-left shadow-card transicion-control duration-(--duracion-media) hover:shadow-elevada active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="flex-1 truncate text-[15px] text-tinta-2">{t("commandOpen")}</span>
          <kbd className="texto-meta hidden rounded-control border border-linea px-1.5 py-0.5 font-sans lg:inline">
            {t(esMac ? "commandShortcutMac" : "commandShortcut")}
          </kbd>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Search className="size-4" />
          </span>
        </button>
      </div>

      <div className="ml-auto flex items-center gap-2 md:ml-0">
        {/* En el móvil la búsqueda es un icono: no cabe la píldora. */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setBuscando(true)}
          aria-label={t("commandOpen")}
          className="text-tinta enabled:hover:bg-muted md:hidden"
        >
          <Search className="size-4" />
        </Button>

        {/* El aviso es un enlace: quien lo lee quiere ir a elegir sus
            materias, no solo enterarse. En pantalla estrecha queda el icono. */}
        {aviso && (
          <Link
            href={aviso.href}
            title={aviso.texto}
            className="inline-flex h-9 max-w-[18rem] items-center gap-1.5 rounded-full bg-marca-50 px-3 text-sm font-semibold text-marca-700 transicion-control hover:bg-marca-100 active:scale-[0.97]"
          >
            <CalendarClock className="size-4 shrink-0" />
            <span className="hidden truncate sm:inline">{aviso.texto}</span>
          </Link>
        )}

        {/* Con un rol prestado, el control vive en la franja de arriba. */}
        {rol === rolReal && !suplantando && (
          <>
            <div className="hidden md:block">
              <VerComo rol={rol} rolReal={rolReal} />
            </div>
            <div className="md:hidden">
              <VerComo rol={rol} rolReal={rolReal} compacto />
            </div>
          </>
        )}

        {/* En el teléfono no cabe otro icono: va en el menú de la cuenta. */}
        <Button type="button" variant="ghost" size="icon" onClick={() => setReportando(true)} aria-label={tSoporte("reportar")} title={tSoporte("reportar")} className="text-tinta enabled:hover:bg-muted max-md:hidden">
          <MessageSquare className="size-4" />
        </Button>

        <Campana datos={campana} />

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("accountMenu")}
            data-recorrido="cuenta"
            className="flex h-9 items-center gap-2 rounded-full border border-linea pr-1 pl-3 transicion-control hover:shadow-card active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Menu className="size-4 text-tinta" />
            <AvatarPersona nombre={nombre} url={foto} tamano="sm" nombreAlLado />
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" sideOffset={8} className="w-72 max-w-[calc(100vw-1.5rem)] rounded-card border-linea p-2 shadow-elevada">
            {/* Quién eres y con qué rol: la insignia del rol vive aquí y no
                en la barra, que ya no tiene sitio para lo que no se usa. */}
            <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2">
              <AvatarPersona nombre={nombre} url={foto} tamano="lg" nombreAlLado />
              <span className="flex min-w-0 flex-col items-start gap-1">
                <span className="line-clamp-2 text-[15px] leading-tight font-semibold text-tinta">{nombre}</span>
                <RolBadge rol={rol} />
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className={SEPARADOR_CUENTA} />

            <DropdownMenuItem asChild className={FILA_CUENTA}>
              <Link href="/configuracion/perfil">
                <User />
                {t("profile")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className={FILA_CUENTA}>
              <Link href="/configuracion/apariencia">
                <Palette />
                {t("appearance")}
              </Link>
            </DropdownMenuItem>
            {rol === "contabilidad" && (
              <DropdownMenuItem asChild className={FILA_CUENTA}>
                <Link href="/contabilidad/configuracion">
                  <Settings />
                  {t("accountingSettings")}
                </Link>
              </DropdownMenuItem>
            )}
            {tieneConfiguracion && (
              <DropdownMenuItem asChild className={FILA_CUENTA}>
                <Link href="/configuracion">
                  <Settings />
                  {t("settings")}
                </Link>
              </DropdownMenuItem>
            )}

            <DropdownMenuItem asChild className={FILA_CUENTA}>
              <Link href="/ayuda">
                <CircleHelp />
                {t("help")}
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem onSelect={() => setReportando(true)} className={cn(FILA_CUENTA, "md:hidden")}>
              <MessageSquare />
              {tSoporte("reportar")}
            </DropdownMenuItem>

            {/* Los dos idiomas a la vista: un submenú lateral no cabía en el teléfono y pedía dos toques. */}
            <DropdownMenuSeparator className={SEPARADOR_CUENTA} />
            <div className="flex min-h-10 items-center gap-3 px-2 py-1 text-sm font-medium text-tinta">
              <Globe2 aria-hidden className="size-[18px] shrink-0 text-tinta-2" />
              <span id="cuenta-idioma" className="flex-1">{t("language")}</span>
              <DropdownMenuRadioGroup
                aria-labelledby="cuenta-idioma"
                value={idioma}
                onValueChange={cambiarIdioma}
                className="flex rounded-full bg-muted p-0.5"
              >
                {(["es", "en"] as const).map((codigo) => (
                  <DropdownMenuRadioItem key={codigo} value={codigo} disabled={cambiandoIdioma} aria-label={t(codigo === "es" ? "spanish" : "english")} className={OPCION_IDIOMA}>
                    {codigo.toUpperCase()}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </div>

            <DropdownMenuSeparator className={SEPARADOR_CUENTA} />
            <DropdownMenuItem onSelect={onCerrarSesion} className={cn(FILA_CUENTA, "focus:bg-status-danger-bg focus:text-status-danger-fg [&_svg]:focus:text-status-danger-fg")}>
              <LogOut />
              {tAuth("signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <FormularioSoporte abierto={reportando} alCambiar={setReportando} />

      <BuscadorComandos
        abierto={buscando}
        onCambiar={setBuscando}
        rol={rol}
      />
    </header>
  );
}

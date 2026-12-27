"use client";

import { Navegacion } from "@/components/layout/navegacion";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";

import { DialogoEnviarAviso } from "@/components/layout/dialogo-enviar-aviso";
import { BarraInferior } from "@/components/layout/barra-inferior";
import type { DatosCampana } from "@/components/layout/campana";
import type { Insignias } from "@/components/layout/diferido";
import { Sidebar } from "@/components/layout/sidebar";
import { ActivarNotificaciones } from "@/components/layout/activar-notificaciones";
import { ProveedorVistaRapida } from "@/components/acciones/vista-rapida";
import { LugarDeLlamada, ProveedorLlamada } from "@/components/reuniones/llamada/proveedor";
import { ProveedorPermisos } from "@/components/layout/proveedor-permisos";
import { AvisoRecorrido } from "@/components/recorrido/aviso-recorrido";
import { TopBar } from "@/components/layout/topbar";
import { VerComo } from "@/components/layout/ver-como";
import { usePathname } from "@/i18n/navigation";
import type { Permiso, Rol } from "@/lib/rbac";
import type { AvisoRecorrido as DatosAvisoRecorrido } from "@/server/recorrido/consultas";

/**
 * Armazón de las pantallas internas: barra lateral + barra superior + contenido.
 *
 * Es cliente porque guarda dos estados de interfaz —lateral contraída y cajón
 * móvil abierto— que la barra lateral y el contenido comparten. Los `children`
 * siguen renderizándose en el servidor: aquí solo se pasan a través, así que
 * las páginas pueden consultar la base de datos con normalidad.
 *
 * La lateral es UN panel con todos los módulos del rol: w-64 con los nombres y
 * 72 px con solo los iconos. En el móvil no hay lateral: hay pestañas abajo
 * (`BarraInferior`) y la lateral es la hoja que abre su pestaña "Más". En escritorio es una columna hermana del contenido,
 * así que su ancho no hay que repetirlo aquí como `padding`: era la causa de que
 * pudiera acabar encima de la página en vez de al lado.
 */
export function AppShell({
  rol,
  rolReal,
  suplantando = false,
  escrituraSuplantada = false,
  nombre,
  foto,
  aviso,
  campana,
  permisos,
  insignias,
  recorrido,
  rutasOcultas,
  cerrarSesion,
  conAsistente = false,
  children,
}: {
  rol: Rol;
  /** Rol de verdad de la cuenta; distinto de `rol` mientras se «ve como». */
  rolReal: Rol;
  /** Un developer actúa como una persona concreta («Ver como usuario…»): `nombre` es el de esa persona. */
  suplantando?: boolean;
  /** `tecnico.impersonation_write` activo: la barra avisa de que lo que se haga se guarda. */
  escrituraSuplantada?: boolean;
  nombre: string;
  /** URL pública de la foto de perfil, o `null` para dibujar la inicial. */
  foto: string | null;
  /** Aviso de la cabecera, ya traducido. `null` cuando no hay nada que anunciar. */
  aviso: { texto: string; href: string } | null;
  /**
   * Últimos avisos de la cuenta y su total sin leer, para la campana de la cabecera. Promesa: el armazón se
   * pinta sin esperarla y la campana la lee en su propio `Suspense`.
   */
  campana: Promise<DatosCampana>;
  /** Permisos efectivos de la persona: el menú los usa para mostrar lo habilitado a título personal. */
  permisos: readonly Permiso[];
  /** Números de los distintivos del menú (vencidos de Inicio, solicitudes que me tocan), cuando lleguen. */
  insignias?: Promise<Insignias>;
  /** Si toca ofrecer el recorrido guiado y cuál; llega después del armazón. */
  recorrido?: Promise<DatosAvisoRecorrido | null>;
  /** Rutas del menú que hoy no aplican (p. ej. la prematrícula fuera de su ventana). */
  rutasOcultas?: readonly string[];
  /** Server Action; cierra la sesión de Supabase y redirige al login. */
  cerrarSesion: () => Promise<void>;
  /** Permiso `ia.usar`: en el móvil Elly ocupa el centro de la barra inferior. */
  conAsistente?: boolean;
  children: React.ReactNode;
}) {
  // En tablet vertical (768–1023 px) la lateral con nombres (256 px) dejaba ~500 px al contenido: ahí arranca en
  // iconos (72 px). Si la persona la abre o la cierra, manda su elección (`null` = aún no ha elegido).
  const enTablet = useSyncExternalStore(suscribirTablet, esTablet, () => false);
  const [preferencia, setPreferencia] = useState<boolean | null>(null);
  const contraida = preferencia ?? enTablet;
  const [abiertaEnMovil, setAbiertaEnMovil] = useState(false);
  const ruta = usePathname();
  const t = useTranslations("nav");
  // Configuración y Reportes llevan su propio submenú pegado a la barra lateral principal: ocupan todo el ancho.
  const conSubmenu = ["/configuracion", "/reportes"].some((base) => ruta === base || ruta.startsWith(`${base}/`));

  // Al navegar, la hoja del menú móvil se cierra: si no, taparía la página recién
  // abierta y habría que cerrarlo a mano en cada salto. Se ajusta durante el
  // render y no en un efecto, que es lo que ESLint marcaba: el efecto pintaba
  // primero el cajón abierto sobre la página nueva y lo cerraba después.
  const [rutaAnterior, setRutaAnterior] = useState(ruta);

  if (ruta !== rutaAnterior) {
    setRutaAnterior(ruta);
    setAbiertaEnMovil(false);
  }

  return (
    <ProveedorPermisos permisos={permisos} rol={rol} ocultas={rutasOcultas}>
      {/* La vista rápida de entidades (ronda 4) necesita los permisos: va dentro de su proveedor. */}
      <ProveedorVistaRapida>
      <ProveedorLlamada>
      <Navegacion />
      {/* WCAG 2.4.1: con teclado, el primer Tab salta la barra lateral y la superior (decenas de enlaces) y cae
          en el contenido. Invisible hasta recibir el foco. */}
      <a
        href="#contenido"
        className="bg-primary text-primary-foreground sr-only z-[100] rounded-full px-4 py-2 text-sm font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:shadow-[0_0_0_3px_var(--btn-halo)]"
      >
        {t("saltarAlContenido")}
      </a>
      {/* Dos columnas: la barra y el resto. El contenido lleva `min-w-0` porque sin
        él una tabla ancha o un titular largo estiran la columna y empujan la
        barra fuera de la pantalla en vez de desbordar dentro de su propio hueco. */}
      <div className="bg-background flex min-h-dvh">
        {/* El armazón no sale en papel: una ficha impresa para la entrevista lleva solo la ficha. */}
        <div className="contents print:hidden">
          <Sidebar
            rol={rol}
            nombre={nombre}
            foto={foto}
            contraida={contraida}
            onContraer={() => setPreferencia(!contraida)}
            abiertaEnMovil={abiertaEnMovil}
            onCerrarMovil={() => setAbiertaEnMovil(false)}
            onCerrarSesion={() => void cerrarSesion()}
            insignias={insignias}
          />
        </div>

        {/* `overflow-x-clip` es la red de seguridad del móvil: nada de una pantalla puede ensanchar la página y
            dejarla «bailando» de lado con el dedo. `clip` y no `hidden`: no crea contenedor de desplazamiento,
            así que la barra superior `sticky` sigue pegada. */}
        <div className="flex min-h-dvh min-w-0 flex-1 flex-col overflow-x-clip">
          {(rol !== rolReal || suplantando) && (
            <VerComo rol={rol} rolReal={rolReal} nombre={nombre} suplantando={suplantando} escrituraSuplantada={escrituraSuplantada} />
          )}
          <div className="contents print:hidden">
            <TopBar
              rol={rol}
              rolReal={rolReal}
              suplantando={suplantando}
              nombre={nombre}
              foto={foto}
              aviso={aviso}
              campana={campana}
              onCerrarSesion={() => void cerrarSesion()}
            />
          </div>

          {/* En Configuración y Reportes ocupamos todo el ancho sin centrado para pegar el submenú a la barra lateral principal. */}
          <main
            id="contenido"
            tabIndex={-1}
            className={
              conSubmenu
                ? "w-full max-w-none flex-1 outline-none px-0 pt-0 pb-[calc(9.5rem+env(safe-area-inset-bottom))] md:pb-[88px]"
                : "mx-auto w-full max-w-[1200px] flex-1 outline-none px-4 pt-6 pb-[calc(9.5rem+env(safe-area-inset-bottom))] md:px-6 md:pt-8 md:pb-[88px] lg:px-8"
            }
          >
            <ActivarNotificaciones />
            {children}
            {/* La reunión en curso: fuera de `children`, para que cambiar de pantalla no la corte. */}
            <LugarDeLlamada />
          </main>
        </div>

        <DialogoEnviarAviso />
        <AvisoRecorrido datos={recorrido} onMenu={setAbiertaEnMovil} />
        <div className="contents print:hidden">
          <BarraInferior
            rol={rol}
            menuAbierto={abiertaEnMovil}
            onAbrirMenu={() => setAbiertaEnMovil(true)}
            insignias={insignias}
            conAsistente={conAsistente}
          />
        </div>
      </div>
      </ProveedorLlamada>
      </ProveedorVistaRapida>
    </ProveedorPermisos>
  );
}

const CONSULTA_TABLET = "(min-width: 768px) and (max-width: 1023px)";

function suscribirTablet(avisar: () => void) {
  const consulta = window.matchMedia(CONSULTA_TABLET);
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}

function esTablet() {
  return window.matchMedia(CONSULTA_TABLET).matches;
}

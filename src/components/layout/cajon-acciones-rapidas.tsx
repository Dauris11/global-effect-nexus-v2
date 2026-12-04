"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import {
  Bell,
  Bot,
  Bus,
  CalendarDays,
  Camera,
  CheckSquare,
  FileText,
  Package,
  Receipt,
  Sparkles,
  Users,
  X,
  Zap,
} from "@/components/ui/icon";

import { EVENTO_ENVIAR_AVISO } from "@/components/layout/dialogo-enviar-aviso";
import { Link } from "@/i18n/navigation";
import { usePermisos } from "@/components/layout/proveedor-permisos";
import { tienePermiso, type Permiso, type Rol } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface CajonAccionesRapidasProps {
  abierto: boolean;
  onCerrar: () => void;
  rol: Rol;
}

/**
 * Cajón táctil de acciones rápidas nativas para móviles (Quick Action Sheet).
 *
 * Proporciona acceso a las operaciones operativas y de campo más frecuentes
 * en menos de dos toques: escáner de cámara QR, rendición de gastos con foto,
 * tareas de hoy y asistente de IA por voz.
 */
export function CajonAccionesRapidas({
  abierto,
  onCerrar,
  rol,
}: CajonAccionesRapidasProps) {
  const t = useTranslations("accesoRapido");
  const permisos = usePermisos();

  // Cerrar al presionar la tecla Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
    };
    if (abierto) {
      window.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  const abrirIA = () => {
    onCerrar();
    window.dispatchEvent(new CustomEvent("abrir-widget-ia"));
  };

  const enviarAviso = () => {
    onCerrar();
    window.dispatchEvent(new CustomEvent(EVENTO_ENVIAR_AVISO));
  };

  const ACCIONES: {
    clave: string;
    href?: string;
    onClick?: () => void;
    icono: typeof Bot;
    /**
     * Lo que exige la pantalla o la acción de destino. Se decide por permiso
     * efectivo (rol + excepciones), no por rol: con la lista de roles el
     * cajón ofrecía atajos que rebotaban y escondía los habilitados a título
     * personal.
     */
    permiso?: Permiso;
    /** Solo para destinos sin permiso propio, que se abren por rol. */
    roles?: Rol[];
  }[] = [
    {
      clave: "scan",
      href: "/operaciones/inventario/escanear",
      icono: Camera,
      permiso: "inventario.auditar",
    },
    {
      clave: "expense",
      href: "/operaciones/rendiciones",
      icono: Receipt,
      permiso: "rendicion.enviar",
    },
    {
      clave: "today",
      href: "/inicio",
      icono: CheckSquare,
      roles: ["owner", "developer", "admin", "contabilidad", "docente", "habitudes", "dir_habitudes", "chofer"],
    },
    {
      clave: "meeting",
      href: "/calendario/reuniones?agendar=true",
      icono: Users,
      permiso: "reuniones.agendar",
    },
    {
      clave: "inventory",
      href: "/operaciones/inventario",
      icono: Package,
      permiso: "inventario.leer",
    },
    {
      clave: "habitudes",
      href: "/habitudes",
      icono: Sparkles,
      roles: ["owner", "developer", "admin", "docente", "habitudes", "dir_habitudes"],
    },
    {
      clave: "ia",
      onClick: abrirIA,
      icono: Bot,
      permiso: "ia.usar",
    },
    {
      clave: "notify",
      onClick: enviarAviso,
      icono: Bell,
      permiso: "operaciones.escribir",
    },
    {
      clave: "transport",
      href: "/portal/chofer",
      icono: Bus,
      permiso: "transporte.operar",
    },
  ];

  const puede = (permiso: Permiso) =>
    permisos ? permisos.has(permiso) : tienePermiso(rol, permiso);
  const accionesPermitidas = ACCIONES.filter((a) =>
    a.permiso ? puede(a.permiso) : (a.roles?.includes(rol) ?? false),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:hidden">
      {/* Telón traslúcido */}
      <div
        className="animate-velo fixed inset-0 bg-ink/60 backdrop-blur-xs"
        onClick={onCerrar}
      />

      {/* Hoja inferior. Tope de altura y la rejilla con scroll propio: con nueve accesos (owner/admin) la hoja
          medía más que la pantalla del iPhone, el título y la X quedaban fuera y el velo no se podía tocar, así
          que la pantalla se quedaba «congelada» (en oscuro, negra). */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-acceso-rapido"
        className="relative z-10 flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-hoja border-t border-linea bg-background px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-elevada animate-hoja"
      >
        <div className="flex shrink-0 justify-center pb-2">
          <div className="h-1.5 w-12 rounded-full bg-linea" />
        </div>

        <div className="flex shrink-0 items-center justify-between border-b border-linea pb-3">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-control bg-marca-50 text-marca-600">
              <Zap className="size-4" />
            </div>
            <h2 id="titulo-acceso-rapido" className="text-section text-tinta">{t("title")}</h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCerrar}
            aria-label={t("close")}
            title={t("close")}
          >
            <X className="size-5" />
          </Button>
        </div>

        {/* Rejilla de tarjetas de acceso rápido táctiles */}
        {/* Las tarjetas llegan en cascada justo detrás de la hoja. */}
        <div className="escalonado -mx-1 mt-3 grid min-h-0 grid-cols-2 gap-2 overflow-y-auto overscroll-contain px-1 pb-1">
          {accionesPermitidas.map((item) => {
            const Icono = item.icono;
            const tarjetaClases = cn(
              "flex min-h-14 items-center gap-2.5 rounded-card border border-linea bg-card px-3 py-2.5 text-left transicion-control",
              "active:scale-95 active:bg-muted/80 focus-visible:ring-2 focus-visible:ring-marca-500"
            );

            // Sin subtítulo (regla de tarjetas): icono y nombre bastan, y la hoja cabe entera en un teléfono.
            const contenido = (
              <>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-marca-50 text-marca-600">
                  <Icono className="size-5" />
                </span>
                <span className="min-w-0 text-sm leading-tight font-semibold text-tinta">{t(`${item.clave}.title`)}</span>
              </>
            );

            if (item.href) {
              return (
                <Link
                  key={item.clave}
                  href={item.href}
                  onClick={onCerrar}
                  className={tarjetaClases}
                >
                  {contenido}
                </Link>
              );
            }

            return (
              <button
                key={item.clave}
                type="button"
                onClick={item.onClick}
                className={tarjetaClases}
              >
                {contenido}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { FormularioAccion } from "@/components/acciones/formulario-accion";
import { AvatarPersona } from "@/components/app/avatar-persona";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { usePermisos, useRol } from "@/components/layout/proveedor-permisos";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import type { TipoEntidad } from "@/lib/acciones/entidades";
import { ICONOS_DE_ACCION } from "@/lib/acciones/iconos-de-accion";
import { accionesDe, accionPrimaria, type AccionEntidad } from "@/lib/acciones/registro";
import { tienePermiso, type Permiso } from "@/lib/rbac";
import { vistaRapida, type VistaRapida } from "@/server/vista-rapida/acciones";

import { Paginado } from "@/components/app/paginado";
type Abierta = { tipo: TipoEntidad; id: string } | null;

type Contexto = {
  abrir: (tipo: TipoEntidad, id: string) => void;
  /** Lo que trae el servidor para una entidad, con caché en memoria (la tarjeta de hover y el panel lo comparten). */
  cargar: (tipo: TipoEntidad, id: string) => Promise<VistaRapida | null>;
  /** Olvida lo cacheado tras una acción: lo siguiente que se pida viene fresco. */
  invalidar: (tipo: TipoEntidad, id: string) => void;
};

const ContextoVistaRapida = createContext<Contexto | null>(null);

export function useVistaRapida(): Contexto | null {
  return useContext(ContextoVistaRapida);
}

/**
 * Vista rápida de entidades (ronda 4): un solo panel lateral para todo el portal, montado en el armazón. Cualquier
 * `EntityLink` lo abre; dentro se ven los datos clave, lo relacionado (que a su vez abre su propia vista) y las
 * acciones del registro, que se ejecutan aquí mismo sin cambiar de URL.
 */
export function ProveedorVistaRapida({ children }: { children: React.ReactNode }) {
  const cache = useRef(new Map<string, Promise<VistaRapida | null>>());
  const [abierta, setAbierta] = useState<Abierta>(null);
  const [version, setVersion] = useState(0);

  const cargar = useCallback((tipo: TipoEntidad, id: string) => {
    const clave = `${tipo}:${id}`;
    let promesa = cache.current.get(clave);

    if (!promesa) {
      // Un fallo de red no se guarda: con la caché, el panel diría «sin acceso» hasta recargar la página.
      promesa = vistaRapida(tipo, id).catch(() => {
        cache.current.delete(clave);
        return null;
      });
      cache.current.set(clave, promesa);
    }

    return promesa;
  }, []);

  const recargar = useCallback((tipo: TipoEntidad, id: string) => {
    cache.current.delete(`${tipo}:${id}`);
    setVersion((v) => v + 1);
  }, []);

  const valor = useMemo<Contexto>(
    () => ({ abrir: (tipo, id) => setAbierta({ tipo, id }), cargar, invalidar: (tipo, id) => cache.current.delete(`${tipo}:${id}`) }),
    [cargar],
  );

  return (
    <ContextoVistaRapida.Provider value={valor}>
      {children}
      {abierta && (
        <PanelVistaRapida
          key={`${abierta.tipo}:${abierta.id}:${version}`}
          tipo={abierta.tipo}
          id={abierta.id}
          cargar={cargar}
          onClose={() => setAbierta(null)}
          onAbrir={(tipo, id) => setAbierta({ tipo, id })}
          alCambiar={() => recargar(abierta.tipo, abierta.id)}
        />
      )}
    </ContextoVistaRapida.Provider>
  );
}

/** Un dato con valor especial: `@fundacion` (sin patrocinador, beca la Fundación) o `@rol:<rol>`. */
function ValorDato({ valor }: { valor: string }) {
  const t = useTranslations("entidades");
  const tRoles = useTranslations("roles");

  if (valor === "@fundacion") return <>{t("fundacion")}</>;
  if (valor.startsWith("@rol:")) {
    const rol = valor.slice(5);

    return <>{tRoles.has(rol) ? tRoles(rol as never) : rol}</>;
  }

  return <>{valor}</>;
}

function PanelVistaRapida({
  tipo,
  id,
  cargar,
  onClose,
  onAbrir,
  alCambiar,
}: {
  tipo: TipoEntidad;
  id: string;
  cargar: Contexto["cargar"];
  onClose: () => void;
  onAbrir: (tipo: TipoEntidad, id: string) => void;
  alCambiar: () => void;
}) {
  const t = useTranslations("entidades");
  const permisos = usePermisos();
  const rol = useRol();
  const router = useRouter();
  const avisar = useToast();
  const [vista, setVista] = useState<VistaRapida | null | undefined>(undefined);
  const [accion, setAccion] = useState<AccionEntidad | null>(null);

  // En un efecto y no en el render: llamar a una server action durante el render actualiza el router de Next
  // en medio del render («Cannot update a component while rendering»). El panel se monta con `key` por entidad,
  // así que arranca en `undefined` sin reiniciarlo a mano.
  useEffect(() => {
    let vivo = true;

    void cargar(tipo, id).then((v) => vivo && setVista(v));

    return () => {
      vivo = false;
    };
  }, [cargar, tipo, id]);

  const puede = (permiso: Permiso) => (permisos ? permisos.has(permiso) : rol ? tienePermiso(rol, permiso) : false);
  const acciones = vista ? accionesDe(vista.tipo, puede, vista.contexto) : [];
  const primaria = vista ? accionPrimaria(acciones, vista.contexto) : null;

  return (
    <>
      <Sheet open={!accion} onOpenChange={(abierto) => !abierto && onClose()}>
        <SheetContent className="sm:w-[480px]">
          <div className="flex min-h-0 flex-1 flex-col">
            <header className="border-b border-linea px-4 pt-4 pb-4 pr-16 sm:px-6 sm:pt-6">
              <p className="text-meta">{t(`tipo.${tipo}` as never)}</p>
              <SheetTitle className="text-section mt-1 flex items-center gap-3">
                {vista && (tipo === "estudiante" || tipo === "persona") && <AvatarPersona url={vista.foto} tamano="lg" />}
                {vista === undefined ? (
                  <Skeleton className="h-6 w-48 max-w-full" />
                ) : (
                  <span className="min-w-0 truncate">{vista?.nombre ?? t("sinAcceso")}</span>
                )}
              </SheetTitle>
              <SheetDescription className="sr-only">{vista ? t("vistaRapida", { name: vista.nombre }) : t("cargando")}</SheetDescription>
              {vista?.estado && <StatusBadge status={vista.estado} className="mt-2" />}
            </header>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
              {vista === undefined && <EsqueletoVistaRapida etiqueta={t("cargando")} />}
              {vista === null && <p className="text-sm text-tinta-2">{t("sinAcceso")}</p>}

              {vista && (
                <>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    {vista.datos.map((d) => (
                      <div key={d.etiqueta} className="min-w-0">
                        <dt className="text-meta">{t(`dato.${d.etiqueta}` as never)}</dt>
                        <dd className="truncate text-sm font-medium text-tinta">
                          <ValorDato valor={d.valor} />
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {acciones.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-label text-tinta-2">{t("acciones")}</h3>
                      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                        {acciones.map((a) => {
                          const Icono = ICONOS_DE_ACCION[a.icono];

                          return (
                            <Button
                              key={a.id}
                              type="button"
                              size="sm"
                              variant={a.peligro ? "danger" : a.id === primaria?.id ? "primary" : "secondary"}
                              onClick={() => setAccion(a)}
                            >
                              <Icono aria-hidden />
                              {t(`accion.${a.id}` as never)}
                            </Button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {vista.relaciones.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-label text-tinta-2">{t("relaciones")}</h3>
                      <ul className="divide-y divide-linea rounded-card border border-linea">
                        <Paginado como="item">{vista.relaciones.map((r) => (
                          <li key={`${r.tipo}:${r.id}`}>
                            <button
                              type="button"
                              onClick={() => onAbrir(r.tipo, r.id)}
                              className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-muted active:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                              <span className="min-w-0 truncate font-medium text-marca-700">{r.nombre}</span>
                              <span className="text-meta shrink-0">{t(`tipo.${r.tipo}` as never)}</span>
                            </button>
                          </li>
                        ))}</Paginado>
                      </ul>
                    </section>
                  )}
                </>
              )}
            </div>

            {vista?.href && (
              <footer className="sticky bottom-0 border-t border-linea bg-background px-4 py-3 sm:px-6 sm:py-4">
                <Button asChild variant="secondary" className="w-full">
                  <Link href={vista.href} onClick={onClose}>
                    <ICONOS_DE_ACCION.abrirCompleto aria-hidden />
                    {t("abrirCompleto")}
                  </Link>
                </Button>
              </footer>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {accion && vista && (
        <FormularioAccion
          accion={accion}
          vista={vista}
          onOpenChange={(abierto) => !abierto && setAccion(null)}
          alTerminar={() => {
            setAccion(null);
            avisar({ titulo: t("resultado.ok") });
            // La vista rápida y la página de debajo se recargan con el dato nuevo, sin cambiar de URL.
            alCambiar();
            router.refresh();
          }}
        />
      )}
    </>
  );
}

/**
 * Mientras llega la vista rápida se dibuja su misma forma (cuatro datos, dos acciones, tres relaciones): al
 * cargar nada salta de sitio. Antes era un «Cargando…» de una línea y el contenido empujaba todo hacia abajo.
 */
function EsqueletoVistaRapida({ etiqueta }: { etiqueta: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">{etiqueta}</span>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-28 max-w-full" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Skeleton className="h-9 sm:w-28" />
        <Skeleton className="h-9 sm:w-28" />
      </div>
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-11 w-full" />
        ))}
      </div>
    </div>
  );
}

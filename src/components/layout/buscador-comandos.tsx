"use client";

import { useEffect, useState } from "react";
import { CircleHelp, CornerDownLeft, FileText, FolderKanban, HandCoins, Inbox, Package, Search, Users } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { usePermisos } from "@/components/layout/proveedor-permisos";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Link, useRouter } from "@/i18n/navigation";
import { itemsDeArea, menuDe } from "@/lib/nav";
import type { Rol } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { buscarEnPortal, type GrupoBusqueda, type ResultadoBusqueda } from "@/server/busqueda/acciones";

const ICONO_GRUPO: Record<GrupoBusqueda, typeof FileText> = {
  estudiantes: Users,
  solicitudes: Inbox,
  proyectos: FolderKanban,
  patrocinadores: HandCoins,
  activos: Package,
};

/**
 * Buscador de comandos (Cmd/Ctrl+K): escribe y salta a una pantalla.
 *
 * Busca sobre `menuDe(rol)` —el mismo menú de la barra lateral, ya filtrado por
 * permiso—, así que nunca ofrece una puerta que el servidor vaya a cerrar.
 * Cada resultado dice además en qué área vive, porque "Calificaciones" está en
 * Académico y quien busca no tiene por qué saberlo.
 *
 * Con dos letras o más busca además REGISTROS (estudiantes, solicitudes, proyectos, patrocinadores y
 * activos) en el servidor, cada grupo con el permiso de la pantalla a la que lleva.
 *
 * Flechas para moverse, Enter para ir. La lista sigue siendo de enlaces de
 * verdad: con Tab y un lector de pantalla funciona igual.
 */
export function BuscadorComandos({
  abierto,
  onCambiar,
  rol,
}: {
  abierto: boolean;
  onCambiar: (abierto: boolean) => void;
  rol: Rol;
}) {
  const t = useTranslations("nav");
  const router = useRouter();
  const [termino, setTermino] = useState("");
  const [elegido, setElegido] = useState(0);
  // La respuesta guarda para qué término es: así «buscando» y los registros visibles se derivan, y una
  // respuesta vieja nunca se muestra con otro término.
  const [respuesta, setRespuesta] = useState<{ para: string; filas: ResultadoBusqueda[] }>({ para: "", filas: [] });
  // Cada vez que se abre, empieza en blanco (antes conservaba la búsqueda anterior si se abría con ⌘K).
  const [abiertoAntes, setAbiertoAntes] = useState(abierto);
  if (abierto !== abiertoAntes) {
    setAbiertoAntes(abierto);
    if (abierto) {
      setTermino("");
      setElegido(0);
    }
  }

  const permisos = usePermisos();
  const todos = [
    ...menuDe(rol, permisos).flatMap((area) => itemsDeArea(area).map((item) => ({ ...item, area: area.etiqueta }))),
    // El manual es de toda cuenta y vive en el menú del avatar: no ocupa sitio en el lateral.
    { etiqueta: "help", href: "/ayuda", icono: CircleHelp, area: "tools" },
  ];
  const buscado = normalizar(termino);
  const resultados = todos.filter(
    (item, indice) =>
      // Un mismo destino puede salir en dos áreas; se ofrece una vez.
      todos.findIndex((otro) => otro.href === item.href) === indice &&
      (!buscado ||
        normalizar(t(item.etiqueta)).includes(buscado) ||
        normalizar(t(item.area)).includes(buscado)),
  );

  const texto = termino.trim();
  const conRegistros = texto.length >= 2;
  const registros = conRegistros && respuesta.para === texto ? respuesta.filas : [];
  const buscando = conRegistros && respuesta.para !== texto;

  // Registros: con una pausa corta para no consultar en cada tecla.
  useEffect(() => {
    if (!conRegistros) return;
    let vigente = true;
    const reloj = setTimeout(() => {
      buscarEnPortal(texto)
        .then((filas) => vigente && setRespuesta({ para: texto, filas }))
        .catch(() => vigente && setRespuesta({ para: texto, filas: [] }));
    }, 250);
    return () => {
      vigente = false;
      clearTimeout(reloj);
    };
  }, [texto, conRegistros]);

  const destinos = [...resultados.map((r) => r.href), ...registros.map((r) => r.href)];

  const cerrar = (valor: boolean) => {
    onCambiar(valor);
    if (!valor) {
      setTermino("");
      setElegido(0);
    }
  };

  const ir = (href: string) => {
    cerrar(false);
    router.push(href);
  };

  return (
    <Dialog open={abierto} onOpenChange={cerrar}>
      {/*
        Sin animación en escritorio: es la paleta de ⌘K y se abre decenas de
        veces al día desde el teclado. Cualquier entrada, por corta que sea, se
        siente como esperar. En móvil se abre con el dedo y sí sube.
      */}
      <DialogContent
        className="gap-0 p-0 md:max-w-xl md:pt-0 md:data-[state=open]:animate-none md:data-[state=closed]:animate-none"
        mostrarCerrar={false}
      >
        <DialogTitle className="sr-only">{t("commandOpen")}</DialogTitle>

        <div className="flex items-center gap-3 border-b border-linea px-5">
          <Search className="size-5 shrink-0 text-tinta-2" />
          <input
            autoFocus
            value={termino}
            onChange={(evento) => {
              setTermino(evento.target.value);
              setElegido(0);
            }}
            onKeyDown={(evento) => {
              if (evento.key === "ArrowDown") {
                evento.preventDefault();
                setElegido((i) => Math.min(i + 1, destinos.length - 1));
              } else if (evento.key === "ArrowUp") {
                evento.preventDefault();
                setElegido((i) => Math.max(i - 1, 0));
              } else if (evento.key === "Enter" && destinos[elegido]) {
                evento.preventDefault();
                ir(destinos[elegido]);
              }
            }}
            placeholder={t("commandPlaceholder")}
            aria-label={t("commandPlaceholder")}
            className="h-16 min-w-0 flex-1 bg-transparent text-base text-tinta outline-none placeholder:text-tinta-3"
          />
        </div>

        <ul className="max-h-[60dvh] overflow-y-auto p-2">
          {resultados.length === 0 && registros.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-tinta-2">
              {buscando ? t("commandSearching") : conRegistros ? t("commandNothing") : t("commandEmpty")}
            </li>
          )}
          {resultados.map((item, indice) => {
            const Icono = item.icono;
            const activo = indice === elegido;

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => cerrar(false)}
                  onMouseEnter={() => setElegido(indice)}
                  className={cn(
                    "flex h-14 items-center gap-3 rounded-control px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    activo && "bg-muted",
                  )}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-tinta">
                    <Icono className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-tinta">
                      {t(item.etiqueta)}
                    </span>
                    <span className="texto-meta block truncate">{t(item.area)}</span>
                  </span>
                  {activo && <CornerDownLeft className="size-4 shrink-0 text-tinta-3" />}
                </Link>
              </li>
            );
          })}
          {registros.map((r, i) => {
            const indice = resultados.length + i;
            const activo = indice === elegido;
            const Icono = ICONO_GRUPO[r.grupo];
            const primeroDelGrupo = i === 0 || registros[i - 1].grupo !== r.grupo;

            return (
              <li key={`${r.grupo}:${r.id}`}>
                {primeroDelGrupo && (
                  <p className="px-3 pb-1 pt-3 text-meta font-semibold text-tinta-2">{t(`commandGroups.${r.grupo}`)}</p>
                )}
                <Link
                  href={r.href}
                  onClick={() => cerrar(false)}
                  onMouseEnter={() => setElegido(indice)}
                  className={cn(
                    "flex h-14 items-center gap-3 rounded-control px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    activo && "bg-muted",
                  )}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-tinta">
                    <Icono className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-tinta">{r.titulo}</span>
                    {r.detalle && <span className="texto-meta block truncate">{r.detalle}</span>}
                  </span>
                  {activo && <CornerDownLeft className="size-4 shrink-0 text-tinta-3" />}
                </Link>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

/** Minúsculas y sin tildes: "academico" encuentra "Académico". */
function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

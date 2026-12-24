"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import {
  AlertCircle,
  CircleCheck,
  CloudUpload,
  FileArchive,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  X,
} from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  codificarReferencia,
  extensionDe,
  revisarAntesDeSubir,
  TIPOS_SUBIDA,
  type MotivoRechazo,
  type ReferenciaSubida,
  type TipoSubida,
} from "@/lib/subidas";
import { reducirFoto } from "@/lib/reducir-foto";
import { cn } from "@/lib/utils";
import { descartarSubida, prepararSubida } from "@/server/subidas/acciones";

/*
 * Campo de archivo de todo el portal (20 dic 2026): arrastrar y soltar con animación, vista previa, barra de
 * progreso REAL (XHR directo a Storage, `src/lib/subidas.ts`), cancelar, reintentar y varios a la vez.
 *
 * El formulario no lleva el archivo: por cada uno ya subido pinta un `<input type="hidden" name={name}>` con su
 * referencia, así que un `<form action>` normal sigue funcionando y la acción lo lee con `leerArchivos`. Quien
 * arma su propio FormData usa `onCambio`. Mientras algo sube, el formulario no se deja enviar (validez nativa).
 */

type Estado = "subiendo" | "listo" | "error" | "rechazado";

type Item = {
  id: string;
  archivo: File;
  vista: string | null;
  estado: Estado;
  progreso: number;
  ref?: ReferenciaSubida;
  motivo?: MotivoRechazo | "red" | "limite" | "error";
};

const ES_IMAGEN = new Set(["jpg", "jpeg", "png", "webp"]);

function IconoArchivo({ nombre, className }: { nombre: string; className?: string }) {
  const ext = extensionDe(nombre);
  if (ext === "zip") return <FileArchive aria-hidden className={className} />;
  if (["csv", "tsv", "xlsx"].includes(ext)) return <FileSpreadsheet aria-hidden className={className} />;
  return <FileText aria-hidden className={className} />;
}

export function CampoArchivo({
  name,
  tipo,
  etiqueta,
  extensiones,
  maxMb,
  multiple = false,
  maxArchivos,
  requerido = false,
  deshabilitado = false,
  capture,
  reducirImagenes = false,
  abrirAlMontar = false,
  onCambio,
  onSubiendoCambio,
  className,
}: {
  /** Nombre del campo en el FormData: la acción lo lee con `leerArchivos(datos, name, usuario.id)`. */
  name: string;
  tipo: TipoSubida;
  /** Texto de la etiqueta visible. */
  etiqueta?: string;
  /** Estrecha las extensiones del tipo (sin punto): las que la acción de esta pantalla acepta. */
  extensiones?: readonly string[];
  maxMb?: number;
  /** Solo donde la acción acepta varios archivos en el mismo campo. */
  multiple?: boolean;
  maxArchivos?: number;
  requerido?: boolean;
  deshabilitado?: boolean;
  /** `environment` abre la cámara trasera en el móvil (fichas, evidencias). */
  capture?: "user" | "environment";
  /**
   * Reduce cada foto a 1600 px y JPEG (unos 300 KB) en el navegador antes de subirla. Para evidencias tomadas
   * con el celular desde zonas con datos móviles caros: una foto cruda pesa 4–8 MB. El tope de tamaño se
   * aplica entonces a la foto ya reducida.
   */
  reducirImagenes?: boolean | { lado?: number; calidad?: number };
  /** Abre el selector de archivos al aparecer el campo (p. ej. tras pulsar el clip del chat): un clic menos. */
  abrirAlMontar?: boolean;
  /** Las referencias ya subidas, para quien arma su propio FormData (`codificarReferencia`). */
  onCambio?: (referencias: ReferenciaSubida[]) => void;
  onSubiendoCambio?: (subiendo: boolean) => void;
  className?: string;
}) {
  const t = useTranslations("subidas");
  const idCampo = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const guardia = useRef<HTMLInputElement>(null);
  const zona = useRef<HTMLDivElement>(null);
  const profundidad = useRef(0);
  const peticiones = useRef(new Map<string, XMLHttpRequest>());
  const [items, setItems] = useState<Item[]>([]);
  // Copia síncrona de `items` para decidir fuera de los actualizadores de estado, que React puede repetir.
  const itemsRef = useRef<Item[]>([]);
  const [encima, setEncima] = useState(false);
  const [aviso, setAviso] = useState("");

  const permitidas = (TIPOS_SUBIDA[tipo].extensiones as readonly string[]).filter(
    (e) => !extensiones || extensiones.map((x) => x.toLowerCase().replace(/^\./, "")).includes(e),
  );
  const tope = Math.min(TIPOS_SUBIDA[tipo].maxMb, maxMb ?? Infinity);
  const limite = multiple ? (maxArchivos ?? 10) : 1;

  const actualizar = useCallback(
    (id: string, cambio: Partial<Item>) => {
      itemsRef.current = itemsRef.current.map((i) => (i.id === id ? { ...i, ...cambio } : i));
      setItems(itemsRef.current);
    },
    [],
  );

  const subir = useCallback(
    async (item: Item) => {
      actualizar(item.id, { estado: "subiendo", progreso: 0, motivo: undefined });
      if (reducirImagenes && ES_IMAGEN.has(extensionDe(item.archivo.name))) {
        const reducida = await reducirFoto(item.archivo, typeof reducirImagenes === "object" ? reducirImagenes : undefined);
        if (reducida.size > tope * 1024 * 1024) {
          actualizar(item.id, { estado: "rechazado", motivo: "grande" });
          return;
        }
        item = { ...item, archivo: reducida };
        actualizar(item.id, { archivo: reducida });
      }
      // Cada intento firma una ruta nueva: el token es de un solo uso y una ruta a medias no se reaprovecha.
      const firma = await prepararSubida({ tipo, nombre: item.archivo.name, tamano: item.archivo.size }).catch(
        () => ({ ok: false as const, motivo: "error" as const }),
      );
      if (!firma.ok) {
        actualizar(item.id, { estado: "error", motivo: firma.motivo });
        return;
      }

      const xhr = new XMLHttpRequest();
      peticiones.current.set(item.id, xhr);
      xhr.open("PUT", firma.url);
      xhr.setRequestHeader("Content-Type", item.archivo.type || "application/octet-stream");
      xhr.setRequestHeader("x-upsert", "false");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) actualizar(item.id, { progreso: Math.round((e.loaded / e.total) * 100) });
      };
      xhr.onload = () => {
        peticiones.current.delete(item.id);
        if (xhr.status >= 200 && xhr.status < 300) {
          actualizar(item.id, {
            estado: "listo",
            progreso: 100,
            ref: { ruta: firma.ruta, nombre: item.archivo.name, tipo: item.archivo.type, tamano: item.archivo.size },
          });
          setAviso(t("listoAviso", { nombre: item.archivo.name }));
        } else {
          actualizar(item.id, { estado: "error", motivo: "error" });
          setAviso(t("errorAviso", { nombre: item.archivo.name }));
        }
      };
      xhr.onerror = () => {
        peticiones.current.delete(item.id);
        actualizar(item.id, { estado: "error", motivo: "red" });
        setAviso(t("errorAviso", { nombre: item.archivo.name }));
      };
      xhr.send(item.archivo);
    },
    [actualizar, reducirImagenes, t, tipo, tope],
  );

  /** Cancela si está subiendo, borra del bucket temporal si ya subió, y libera la vista previa. */
  const soltarItem = useCallback((item: Item) => {
    peticiones.current.get(item.id)?.abort();
    peticiones.current.delete(item.id);
    if (item.estado === "listo" && item.ref) void descartarSubida(item.ref.ruta).catch(() => undefined);
    if (item.vista) URL.revokeObjectURL(item.vista);
  }, []);

  const agregar = useCallback(
    (lista: FileList | File[]) => {
      const nuevos: Item[] = [];
      for (const archivo of Array.from(lista)) {
        const revision = revisarAntesDeSubir(archivo, tipo, { extensiones, maxMb });
        // Una foto que se va a reducir no se rechaza por su peso crudo: el tope se mira después de reducirla.
        const motivo =
          revision === "grande" && reducirImagenes && ES_IMAGEN.has(extensionDe(archivo.name)) ? null : revision;
        nuevos.push({
          id: crypto.randomUUID(),
          archivo,
          vista: !motivo && ES_IMAGEN.has(extensionDe(archivo.name)) ? URL.createObjectURL(archivo) : null,
          estado: motivo ? "rechazado" : "subiendo",
          progreso: 0,
          motivo: motivo ?? undefined,
        });
      }

      // Fuera del actualizador a propósito: en modo estricto React lo ejecuta dos veces y subiría dos veces.
      const previos = itemsRef.current;
      // Un solo archivo: el nuevo sustituye al anterior (que se cancela o se descarta).
      if (!multiple) previos.forEach((p) => soltarItem(p));
      const conservados = multiple ? previos : [];
      const libres = Math.max(0, limite - conservados.filter((p) => p.estado !== "rechazado").length);
      const aceptados = nuevos.slice(0, multiple ? libres : 1);
      nuevos.slice(aceptados.length).forEach((n) => n.vista && URL.revokeObjectURL(n.vista));
      if (nuevos.length > aceptados.length) setAviso(t("demasiados", { maximo: limite }));
      const siguiente = [...conservados, ...aceptados];
      itemsRef.current = siguiente;
      setItems(siguiente);
      aceptados.filter((n) => n.estado === "subiendo").forEach((n) => void subir(n));
    },
    [extensiones, limite, maxMb, multiple, reducirImagenes, soltarItem, subir, t, tipo],
  );

  const quitar = (item: Item) => {
    soltarItem(item);
    const siguiente = itemsRef.current.filter((i) => i.id !== item.id);
    itemsRef.current = siguiente;
    setItems(siguiente);
  };

  const listos = items.filter((i) => i.estado === "listo" && i.ref);
  const subiendo = items.some((i) => i.estado === "subiendo");

  // Lo que sube no se pierde al cerrar el panel: al desmontar se cancela y se liberan las vistas previas.
  useEffect(() => {
    const mapa = peticiones.current;
    const lista = itemsRef;
    return () => {
      mapa.forEach((x) => x.abort());
      lista.current.forEach((i) => i.vista && URL.revokeObjectURL(i.vista));
    };
  }, []);

  // El navegador permite abrir el selector justo después del gesto que montó el campo (activación transitoria).
  useEffect(() => {
    if (abrirAlMontar) entrada.current?.click();
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    onSubiendoCambio?.(subiendo);
  }, [subiendo, onSubiendoCambio]);

  const firmaListos = listos.map((i) => i.ref!.ruta).join("|");
  useEffect(() => {
    onCambio?.(listos.map((i) => i.ref!));
    // Solo cuando cambia el conjunto de rutas listas, no en cada avance de la barra.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaListos]);

  // El formulario no se envía mientras algo sube, ni sin archivo si es obligatorio: validez nativa del navegador.
  useEffect(() => {
    guardia.current?.setCustomValidity(
      subiendo ? t("esperando") : requerido && listos.length === 0 ? t("requerido") : "",
    );
  }, [subiendo, requerido, listos.length, t]);

  // Un `form.reset()` (p. ej. tras guardar) vacía también el campo.
  useEffect(() => {
    const formulario = zona.current?.closest("form");
    if (!formulario) return;
    const alReiniciar = () => {
      itemsRef.current.forEach((p) => p.vista && URL.revokeObjectURL(p.vista));
      itemsRef.current = [];
      setItems([]);
    };
    formulario.addEventListener("reset", alReiniciar);
    return () => formulario.removeEventListener("reset", alReiniciar);
  }, []);

  const motivoTexto = (item: Item) => {
    switch (item.motivo) {
      case "formato":
        return t("formato", { formatos: permitidas.map((e) => e.toUpperCase()).join(", ") });
      case "grande":
        return t("grande", { maximo: tope });
      case "limite":
        return t("limite");
      case "red":
        return t("red");
      default:
        return t("error");
    }
  };

  const formatoTamano = (bytes: number) =>
    bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  const lleno = !multiple ? false : items.filter((i) => i.estado !== "rechazado").length >= limite;

  return (
    // `data-campo-archivo` y `data-archivo`: de ahí lee la revisión final los nombres (el <input> se vacía al subir).
    <div data-campo-archivo className={cn("space-y-3", className)}>
      {etiqueta && (
        <label htmlFor={idCampo} className="text-label font-medium text-tinta">
          {etiqueta}
          {requerido && <span aria-hidden className="text-tinta-3"> *</span>}
        </label>
      )}

      {/* Toda la zona recibe el arrastre; con teclado o en táctil manda el botón. */}
      {(!lleno || !multiple) && (
        <div
          ref={zona}
          onDragEnter={(e) => {
            if (deshabilitado || !e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            profundidad.current += 1;
            setEncima(true);
          }}
          onDragOver={(e) => {
            if (deshabilitado || !e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }}
          onDragLeave={() => {
            // Contar la profundidad evita el parpadeo al pasar por encima de los hijos de la zona.
            profundidad.current = Math.max(0, profundidad.current - 1);
            if (profundidad.current === 0) setEncima(false);
          }}
          onDrop={(e) => {
            if (deshabilitado) return;
            e.preventDefault();
            profundidad.current = 0;
            setEncima(false);
            if (e.dataTransfer.files.length) agregar(e.dataTransfer.files);
          }}
          onClick={() => !deshabilitado && entrada.current?.click()}
          className={cn(
            "group/zona relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed px-4 py-6 text-center",
            "transition-[border-color,background-color,transform,box-shadow] duration-(--duracion-media) ease-salida",
            encima
              ? "border-marca-500 bg-marca-50 shadow-elevada motion-safe:scale-[1.015]"
              : "border-linea-campo bg-campo hover:border-marca-300 hover:bg-campo-hover",
            deshabilitado && "pointer-events-none opacity-50",
          )}
        >
          <span
            className={cn(
              "flex size-12 items-center justify-center rounded-full transition-transform duration-(--duracion-media) ease-salida",
              encima ? "bg-marca-100 text-marca-700 motion-safe:-translate-y-1 motion-safe:scale-110" : "bg-marca-50 text-marca-600",
            )}
          >
            <CloudUpload aria-hidden className={cn("size-6", encima && "motion-safe:animate-bounce")} />
          </span>
          <span className="text-body font-medium text-tinta">
            {encima ? t("soltar") : (
              <>
                <span className="pointer-coarse:hidden">{multiple ? t("arrastraVarios") : t("arrastra")} </span>
                <span className="text-marca-700 underline-offset-2 group-hover/zona:underline pointer-coarse:inline-block pointer-coarse:first-letter:uppercase">{t("elegir")}</span>
              </>
            )}
          </span>
          <span className="text-meta text-tinta-2">
            {t("ayuda", { formatos: permitidas.map((e) => e.toUpperCase()).join(", "), maximo: tope })}
          </span>
          <input
            ref={entrada}
            id={idCampo}
            aria-label={etiqueta ? undefined : t("elegir")}
            type="file"
            className="sr-only"
            tabIndex={-1}
            multiple={multiple}
            capture={capture}
            accept={permitidas.map((e) => `.${e}`).join(",")}
            disabled={deshabilitado}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              if (e.target.files?.length) agregar(e.target.files);
              // Vaciarlo deja volver a elegir el mismo archivo después de quitarlo.
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="sr-only focus-visible:not-sr-only"
            disabled={deshabilitado}
            onClick={(e) => {
              e.stopPropagation();
              entrada.current?.click();
            }}
          >
            {t("elegir")}
          </Button>
        </div>
      )}

      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              data-archivo={item.estado === "listo" ? item.archivo.name : undefined}
              className={cn(
                "animate-escala-entrada flex items-center gap-3 rounded-control border bg-card p-2.5",
                item.estado === "error" || item.estado === "rechazado" ? "border-status-danger-border" : "border-linea",
              )}
            >
              {item.vista ? (
                // Vista previa local (objeto URL): no pasa por el optimizador de imágenes.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.vista} alt="" className="size-11 shrink-0 rounded-control object-cover" />
              ) : (
                <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-muted text-tinta-2">
                  <IconoArchivo nombre={item.archivo.name} className="size-5" />
                </span>
              )}

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium text-tinta" title={item.archivo.name}>
                    {item.archivo.name}
                  </span>
                  <span className="text-meta shrink-0 text-tinta-3 tabular-nums">
                    {item.estado === "subiendo" ? `${item.progreso}%` : formatoTamano(item.archivo.size)}
                  </span>
                </div>
                {item.estado === "subiendo" && (
                  <Progress value={item.progreso} className="h-1.5" aria-label={t("progreso", { nombre: item.archivo.name })} />
                )}
                {item.estado === "listo" && (
                  <span className="text-meta flex items-center gap-1 text-status-success">
                    <CircleCheck aria-hidden className="animate-escala-entrada size-3.5" />
                    {t("listo")}
                  </span>
                )}
                {(item.estado === "error" || item.estado === "rechazado") && (
                  <span className="text-meta flex items-center gap-1 text-status-danger">
                    <AlertCircle aria-hidden className="size-3.5" />
                    {motivoTexto(item)}
                  </span>
                )}
              </div>

              {item.estado === "error" && (
                <Button type="button" variant="ghost" size="icon" aria-label={t("reintentar", { nombre: item.archivo.name })} onClick={() => void subir(item)}>
                  <RotateCcw className="size-4" />
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={
                  item.estado === "subiendo"
                    ? t("cancelar", { nombre: item.archivo.name })
                    : t("quitar", { nombre: item.archivo.name })
                }
                onClick={() => quitar(item)}
              >
                <X className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {listos.map((i) => (
        <input key={i.id} type="hidden" name={name} value={codificarReferencia(i.ref!)} />
      ))}
      {/* Ancla de la validez nativa: el aviso del navegador sale aquí. */}
      <input
        ref={guardia}
        aria-hidden
        tabIndex={-1}
        className="pointer-events-none absolute size-px opacity-0"
        value={listos.length ? "1" : ""}
        onChange={() => undefined}
      />
      <p aria-live="polite" className="sr-only">
        {aviso}
      </p>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { BotonAccion } from "@/components/configuracion/boton-accion-portada";
import { FormularioAnuncio } from "@/components/configuracion/formulario-anuncio";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowDown, ArrowUp, Eye, EyeOff, Megaphone, Pencil, Plus, Trash2 } from "@/components/ui/icon";
import { alternarAnuncio, eliminarAnuncio, moverAnuncio } from "@/server/landing/acciones";
import type { AnuncioAdmin } from "@/server/landing/consultas";

/**
 * Los anuncios que pasan por encima del fondo de la portada, en dos grupos: los que ve ahora mismo cualquiera que
 * entra y los ocultos. El orden de la lista es el orden en que salen.
 */
export function AnunciosHero({ anuncios }: { anuncios: readonly AnuncioAdmin[] }) {
  const t = useTranslations("announcements");
  const [abierto, setAbierto] = useState<AnuncioAdmin | "nuevo" | null>(null);
  // Cada apertura estrena formulario: sin esto, reabrir enseñaría lo escrito la vez anterior.
  const [vez, setVez] = useState(0);

  const abrir = (cual: AnuncioAdmin | "nuevo") => {
    setVez((v) => v + 1);
    setAbierto(cual);
  };

  const grupos = [
    { clave: "liveNow", lista: anuncios.filter((a) => a.activo) },
    { clave: "hidden", lista: anuncios.filter((a) => !a.activo) },
  ] as const;
  const nuevo = (
    <Button type="button" onClick={() => abrir("nuevo")}>
      <Plus className="size-4" />
      {t("newButton")}
    </Button>
  );

  return (
    <div className="space-y-6">
      {anuncios.length === 0 ? <EmptyState icon={Megaphone} title={t("noSlides")} action={nuevo} /> : <div>{nuevo}</div>}

      {grupos.map(({ clave, lista }) =>
        lista.length === 0 ? null : (
          <section key={clave} className="space-y-3">
            <h2 className="text-section font-semibold text-tinta">
              {t(clave)} · {lista.length}
            </h2>
            <ul className="space-y-3">
              {lista.map((a, i) => (
                <li key={a.id}>
                  <Fila anuncio={a} primero={i === 0} ultimo={i === lista.length - 1} alEditar={() => abrir(a)} />
                </li>
              ))}
            </ul>
          </section>
        ),
      )}

      <FormularioAnuncio key={vez} abierto={abierto !== null} anuncio={abierto === "nuevo" ? null : abierto} alCerrar={() => setAbierto(null)} />
    </div>
  );
}

function Fila({ anuncio, primero, ultimo, alEditar }: { anuncio: AnuncioAdmin; primero: boolean; ultimo: boolean; alEditar: () => void }) {
  const t = useTranslations("announcements");
  const { id, medio } = anuncio;

  return (
    <Card className="flex-row flex-wrap items-center gap-4 p-4">
      <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-control bg-muted text-tinta-3">
        {medio?.tipo === "video" ? (
          <video src={medio.url} muted playsInline preload="metadata" aria-hidden className="size-full object-cover" />
        ) : medio ? (
          // Miniatura de un archivo del bucket público, ya reducido.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={medio.url} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <Megaphone aria-hidden className="size-5" />
        )}
      </div>

      <div className="min-w-0 flex-1 basis-48">
        <p className="font-semibold break-words text-tinta">{anuncio.titulo}</p>
        <div className="mt-1.5">
          <StatusBadge status={anuncio.activo ? "activo" : "inactivo"} label={t(anuncio.activo ? "active" : "inactive")} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {!primero && <BotonAccion accion={moverAnuncio} campos={{ id, direccion: "arriba" }} etiqueta={t("moveUp")} icono={ArrowUp} soloIcono />}
        {!ultimo && <BotonAccion accion={moverAnuncio} campos={{ id, direccion: "abajo" }} etiqueta={t("moveDown")} icono={ArrowDown} soloIcono />}
        <BotonAccion
          accion={alternarAnuncio}
          campos={{ id, activar: anuncio.activo ? "0" : "1" }}
          etiqueta={t(anuncio.activo ? "deactivate" : "activate")}
          icono={anuncio.activo ? EyeOff : Eye}
        />
        <Button type="button" variant="ghost" size="sm" onClick={alEditar}>
          <Pencil className="size-4" />
          {t("edit")}
        </Button>
        <BotonAccion accion={eliminarAnuncio} campos={{ id }} etiqueta={t("remove")} icono={Trash2} confirmacion={t("removeConfirm")} soloIcono destructivo />
      </div>
    </Card>
  );
}

"use client";

import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { AlertCircle, CheckCircle2, Download, Mic, Play, Save, Sparkles, Trash2, Video } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { fechaCorta } from "@/lib/fechas";
import { guardarMinutaReunionAction } from "@/server/reuniones/acciones";
import type { InvitadoDelActa } from "@/server/reuniones/invitados";
import type { FilaAsistencia, FraseReunion, GrabacionReunion } from "@/server/reuniones/sala";
import { abrirGrabacionAction, borrarGrabacionAction, redactarMinutaAction, type ErrorSala } from "@/server/reuniones/sala-acciones";

import type { PersonaReunion, TareaMinuta } from "@/server/reuniones/tareas-minuta";

import { PasarLista } from "./pasar-lista";
import { TareasMinuta } from "./tareas-minuta";

function Seccion({ titulo, accion, children }: { titulo: string; accion?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-3 rounded-card border border-linea bg-card p-4 md:p-5">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        <h2 className="text-section font-semibold text-tinta">{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

const Aviso = ({ children }: { children: React.ReactNode }) => (
  <p role="alert" className="text-label flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
    <AlertCircle className="size-4 shrink-0" />
    {children}
  </p>
);

export function ActaReunion({
  reunionId, dirige, puedeElly, puedeBorrar, agenda, minuta, borrador, filas, invitados, frases, grabaciones, tareas, personas, creaTareas, hoy,
}: {
  reunionId: string;
  dirige: boolean;
  puedeElly: boolean;
  puedeBorrar: boolean;
  agenda: string | null;
  minuta: string | null;
  borrador: string | null;
  filas: FilaAsistencia[];
  /** Entraron por el enlace, sin cuenta: no se les pasa lista. */
  invitados: InvitadoDelActa[];
  frases: FraseReunion[];
  grabaciones: GrabacionReunion[];
  /** Las de la minuta guardada; vacío para quien no dirige. */
  tareas: TareaMinuta[];
  personas: PersonaReunion[];
  creaTareas: boolean;
  hoy: string;
}) {
  const t = useTranslations("actaReunion");
  const router = useRouter();
  const idioma = useLocale() === "en" ? "en" : "es";
  const asistieron = filas.filter((f) => f.asistencia === "asistio").length;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
      <div className="space-y-5">
        <Minuta reunionId={reunionId} dirige={dirige} puedeElly={puedeElly && frases.length > 0} minuta={minuta} borrador={borrador} />
        {tareas.length > 0 && (
          <Seccion titulo={t("tareas.titulo")}>
            <TareasMinuta reunionId={reunionId} tareas={tareas} personas={personas} crea={creaTareas} hoy={hoy} />
          </Seccion>
        )}
        {grabaciones.length > 0 && (
          <Seccion titulo={t("grabaciones")}>
            <ul className="space-y-4">
              {grabaciones.map((g) => (
                <Grabacion key={g.id} reunionId={reunionId} g={g} puedeBorrar={puedeBorrar} />
              ))}
            </ul>
          </Seccion>
        )}
        {frases.length > 0 && (
          <Seccion titulo={t("loQueSeDijo")} accion={<span className="text-label text-tinta-2">{t("caduca", { fecha: fechaCorta(frases[0].caduca, idioma) })}</span>}>
            <div className="max-h-96 space-y-2 overflow-y-auto" tabIndex={0} role="region" aria-label={t("loQueSeDijo")}>
              {frases.map((f) => (
                <p key={f.id} className="text-body text-tinta">
                  <span className="text-meta mr-1.5 font-mono text-tinta-2">{f.hora}</span>
                  <span className="font-semibold">{f.nombre}:</span> {f.texto}
                </p>
              ))}
            </div>
          </Seccion>
        )}
      </div>
      <div className="space-y-5">
        {agenda && (
          <Seccion titulo={t("agenda")}>
            <p className="text-body whitespace-pre-line text-tinta">{agenda}</p>
          </Seccion>
        )}
        {dirige && (
          <Seccion titulo={t("asistencia")} accion={<span className="text-label text-tinta-2">{t("asistieron", { n: asistieron, total: filas.length })}</span>}>
            <PasarLista reunionId={reunionId} filas={filas} alCambiar={() => router.refresh()} compacta />
          </Seccion>
        )}
        {invitados.length > 0 && (
          <Seccion titulo={t("invitados")}>
            <ul className="divide-y divide-linea">
              {invitados.map((i, n) => (
                <li key={n} className="text-body flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-tinta">
                  <span>{i.nombre}</span>
                  <span className="text-label text-tinta-2">{t("invitadoTiempo", { entro: i.entro ?? "", salio: i.salio ?? "", n: i.minutos })}</span>
                </li>
              ))}
            </ul>
          </Seccion>
        )}
      </div>
    </div>
  );
}

function Minuta({ reunionId, dirige, puedeElly, minuta, borrador }: { reunionId: string; dirige: boolean; puedeElly: boolean; minuta: string | null; borrador: string | null }) {
  const t = useTranslations("actaReunion");
  const router = useRouter();
  const [texto, setTexto] = useState(minuta ?? borrador ?? "");
  // Lo que se ve es de Elly mientras nadie lo haya guardado.
  const [deElly, setDeElly] = useState(!minuta && Boolean(borrador));
  const [error, setError] = useState<ErrorSala | null>(null);
  const [guardada, setGuardada] = useState(false);
  const [redactando, redactar] = useTransition();
  const [guardando, guardar] = useTransition();

  if (!dirige) {
    return (
      <Seccion titulo={t("minuta")}>
        <p className="text-body whitespace-pre-line text-tinta">{minuta ?? <span className="text-tinta-2">{t("sinMinuta")}</span>}</p>
      </Seccion>
    );
  }

  return (
    <Seccion
      titulo={t("minuta")}
      accion={
        puedeElly && (
          <Button
            variant="outline"
            size="sm"
            cargando={redactando}
            onClick={() =>
              redactar(async () => {
                const r = await redactarMinutaAction(reunionId).catch(() => ({ error: "error" as const, texto: undefined }));

                setError(r.error ?? null);
                if (!r.texto) return;
                // No se pisa lo escrito: si ya había texto, el borrador va debajo.
                const propuesta = r.texto;

                setTexto((antes) => (antes.trim() && !deElly ? `${antes.trim()}\n\n${propuesta}` : propuesta));
                setDeElly(true);
                setGuardada(false);
              })
            }
          >
            <Sparkles className="size-4" />
            {t("redactarConElly")}
          </Button>
        )
      }
    >
      {deElly && <p className="text-label flex items-center gap-2 rounded-control bg-marca-50 px-3 py-2 text-marca-700"><Sparkles className="size-4 shrink-0" />{t("borradorDeElly")}</p>}
      {error && <Aviso>{t(`errores.${error}`)}</Aviso>}
      <Textarea
        rows={14}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setGuardada(false);
        }}
        aria-label={t("minuta")}
        placeholder={t("escribeMinuta")}
      />
      <p className="text-meta whitespace-pre-line">{t("tareas.comoEscribir")}</p>
      <div className="flex items-center justify-end gap-3">
        {guardada && <span role="status" className="text-label flex items-center gap-1.5 text-tinta-2"><CheckCircle2 className="size-4 text-marca-600" />{t("guardada")}</span>}
        <Button
          disabled={!texto.trim()}
          cargando={guardando}
          onClick={() =>
            guardar(async () => {
              const datos = new FormData();

              datos.set("reunion_id", reunionId);
              datos.set("minuta", texto);
              const r = await guardarMinutaReunionAction({}, datos).catch(() => ({ error: "error_minuta" as const }));

              setError(r.error ? "error" : null);
              if (r.error) return;
              setDeElly(false);
              setGuardada(true);
              router.refresh();
            })
          }
        >
          <Save className="size-4" />
          {t("guardarMinuta")}
        </Button>
      </div>
    </Seccion>
  );
}

/**
 * Una grabación. Se baja por partes desde el almacén privado (enlaces de una hora) y se arma aquí: así se puede
 * adelantar y atrasar, y el video no pasa por el servidor del portal.
 */
function Grabacion({ reunionId, g, puedeBorrar }: { reunionId: string; g: GrabacionReunion; puedeBorrar: boolean }) {
  const t = useTranslations("actaReunion");
  const router = useRouter();
  const idioma = useLocale() === "en" ? "en" : "es";
  const [avance, setAvance] = useState<number | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [borrando, borrar] = useTransition();
  const Icono = g.tipo === "video" ? Video : Mic;

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const abrir = async () => {
    setError(false);
    setAvance(0);
    try {
      const { urls } = await abrirGrabacionAction(reunionId, g.id);

      if (!urls) throw new Error("enlaces");
      const partes: Blob[] = [];

      for (const u of urls) {
        const r = await fetch(u);

        if (!r.ok) throw new Error(String(r.status));
        partes.push(await r.blob());
        setAvance(Math.round((partes.length / urls.length) * 100));
      }
      setUrl(URL.createObjectURL(new Blob(partes, { type: g.mime })));
    } catch (e) {
      console.warn("[acta] grabación", e);
      setError(true);
    } finally {
      setAvance(null);
    }
  };

  return (
    <li className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Icono className="size-5 text-tinta-2" aria-hidden />
        <p className="text-body min-w-0 flex-1 text-tinta">
          <span className="font-medium">{t(`tipo.${g.tipo}`)} · {g.hora}</span>
          <span className="text-meta block text-tinta-2">{t("detalleGrabacion", { minutos: g.minutos, mb: g.mb, nombre: g.grabo })} · {t("caduca", { fecha: fechaCorta(g.caduca, idioma) })}</span>
        </p>
        {!url && (
          <Button variant="outline" size="sm" onClick={() => void abrir()} cargando={avance !== null}>
            <Play className="size-4" />
            {avance !== null ? t("bajando", { n: avance }) : t("reproducir")}
          </Button>
        )}
        {url && (
          <Button asChild variant="outline" size="sm">
            <a href={url} download={`reunion-${g.hora.replace(":", "")}.${g.mime.split("/")[1]}`}>
              <Download className="size-4" />
              {t("descargar")}
            </a>
          </Button>
        )}
        {puedeBorrar && !confirmar && (
          <Button variant="ghost" size="icon-lg" aria-label={t("borrarGrabacion")} onClick={() => setConfirmar(true)}>
            <Trash2 />
          </Button>
        )}
      </div>
      {confirmar && (
        <div className="text-label flex flex-wrap items-center gap-2 rounded-control bg-muted px-3 py-2 text-tinta">
          <span className="flex-1">{t("confirmarBorrar")}</span>
          <Button variant="outline" size="sm" onClick={() => setConfirmar(false)}>{t("conservar")}</Button>
          <Button
            size="sm"
            cargando={borrando}
            className="bg-tinta text-background hover:bg-tinta/90"
            onClick={() =>
              borrar(async () => {
                const r = await borrarGrabacionAction(reunionId, g.id).catch(() => ({ error: "error" as const }));

                setError(Boolean(r.error));
                setConfirmar(false);
                router.refresh();
              })
            }
          >
            {t("borrarGrabacion")}
          </Button>
        </div>
      )}
      {error && <Aviso>{t("errorGrabacion")}</Aviso>}
      {url && (g.tipo === "video" ? <video src={url} controls playsInline className="aspect-video w-full rounded-control bg-tinta" /> : <audio src={url} controls className="w-full" />)}
    </li>
  );
}

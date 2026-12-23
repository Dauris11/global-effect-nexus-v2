"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";

import { AvatarPersona } from "@/components/app/avatar-persona";
import { Button } from "@/components/ui/button";
import { Hand, Mic, MicOff, Send, Video, VideoOff, X } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { FilaAsistencia } from "@/server/reuniones/sala";

import { atenderInvitadoAction } from "@/server/reuniones/sala-acciones";

import { PasarLista } from "../pasar-lista";
import { Dispositivos } from "./previa";
import type { FraseViva, MensajeChat, Sala } from "./use-sala";

export type PestanaPanel = "chat" | "personas" | "notas" | "ajustes";

/** El lateral de la llamada (hoja desde abajo en el móvil). */
export function PanelSala({ pestana, alCerrar, children }: { pestana: PestanaPanel; alCerrar: () => void; children: React.ReactNode }) {
  const t = useTranslations("salaNativa");

  return (
    <aside
      aria-label={t(`panel.${pestana}`)}
      onKeyDown={(e) => e.key === "Escape" && alCerrar()}
      className="flex min-h-0 flex-col border border-linea bg-card max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-50 max-lg:h-[70dvh] max-lg:rounded-t-hoja max-lg:pb-[env(safe-area-inset-bottom)] max-lg:shadow-elevada lg:w-[23rem] lg:shrink-0 lg:rounded-card"
    >
      <div className="flex items-center justify-between border-b border-linea py-2 pr-2 pl-4">
        <h2 className="text-section font-semibold text-tinta">{t(`panel.${pestana}`)}</h2>
        <Button variant="ghost" size="icon-lg" onClick={alCerrar} aria-label={t("cerrarPanel")}>
          <X />
        </Button>
      </div>
      {children}
    </aside>
  );
}

/** Baja solo con lo nuevo, como cualquier chat. */
function useAlFondo(cuantos: number) {
  const fin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fin.current?.scrollIntoView({ block: "nearest" });
  }, [cuantos]);

  return fin;
}

export function Chat({ mensajes, escribir }: { mensajes: MensajeChat[]; escribir: (texto: string) => void }) {
  const t = useTranslations("salaNativa");
  const formato = useFormatter();
  const [texto, setTexto] = useState("");
  const fin = useAlFondo(mensajes.length);

  return (
    <>
      <div role="log" aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {mensajes.length === 0 && <p className="text-body text-tinta-2">{t("chatVacio")}</p>}
        {mensajes.map((m) => (
          <div key={m.id} className={cn("flex flex-col gap-1", m.mio ? "items-end" : "items-start")}>
            <span className="text-meta text-tinta-2">
              {m.mio ? t("tu") : m.nombre} · {formato.dateTime(m.hora, { hour: "numeric", minute: "2-digit" })}
            </span>
            <p className={cn("text-body max-w-[85%] rounded-card px-3 py-2 break-words whitespace-pre-wrap", m.mio ? "bg-marca-50 text-tinta" : "bg-muted text-tinta")}>{m.texto}</p>
          </div>
        ))}
        <div ref={fin} />
      </div>
      <form
        className="flex gap-2 border-t border-linea p-3"
        onSubmit={(e) => {
          e.preventDefault();
          escribir(texto);
          setTexto("");
        }}
      >
        <Input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} aria-label={t("escribeMensaje")} placeholder={t("escribeMensaje")} autoComplete="off" />
        <Button type="submit" size="icon-lg" aria-label={t("enviarMensaje")} disabled={!texto.trim()}>
          <Send />
        </Button>
      </form>
    </>
  );
}

export function Personas({ sala, reunionId, dirige, admite }: { sala: Sala; reunionId: string; dirige: boolean; admite: boolean }) {
  const t = useTranslations("salaNativa");
  const [filas, setFilas] = useState<FilaAsistencia[] | null>(null);
  const manos = sala.personas.filter((p) => p.mano).sort((a, b) => a.mano! - b.mano!);
  const orden = [...manos, ...sala.personas.filter((p) => !p.mano)];

  const leer = useCallback(async () => {
    const r = await fetch(`/api/reuniones/${reunionId}/asistencia`).catch(() => null);

    if (r?.ok) setFilas(((await r.json()) as { filas: FilaAsistencia[] }).filas);
  }, [reunionId]);

  // Primero se le cierra la puerta en el servidor y luego se le avisa: así no puede volver a entrar.
  const sacar = async (clave: string) => {
    const r = await atenderInvitadoAction(reunionId, clave.split(":")[0], false).catch(() => ({ error: "error" as const }));

    if (!r.error) sala.avisarSacado(clave);
  };

  // Al abrirse, cuando entra o sale alguien y cada 30 s (los minutos avanzan).
  useEffect(() => {
    if (!dirige) return;
    const primera = setTimeout(leer, 600);
    const reloj = setInterval(leer, 30_000);

    return () => {
      clearTimeout(primera);
      clearInterval(reloj);
    };
  }, [dirige, leer, sala.personas.length]);

  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
      <ul className="space-y-1">
        {orden.map((p) => (
          <li key={p.clave} className="flex min-h-11 items-center gap-2.5">
            <AvatarPersona nombre={p.nombre} url={null} tamano="sm" />
            <span className="text-body min-w-0 flex-1 truncate text-tinta">
              {p.nombre}
              {p.yo && <span className="text-tinta-2"> ({t("tu")})</span>}
              {p.invitado && !p.yo && <span className="text-tinta-2"> ({t("espera.invitado")})</span>}
            </span>
            {p.mano && <Hand className="size-4 text-mango-700" aria-label={t("manoArriba")} />}
            {p.mic ? <Mic className="size-4 text-tinta-2" aria-label={t("microEncendido")} /> : <MicOff className="size-4 text-tinta-3" aria-label={t("microApagado")} />}
            {p.cam ? <Video className="size-4 text-tinta-2" aria-label={t("camaraEncendida")} /> : <VideoOff className="size-4 text-tinta-3" aria-label={t("camaraApagada")} />}
            {admite && p.invitado && !p.yo && (
              <Button variant="danger" size="sm" onClick={() => sacar(p.clave)}>
                {t("espera.sacar")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {dirige && (
        <>
          {sala.personas.length > 1 && (
            <Button variant="outline" size="sm" onClick={sala.silenciarATodos}>
              <MicOff className="size-4" />
              {t("silenciarATodos")}
            </Button>
          )}
          <section className="space-y-2 border-t border-linea pt-4">
            <h3 className="text-label font-semibold text-tinta">{t("lista.titulo")}</h3>
            {filas && <PasarLista reunionId={reunionId} filas={filas} alCambiar={leer} compacta />}
          </section>
        </>
      )}
    </div>
  );
}

export function NotasVivas({ frases, activas, children }: { frases: FraseViva[]; activas: boolean; children?: React.ReactNode }) {
  const t = useTranslations("salaNativa");
  const fin = useAlFondo(frases.length);

  return (
    <>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {frases.length === 0 && <p className="text-body text-tinta-2">{activas ? t("notas.esperando") : t("notas.apagadas")}</p>}
        {frases.map((f) => (
          <p key={f.id} className="text-body text-tinta">
            <span className="font-semibold">{f.nombre}:</span> {f.texto}
          </p>
        ))}
        <div ref={fin} />
      </div>
      {children && <div className="space-y-2 border-t border-linea p-3">{children}</div>}
    </>
  );
}

export function Ajustes({ sala }: { sala: Sala }) {
  return (
    <div className="p-4 [&>div]:grid-cols-1">
      <Dispositivos sala={sala} />
    </div>
  );
}

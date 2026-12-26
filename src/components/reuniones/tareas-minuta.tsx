"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { AlertCircle, CheckCircle2, ListChecks } from "@/components/ui/icon";
import { useRouter } from "@/i18n/navigation";
import { fechaCorta } from "@/lib/fechas";
import { enviarTareasMinutaAction } from "@/server/reuniones/sala-acciones";
import type { PersonaReunion, TareaMinuta } from "@/server/reuniones/tareas-minuta";

type Eleccion = { personaId: string; fecha: string };

/** Las tareas que salen de la minuta guardada. Elly pone quién y cuándo si se dijo; quien dirige completa y confirma. */
export function TareasMinuta({ reunionId, tareas, personas, crea, hoy }: { reunionId: string; tareas: TareaMinuta[]; personas: PersonaReunion[]; crea: boolean; hoy: string }) {
  const t = useTranslations("actaReunion.tareas");
  const router = useRouter();
  const idioma = useLocale() === "en" ? "en" : "es";
  const [cambios, setCambios] = useState<Record<string, Partial<Eleccion>>>({});
  const [aviso, setAviso] = useState<{ error: boolean; texto: string } | null>(null);
  const [enviando, enviar] = useTransition();
  const de = (x: TareaMinuta): Eleccion => ({ personaId: x.personaId ?? "", fecha: x.fecha ?? "", ...cambios[x.clave] });
  const abiertas = tareas.filter((x) => !x.creada && !x.pedida);
  const listas = abiertas.filter((x) => de(x).personaId);
  const cambiar = (clave: string, c: Partial<Eleccion>) => {
    setCambios((l) => ({ ...l, [clave]: { ...l[clave], ...c } }));
    setAviso(null);
  };

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-linea">
        {tareas.map((x) => {
          const e = de(x);
          const fija = x.creada ?? (x.pedida ? { persona: null, fecha: null } : null);

          return (
            <li key={x.clave} className="space-y-2 py-3 first:pt-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-body min-w-48 flex-1 font-medium text-tinta">{x.que}</p>
                {x.creada && <StatusBadge status={x.creada.estado} />}
                {!x.creada && x.pedida && <StatusBadge status="pendiente" label={t("pedida")} />}
              </div>
              {fija ? (
                x.creada && <p className="text-label text-tinta-2">{[x.creada.persona, x.creada.fecha && fechaCorta(x.creada.fecha, idioma)].filter(Boolean).join(" · ")}</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  <select className="campo w-full" value={e.personaId} disabled={enviando} aria-label={t("responsable", { que: x.que })} onChange={(ev) => cambiar(x.clave, { personaId: ev.target.value })}>
                    <option value="">{t("sinResponsable")}</option>
                    {personas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  </select>
                  <input type="date" className="campo w-full" min={hoy} value={e.fecha} disabled={enviando} aria-label={t("fecha", { que: x.que })} onChange={(ev) => cambiar(x.clave, { fecha: ev.target.value })} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {aviso && (
        <p role={aviso.error ? "alert" : "status"} className={`text-label flex items-center gap-2 rounded-control px-3 py-2 ${aviso.error ? "bg-tinta text-background" : "bg-marca-50 text-marca-700"}`}>
          {aviso.error ? <AlertCircle className="size-4 shrink-0" /> : <CheckCircle2 className="size-4 shrink-0" />}
          {aviso.texto}
        </p>
      )}
      {abiertas.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {listas.length < abiertas.length && <p className="text-meta mr-auto">{t("faltan", { n: abiertas.length - listas.length })}</p>}
          <Button
            disabled={listas.length === 0}
            cargando={enviando}
            onClick={() =>
              enviar(async () => {
                const r = await enviarTareasMinutaAction(reunionId, listas.map((x) => ({ clave: x.clave, personaId: de(x).personaId, fecha: de(x).fecha || null }))).catch(() => ({ error: "error" as const, n: 0 }));

                setAviso(r.error ? { error: true, texto: t(r.error === "sin_coordinacion" ? "sinCoordinacion" : "error") } : { error: false, texto: t(crea ? "creadas" : "enviadas", { n: r.n ?? 0 }) });
                router.refresh();
              })
            }
          >
            <ListChecks className="size-4" />
            {t(crea ? "crear" : "pedir", { n: listas.length })}
          </Button>
        </div>
      )}
    </div>
  );
}

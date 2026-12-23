"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { UserPlus } from "@/components/ui/icon";
import { PREGUNTA_ESPERA_MS, type PersonaEnEspera } from "@/lib/reuniones";
import { atenderInvitadoAction } from "@/server/reuniones/sala-acciones";

/** Quién está esperando a que lo admitan, arriba de la llamada: se tiene que ver sin abrir ningún panel. */
export function EnEspera({ reunionId }: { reunionId: string }) {
  const t = useTranslations("salaNativa.espera");
  const [personas, setPersonas] = useState<PersonaEnEspera[]>([]);
  const [error, setError] = useState(false);

  const leer = useCallback(async () => {
    const r = await fetch(`/api/reuniones/${reunionId}/espera`).catch(() => null);

    if (r?.ok) setPersonas(((await r.json()) as { personas: PersonaEnEspera[] }).personas);
  }, [reunionId]);

  useEffect(() => {
    const primera = setTimeout(leer, 500);
    const reloj = setInterval(leer, PREGUNTA_ESPERA_MS);

    return () => {
      clearTimeout(primera);
      clearInterval(reloj);
    };
  }, [leer]);

  const atender = async (p: PersonaEnEspera, admite: boolean) => {
    const r = await atenderInvitadoAction(reunionId, p.id, admite).catch(() => ({ error: "error" as const }));

    setError(Boolean(r.error));
    await leer();
  };

  if (personas.length === 0) return null;

  return (
    <section aria-label={t("titulo")} role="status" className="max-h-40 shrink-0 divide-y divide-linea overflow-y-auto rounded-card border border-marca-300 bg-card px-4 shadow-card">
      {personas.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
          <UserPlus className="size-5 shrink-0 text-marca-600" aria-hidden />
          <p className="text-body min-w-40 flex-1 text-tinta">{t(p.con_cuenta ? "pideCuenta" : "pideInvitado", { nombre: p.nombre })}</p>
          <div className="flex gap-2 max-sm:w-full max-sm:[&>button]:flex-1">
            <Button size="lg" onClick={() => atender(p, true)}>{t("admitir")}</Button>
            <Button size="lg" variant="outline" onClick={() => atender(p, false)}>{t("rechazar")}</Button>
          </div>
        </div>
      ))}
      {error && <p role="alert" className="text-label py-2 text-status-danger-fg">{t("errorAtender")}</p>}
    </section>
  );
}

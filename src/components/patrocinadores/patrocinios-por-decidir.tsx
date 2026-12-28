"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { HandCoins } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import type { DecisionPatrocinio, PatrocinioPorDecidir } from "@/server/patrocinadores/decisiones";
import { decidirPatrocinioAction } from "@/server/patrocinadores/decisiones-acciones";

/** La lista del dueño: quién salió, por qué, quién lo patrocina y los dos botones. */
export function PatrociniosPorDecidir({ filas, puedeDecidir }: { filas: readonly PatrocinioPorDecidir[]; puedeDecidir: boolean }) {
  const t = useTranslations("patrociniosPorDecidir");
  const router = useRouter();
  const avisar = useToast();
  const [elegido, setElegido] = useState<{ fila: PatrocinioPorDecidir; decision: DecisionPatrocinio } | null>(null);
  const [nota, setNota] = useState("");
  const [enviando, iniciar] = useTransition();

  const abrir = (fila: PatrocinioPorDecidir, decision: DecisionPatrocinio) => {
    setNota("");
    setElegido({ fila, decision });
  };

  const guardar = () =>
    iniciar(async () => {
      if (!elegido) return;
      const datos = new FormData();

      datos.set("beca", elegido.fila.beca);
      datos.set("decision", elegido.decision);
      datos.set("nota", nota);
      const { estado } = await decidirPatrocinioAction({ estado: "inicial" }, datos).catch(() => ({ estado: "error" as const }));

      avisar({
        titulo:
          estado === "ok" || estado === "inicial"
            ? t(elegido.decision === "cerrar" ? "listoCerrar" : "listoMantener", { nombre: elegido.fila.estudiante })
            : t(`errores.${estado}`),
      });
      setElegido(null);
      router.refresh();
    });

  if (filas.length === 0) return <EmptyState readOnly icon={HandCoins} title={t("vacio")} description={t("vacioAyuda")} />;

  return (
    <>
      {!puedeDecidir && <p className="text-body text-tinta-2">{t("soloVer")}</p>}

      <ul className="divide-y divide-linea overflow-hidden rounded-card border border-linea bg-card shadow-card">
        {filas.map((f) => (
          <li key={f.beca} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/estudiantes/expedientes/${f.estudiante_id}`} className="font-semibold text-tinta hover:text-marca-700 hover:underline">
                  {f.estudiante}
                </Link>
                <StatusBadge status={f.situacion} />
                <span className="text-meta">{t("desde", { fecha: f.desde })}</span>
              </div>
              <p className="text-body text-tinta-2">{t("patrocina", { nombre: f.patrocinador })}</p>
              {f.motivo && <p className="text-meta">{f.motivo}</p>}
            </div>

            {puedeDecidir && (
              <div className="flex shrink-0 gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => abrir(f, "cerrar")}>
                  {t("cerrar")}
                </Button>
                <Button type="button" size="sm" onClick={() => abrir(f, "mantener")}>
                  {t("mantener")}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <DialogoConfirmacion
        abierto={elegido !== null}
        alCambiar={(o) => !o && setElegido(null)}
        titulo={elegido ? t(elegido.decision === "cerrar" ? "confirmarCerrar" : "confirmarMantener", { nombre: elegido.fila.estudiante }) : ""}
        mensaje={elegido ? t(elegido.decision === "cerrar" ? "siCierraTexto" : "siMantieneTexto") : ""}
        etiquetaConfirmar={elegido ? t(elegido.decision) : ""}
        etiquetaCancelar={t("cancelar")}
        cargando={enviando}
        alConfirmar={guardar}
      >
        <div className="space-y-1.5">
          <Label htmlFor="patrocinio-nota">{t("nota")}</Label>
          <Textarea id="patrocinio-nota" rows={2} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} />
        </div>
      </DialogoConfirmacion>
    </>
  );
}

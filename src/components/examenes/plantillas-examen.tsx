"use client";

import { useState, useTransition } from "react";
import { AlertCircle, BookmarkPlus, Copy, LayoutTemplate, Save, Trash2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/empty-state";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";
import type { PlantillaResumen } from "@/server/examenes/consultas";
import { borrarPlantillaExamen, guardarPlantillaExamen, usarPlantillaExamen, type ErrorPlantilla } from "@/server/examenes/plantillas";

function Aviso({ error }: { error: ErrorPlantilla | null }) {
  const t = useTranslations("examenes.templates.errors");
  if (!error) return null;
  return (
    <p role="alert" className="text-label flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
      <AlertCircle aria-hidden className="size-4 shrink-0" />
      {t(error)}
    </p>
  );
}

/** «Guardar como plantilla»: copia las preguntas y los ajustes (sin fechas) para repetir el examen en otra clase. */
export function GuardarPlantilla({ asignacionId, tituloSugerido }: { asignacionId: string; tituloSugerido: string }) {
  const t = useTranslations("examenes.templates");
  const avisar = useToast();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [titulo, setTitulo] = useState(tituloSugerido);
  const [error, setError] = useState<ErrorPlantilla | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    iniciar(async () => {
      const r = await guardarPlantillaExamen(asignacionId, titulo);
      if (!r.ok) return setError(r.error);
      avisar({ titulo: t("saved") });
      setAbierto(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button variant="outline" onClick={() => setAbierto(true)}>
        <BookmarkPlus aria-hidden />
        {t("save")}
      </Button>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={guardar} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t("saveTitle")}</DialogTitle>
            </DialogHeader>
            <p className="text-label text-tinta-2">{t("saveNote")}</p>
            <div className="space-y-2">
              <Label htmlFor="pl-titulo">{t("name")}</Label>
              <Input id="pl-titulo" value={titulo} maxLength={160} required onChange={(e) => setTitulo(e.target.value)} />
            </div>
            <Aviso error={error} />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setAbierto(false)}>{t("cancel")}</Button>
              <Button type="submit" cargando={pendiente}>
                <Save aria-hidden />
                {t("saveConfirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * «Usar una plantilla»: lista las plantillas propias y copia la elegida al final del examen. No publica: el
 * docente revisa y guarda los Ajustes, que ya vienen con los de la plantilla.
 */
export function UsarPlantilla({
  asignacionId,
  plantillas,
  variante = "outline",
}: {
  asignacionId: string;
  plantillas: PlantillaResumen[];
  variante?: "outline" | "default";
}) {
  const t = useTranslations("examenes.templates");
  const avisar = useToast();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [usando, setUsando] = useState<string | null>(null);
  const [borrando, setBorrando] = useState<PlantillaResumen | null>(null);
  const [error, setError] = useState<ErrorPlantilla | null>(null);
  const [pendiente, iniciar] = useTransition();

  function usar(p: PlantillaResumen) {
    setError(null);
    setUsando(p.id);
    iniciar(async () => {
      const r = await usarPlantillaExamen(asignacionId, p.id);
      setUsando(null);
      if (!r.ok) return setError(r.error);
      avisar({ titulo: t("used", { n: r.n ?? p.preguntas }) });
      setAbierto(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button variant={variante} onClick={() => setAbierto(true)}>
        <LayoutTemplate aria-hidden />
        {t("use")}
      </Button>
      <Sheet open={abierto} onOpenChange={setAbierto}>
        <SheetContent centrado>
          <div className="flex min-h-0 flex-1 flex-col">
            <header className="border-b border-linea px-6 pt-6 pb-4 pr-16">
              <SheetTitle className="text-section">{t("useTitle")}</SheetTitle>
              <SheetDescription className="text-meta mt-1">{t("useNote")}</SheetDescription>
            </header>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <Aviso error={error} />
              {plantillas.length === 0 ? (
                <EmptyState icon={LayoutTemplate} title={t("emptyTitle")} description={t("emptyNote")} readOnly />
              ) : (
                <ul className="divide-y divide-linea overflow-hidden rounded-card border border-linea">
                  {plantillas.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-body truncate font-medium">{p.titulo}</p>
                        <p className="text-meta tabular-nums">{t("summary", { n: p.preguntas, puntos: p.puntos })}</p>
                      </div>
                      <Button size="sm" onClick={() => usar(p)} cargando={pendiente && usando === p.id} disabled={pendiente}>
                        <Copy aria-hidden />
                        {t("useOne")}
                      </Button>
                      <Button size="icon-sm" variant="ghost" aria-label={t("delete")} onClick={() => setBorrando(p)} disabled={pendiente}>
                        <Trash2 aria-hidden />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <DialogoConfirmacion
        abierto={!!borrando}
        alCambiar={(a) => !a && setBorrando(null)}
        titulo={t("deleteTitle", { titulo: borrando?.titulo ?? "" })}
        mensaje={t("deleteNote")}
        etiquetaConfirmar={t("delete")}
        destructivo
        cargando={pendiente}
        alConfirmar={() => {
          if (!borrando) return;
          iniciar(async () => {
            const r = await borrarPlantillaExamen(borrando.id);
            setBorrando(null);
            if (!r.ok) return setError(r.error);
            router.refresh();
          });
        }}
      />
    </>
  );
}

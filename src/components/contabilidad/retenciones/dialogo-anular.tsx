"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { AvisoError } from "@/components/contabilidad/comun";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Ban } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { anularComprobanteRetencion } from "@/server/contabilidad/retenciones/acciones";

/** El mínimo que vuelve a exigir el servidor. */
const MOTIVO_MINIMO = 5;

/** Anular una constancia con su motivo. La factura queda libre para emitir otra corregida. */
export function DialogoAnularRetencion({ id, secuencia }: { id: string; secuencia: string }) {
  const t = useTranslations("contab.retenciones.anular");
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();

  const anular = () =>
    iniciar(async () => {
      const r = await anularComprobanteRetencion(id, motivo);

      if (!r.ok) return setError(r.error ?? t("error"));
      setAbierto(false);
      router.refresh();
    });

  return (
    <Dialog
      open={abierto}
      onOpenChange={(si) => {
        setAbierto(si);
        setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("botonDe", { secuencia })} title={t("boton")}>
          <Ban />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("titulo", { secuencia })}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            anular();
          }}
        >
          <p className="texto-meta">{t("aviso")}</p>
          <div className="space-y-1.5">
            <Label htmlFor="motivo-anular">{t("motivo")}</Label>
            <Textarea id="motivo-anular" required minLength={MOTIVO_MINIMO} maxLength={500} rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
          {error && <AvisoError>{error}</AvisoError>}
          <DialogFooter>
            <Button type="submit" variant="destructive" cargando={enviando} disabled={motivo.trim().length < MOTIVO_MINIMO}>
              {t("boton")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

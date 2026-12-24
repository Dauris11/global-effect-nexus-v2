"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AccionesFormulario,
  FormularioGuiado,
  PasoFormulario,
} from "@/components/ui/formulario-guiado";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { crearFondo } from "@/server/contabilidad/fondos/acciones";

export function DialogoFondo({ donantes }: { donantes: { id: string; nombre: string }[] }) {
  const t = useTranslations("contab.fondos");
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nombre, setNombre] = useState("");
  const [codigo, setCodigo] = useState("");
  const [tipoRestriccion, setTipoRestriccion] = useState<
    "no_restringido" | "temporalmente_restringido" | "permanentemente_restringido"
  >("no_restringido");
  const [donanteId, setDonanteId] = useState("");
  const [montoOriginal, setMontoOriginal] = useState("");
  const [proposito, setProposito] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setGuardando(true);

    const res = await crearFondo({
      nombre,
      codigo: codigo || undefined,
      tipoRestriccion,
      donanteId: donanteId || undefined,
      montoRestringidoOriginal: montoOriginal ? Number(montoOriginal) : undefined,
      propositoRestringido: proposito || undefined,
    });

    setGuardando(false);
    if (res.ok) {
      setAbierto(false);
      setNombre("");
      setCodigo("");
      setMontoOriginal("");
      setProposito("");
      setDonanteId("");
    } else {
      setError(res.error || "Error");
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 size-4" />
          {t("nuevo")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t("nuevo")}</DialogTitle>
          </DialogHeader>

          {error && (
            <div className="rounded-md border border-linea-fuerte bg-muted p-3 text-sm font-medium text-tinta">
              {error}
            </div>
          )}

          <FormularioGuiado>
            <PasoFormulario titulo={t("pasos.datos")}>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t("nombre")}</Label>
                  <Input aria-label={t("nombre")}
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("codigo")}</Label>
                  <Input
                    aria-label={t("codigo")}
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>{t("tipoRestriccion")}</Label>
                <Select
                  value={tipoRestriccion}
                  onValueChange={(v: "no_restringido" | "temporalmente_restringido" | "permanentemente_restringido") => setTipoRestriccion(v)}
                >
                  <SelectTrigger aria-label={t("tipoRestriccion")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no_restringido">{t("no_restringido")}</SelectItem>
                    <SelectItem value="temporalmente_restringido">{t("temporalmente_restringido")}</SelectItem>
                    <SelectItem value="permanentemente_restringido">{t("permanentemente_restringido")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </PasoFormulario>

            {/* Solo un fondo restringido tiene segundo paso: sin él el
                formulario queda en uno y no ofrece el modo guiado. */}
            {tipoRestriccion !== "no_restringido" && (
              <PasoFormulario titulo={t("pasos.restriccion")}>
                <div className="space-y-1.5">
                  <Label>{t("donante")}</Label>
                  <Select value={donanteId} onValueChange={setDonanteId}>
                    <SelectTrigger aria-label={t("donante")}>
                      <SelectValue placeholder="Seleccione donante patrocinador" />
                    </SelectTrigger>
                    <SelectContent>
                      {donantes.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>{t("montoOriginal")} (RD$)</Label>
                  <Input
                    aria-label={t("montoOriginal")}
                    type="number"
                    step="0.01"
                    value={montoOriginal}
                    onChange={(e) => setMontoOriginal(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>{t("proposito")}</Label>
                  <Textarea aria-label={t("proposito")}
                    rows={2}
                    value={proposito}
                    onChange={(e) => setProposito(e.target.value)}
                  />
                </div>
              </PasoFormulario>
            )}

            <AccionesFormulario>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAbierto(false)}
                >
                  {t("cancelar")}
                </Button>
                <Button type="submit" cargando={guardando}>
                  {guardando ? t("procesando") : t("guardar")}
                </Button>
              </DialogFooter>
            </AccionesFormulario>
          </FormularioGuiado>
        </form>
      </DialogContent>
    </Dialog>
  );
}

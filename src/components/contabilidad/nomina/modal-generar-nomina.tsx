"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Calculator, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { generarNominaAction } from "@/server/contabilidad/nomina/acciones";
import type { TipoNominaDisponible } from "@/server/contabilidad/nomina/consultas";

const MESES = Array.from({ length: 12 }, (_, i) => i + 1);

/**
 * Botón principal "Generar nómina" y modal de parámetros (Etapa #3):
 * solicita obligatoriamente Mes (con su Año) y Tipo de nómina (Normal o Pascual,
 * vinculado a los tipos configurados en Etapa #1).
 */
export function ModalGenerarNomina({
  tiposNomina,
  anioActual,
  mesActual,
  onGenerada,
}: {
  tiposNomina: TipoNominaDisponible[];
  anioActual: number;
  mesActual: number;
  onGenerada: (nominaId: string, codigo: string) => void;
}) {
  const t = useTranslations("contab.nomina");
  const tMeses = useTranslations("contab.presupuesto.meses");

  const tiposActivos = tiposNomina.filter((x) => x.activo);
  const tipoInicial = (tiposActivos[0]?.codigo ?? "") as "normal" | "pascual" | "";

  const [abierto, setAbierto] = useState(false);
  const [mes, setMes] = useState(String(mesActual));
  const [anio, setAnio] = useState(String(anioActual));
  const [tipo, setTipo] = useState<"normal" | "pascual" | "">(tipoInicial);
  const [error, setError] = useState<string | null>(null);
  const [enCurso, iniciar] = useTransition();

  const abrirCambio = (next: boolean) => {
    setAbierto(next);
    if (next) {
      setError(null);
      setMes(String(mesActual));
      setAnio(String(anioActual));
      setTipo((tiposActivos[0]?.codigo ?? "") as "normal" | "pascual" | "");
    }
  };

  const confirmar = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const mesNum = Math.trunc(Number(mes));
    const anioNum = Math.trunc(Number(anio));
    if (!mesNum || mesNum < 1 || mesNum > 12 || !anioNum || anioNum < 2020 || anioNum > 2100) {
      setError(t("generacion.errores.datos_invalidos"));
      return;
    }
    if (tipo !== "normal" && tipo !== "pascual") {
      setError(t("generacion.errores.tipo_requerido"));
      return;
    }

    iniciar(async () => {
      const res = await generarNominaAction({ anio: anioNum, mes: mesNum, tipo });
      if (!res.ok) {
        setError(t(`generacion.errores.${res.error}`));
        return;
      }
      setAbierto(false);
      onGenerada(res.nominaId, res.codigo);
    });
  };

  return (
    <Dialog open={abierto} onOpenChange={abrirCambio}>
      <DialogTrigger asChild>
        <Button type="button">
          <Calculator className="size-4" />
          {t("generacion.botonGenerar")}
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <form onSubmit={confirmar} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t("generacion.modalTitulo")}</DialogTitle>
            <DialogDescription>{t("generacion.modalDescripcion")}</DialogDescription>
          </DialogHeader>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg"
            >
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="gen-nom-mes">{t("generacion.mes")} *</Label>
              <Select value={mes} onValueChange={setMes} required>
                <SelectTrigger id="gen-nom-mes">
                  <SelectValue placeholder={t("generacion.seleccionarMes")} />
                </SelectTrigger>
                <SelectContent>
                  {MESES.map((m) => (
                    <SelectItem key={m} value={String(m)}>
                      {tMeses(String(m))}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gen-nom-anio">{t("anio")} *</Label>
              <Input
                id="gen-nom-anio"
                type="number"
                min={2020}
                max={2100}
                value={anio}
                onChange={(e) => setAnio(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gen-nom-tipo">{t("generacion.tipoNomina")} *</Label>
            <Select
              value={tipo}
              onValueChange={(v) => setTipo(v as "normal" | "pascual")}
              required
            >
              <SelectTrigger id="gen-nom-tipo">
                <SelectValue placeholder={t("generacion.seleccionarTipo")} />
              </SelectTrigger>
              <SelectContent>
                {tiposNomina.map((tn) => (
                  <SelectItem key={tn.codigo} value={tn.codigo} disabled={!tn.activo}>
                    {tn.codigo === "normal"
                      ? t("generacion.tipoNormal")
                      : t("generacion.tipoPascual")}
                    {!tn.activo ? ` (${t("empleadoForm.inactivo")})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {tiposActivos.length === 0 && (
              <p className="text-xs text-status-danger-fg">
                {t("generacion.sinTiposActivos")}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAbierto(false)}
              disabled={enCurso}
            >
              {t("cancelar")}
            </Button>
            <Button
              type="submit"
              disabled={enCurso || tiposActivos.length === 0 || !tipo || !mes}
            >
              {enCurso && <Loader2 className="size-4 animate-spin" />}
              {t("generacion.confirmar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

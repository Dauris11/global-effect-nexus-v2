"use client";

import { useActionState, useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { useTranslations } from "next-intl";

import { EditorLineas, useLineas } from "@/components/contabilidad/asientos/editor-lineas";
import { AvisoError } from "@/components/contabilidad/comun";
import { Button } from "@/components/ui/button";
import {
  AccionesFormulario,
  FormularioGuiado,
  PasoFormulario,
} from "@/components/ui/formulario-guiado";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter } from "@/i18n/navigation";
import {
  crearAsiento,
  type EstadoAccionAsiento,
} from "@/server/contabilidad/asientos/acciones";
import type { CuentaMovimiento } from "@/server/contabilidad/asientos/consultas";

/**
 * Alta de un asiento manual. Usa el editor de partida doble y habilita el
 * botón de guardar con la misma validación en centavos que exige el servidor.
 */

const INICIAL: EstadoAccionAsiento = { estado: "inicial" };

function useError(estado: EstadoAccionAsiento): string | null {
  const t = useTranslations("contab.asientos");
  if (estado.estado === "inicial" || estado.estado === "ok") return null;
  const mensaje = t(`error.${estado.estado}`);
  return estado.linea !== undefined ? `${t("editor.linea", { n: estado.linea + 1 })}: ${mensaje}` : mensaje;
}

export function FormularioAsiento({ cuentas, hoy }: { cuentas: CuentaMovimiento[]; hoy: string }) {
  const t = useTranslations("contab.asientos.formulario");
  const router = useRouter();
  const [estado, enviar, enviando] = useActionState(crearAsiento, INICIAL);
  const lineas = useLineas();
  const [concepto, setConcepto] = useState("");
  const error = useError(estado);

  useEffect(() => {
    if (estado.estado === "ok" && estado.id) router.push(`/contabilidad/asientos/${estado.id}`);
  }, [estado, router]);

  const listo = lineas.resultado.ok && concepto.trim().length >= 3;

  return (
    <form action={enviar} className="space-y-6">
      <input type="hidden" name="lineas" value={lineas.json} />
      <input type="hidden" name="tipo" value="manual" />
      <FormularioGuiado className="space-y-6">
        <PasoFormulario titulo={t("pasos.datos")}>
          <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
            <Campo etiqueta={t("fecha")} id="fecha">
              <Input id="fecha" name="fecha" type="date" required defaultValue={hoy} />
            </Campo>
            <Campo etiqueta={t("concepto")} id="concepto">
              <Input
                id="concepto"
                name="concepto"
                required
                minLength={3}
                maxLength={200}
                value={concepto}
                onChange={(e) => setConcepto(e.target.value)}
              />
            </Campo>
          </div>
        </PasoFormulario>

        <PasoFormulario titulo={t("pasos.lineas")}>
          <EditorLineas cuentas={cuentas} lineas={lineas} />
        </PasoFormulario>

        {error && <AvisoError>{error}</AvisoError>}
        <AccionesFormulario>
          <Acciones enviando={enviando} listo={listo} volver="/contabilidad/asientos" etiqueta={t("guardar")} />
        </AccionesFormulario>
      </FormularioGuiado>
    </form>
  );
}

function Acciones({
  enviando,
  listo,
  volver,
  etiqueta,
}: {
  enviando: boolean;
  listo: boolean;
  volver: string;
  etiqueta: string;
}) {
  const t = useTranslations("contab.asientos.formulario");
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!listo || enviando}>
          {enviando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {etiqueta}
        </Button>
        <Button asChild variant="ghost">
          <Link href={volver}>{t("cancelar")}</Link>
        </Button>
      </div>
    </div>
  );
}

function Campo({
  etiqueta,
  id,
  children,
}: {
  etiqueta: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-sm font-medium">
        {etiqueta}
      </Label>
      {children}
    </div>
  );
}

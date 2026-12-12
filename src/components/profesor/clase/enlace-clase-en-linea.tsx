"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoFormulario } from "@/components/app/campo-formulario";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { BotonUnirseLlamada } from "@/components/reuniones/boton-unirse-llamada";
import { Button } from "@/components/ui/button";
import { Link2, Save } from "@/components/ui/icon";
import { useRouter } from "@/i18n/navigation";
import type { OrigenClase } from "@/lib/clases";
import { enlaceSeguro } from "@/lib/enlaces-llamada";
import { guardarEnlaceClase } from "@/server/profesor/acciones";

/**
 * La clase en línea vista por el docente: entrar (si ya hay enlace) y poner o cambiar el
 * enlace fijo de Meet, Zoom, Teams u otra plataforma. Los estudiantes lo ven en su clase.
 */
export function EnlaceClaseEnLinea({
  origen,
  claseId,
  enlace,
}: {
  origen: OrigenClase;
  claseId: string;
  enlace: string | null;
}) {
  const t = useTranslations("llamadas");
  const router = useRouter();
  const avisar = useToast();
  const [abierto, setAbierto] = useState(false);
  const [valor, setValor] = useState(enlace ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const validar = (texto: string) => (texto && !enlaceSeguro(texto) ? t("enlaceClase.invalido") : null);

  const guardar = (texto: string) => {
    const problema = validar(texto.trim());

    if (problema) {
      setError(problema);

      return;
    }

    const datos = new FormData();

    datos.set("origen", origen);
    datos.set("clase_id", claseId);
    datos.set("enlace", texto.trim());

    iniciar(async () => {
      const res = await guardarEnlaceClase(datos);

      if (res.estado !== "ok") {
        setError(res.estado === "invalido" ? t("enlaceClase.invalido") : t("enlaceClase.error"));

        return;
      }

      setError(null);
      setAbierto(false);
      avisar({ titulo: t("enlaceClase.guardado") });
      router.refresh();
    });
  };

  return (
    <>
      <BotonUnirseLlamada enlace={enlace} clave={`${origen}-${claseId}`} etiqueta={t("unirseClase")} />
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setValor(enlace ?? "");
          setError(null);
          setAbierto(true);
        }}
      >
        <Link2 className="size-4" />
        {enlace ? t("enlaceClase.editar") : t("enlaceClase.agregar")}
      </Button>

      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t("enlaceClase.titulo")}
        description={t("enlaceClase.ayuda")}
        submitLabel={t("enlaceClase.guardar")}
        submitIcon={<Save className="size-4" />}
        pending={pendiente}
        secondaryAction={enlace ? { label: t("enlaceClase.quitar"), onClick: () => guardar("") } : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          guardar(valor);
        }}
      >
        <CampoFormulario
          etiqueta={t("enlaceClase.campo")}
          name="enlace"
          type="url"
          value={valor}
          onChange={setValor}
          placeholder="https://meet.google.com/abc-defg-hij"
          validar={validar}
          maxLength={500}
          requerido
        />
        {error && (
          <p role="alert" className="text-meta text-status-danger-fg">
            {error}
          </p>
        )}
      </SidePanelForm>
    </>
  );
}

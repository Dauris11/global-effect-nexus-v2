"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Mail } from "@/components/ui/icon";
import type { DestinoSoporte } from "@/lib/soporte";

import { FormularioSoporte } from "./formulario-soporte";

export function BotonContacto({ destinos }: { destinos: readonly { clave: DestinoSoporte; nombre: string | null }[] }) {
  const t = useTranslations("soporte");
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAbierto(true)}>
        <Mail aria-hidden />
        {t("contactar")}
      </Button>
      <FormularioSoporte abierto={abierto} alCambiar={setAbierto} destinos={destinos} />
    </>
  );
}

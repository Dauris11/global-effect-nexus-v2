"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Check, Copy } from "@/components/ui/icon";

/**
 * La contraseña temporal, una sola vez.
 *
 * En `font-mono` y con los guiones que trae, para poder dictarla sin equivocarse.
 */
export function Contrasena({
  valor,
  alCerrar,
}: {
  valor: string;
  alCerrar: () => void;
}) {
  const t = useTranslations("staff");
  const [copiada, setCopiada] = useState(false);

  return (
    <div className="space-y-3 rounded-control border border-marca-500/30 bg-marca-500/5 p-4">
      <p className="text-sm font-semibold">{t("passwordTitle")}</p>

      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-control bg-card px-3 py-2 font-mono text-sm font-semibold tracking-wider">
          {valor}
        </code>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            navigator.clipboard?.writeText(valor).then(
              () => setCopiada(true),
              () => setCopiada(false),
            );
          }}
        >
          {copiada ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copiada ? t("copied") : t("copy")}
        </Button>
      </div>

      <Button type="button" size="sm" onClick={alCerrar}>
        {t("done")}
      </Button>
    </div>
  );
}

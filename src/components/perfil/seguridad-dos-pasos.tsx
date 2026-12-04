"use client";

import { useState, useTransition } from "react";
import { KeyRound, Loader2, MonitorX, ShieldCheck } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MetodoSegundoPaso } from "@/lib/segundo-paso";
import {
  cambiarMetodoSegundoPaso,
  olvidarDispositivos,
} from "@/server/auth/acciones-segundo-paso";

/**
 * Mi perfil › Verificación en dos pasos (owner, developer, contabilidad): qué método está activo, cambiarlo
 * (vuelve a configurarlo) y olvidar todos los dispositivos de confianza.
 */
export function SeguridadDosPasos({
  metodo,
}: {
  metodo: MetodoSegundoPaso | null;
}) {
  const t = useTranslations("segundoPaso.perfil");
  const [olvidados, setOlvidados] = useState(false);
  const [pendiente, empezar] = useTransition();

  return (
    <Card className="rounded-card border-linea">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-tinta">
          <ShieldCheck className="size-4 text-marca-500" aria-hidden />
          {t("titulo")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!metodo ? (
          <>
            <p className="text-sm text-tinta-2">{t("inactiva")}</p>
            <Button asChild size="sm">
              <Link href="/verificacion/configurar">
                <ShieldCheck />
                {t("activar")}
              </Link>
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-tinta-2">
              {metodo === "correo" ? t("metodoCorreo") : t("metodoApp")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pendiente}
                onClick={() => empezar(() => cambiarMetodoSegundoPaso())}
              >
                <KeyRound />
                {t("cambiar")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pendiente}
                onClick={() =>
                  empezar(async () => {
                    await olvidarDispositivos();
                    setOlvidados(true);
                  })
                }
              >
                {pendiente ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <MonitorX />
                )}
                {t("olvidar")}
              </Button>
            </div>
            {olvidados && (
              <p role="status" className="text-meta">
                {t("olvidados")}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

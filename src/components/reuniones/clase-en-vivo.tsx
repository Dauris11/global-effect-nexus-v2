"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Video } from "@/components/ui/icon";
import { Link, useRouter } from "@/i18n/navigation";
import type { OrigenClase } from "@/lib/clases";
import { iniciarClaseAction } from "@/server/reuniones/sala-acciones";

/** El docente abre la clase en la sala del portal (o vuelve a ella si ya está abierta). */
export function DarClaseEnLinea({ origen, claseId, enVivo }: { origen: OrigenClase; claseId: string; enVivo: string | null }) {
  const t = useTranslations("llamadas.claseEnVivo");
  const router = useRouter();
  const avisar = useToast();
  const [abriendo, abrir] = useTransition();
  const [abierta, setAbierta] = useState(false);

  if (enVivo) return <EntrarAClase reunionId={enVivo} />;

  return (
    <Button
      type="button"
      cargando={abriendo || abierta}
      onClick={() =>
        abrir(async () => {
          const r = await iniciarClaseAction(origen, claseId).catch(() => ({ error: "error" as const, reunionId: undefined }));

          if (!r.reunionId) return avisar({ titulo: t(`errores.${r.error ?? "error"}`) });
          setAbierta(true);
          router.push(`/calendario/reuniones/sala/${r.reunionId}`);
        })
      }
    >
      <Video className="size-4" />
      {t("dar")}
    </Button>
  );
}

export function EntrarAClase({ reunionId }: { reunionId: string }) {
  const t = useTranslations("llamadas.claseEnVivo");

  return (
    <Button asChild>
      <Link href={`/calendario/reuniones/sala/${reunionId}`}>
        <Video className="size-4" />
        {t("entrar")}
      </Link>
    </Button>
  );
}

"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { MessageSquare, Send } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePathname } from "@/i18n/navigation";
import { LARGO_REPORTE, type DestinoSoporte } from "@/lib/soporte";
import { enviarReporte, type EstadoReporte } from "@/server/soporte/acciones";

/** El mismo formulario desde la barra superior (va al equipo del portal) y desde Ayuda (se elige a quién). */
export function FormularioSoporte({ abierto, alCambiar, destinos }: { abierto: boolean; alCambiar: (abierto: boolean) => void; destinos?: readonly { clave: DestinoSoporte; nombre: string | null }[] }) {
  const t = useTranslations("soporte");
  const avisar = useToast();
  const ruta = usePathname();
  const [estado, enviar, enviando] = useActionState<EstadoReporte, FormData>(async (previo, datos) => {
    const r = await enviarReporte(previo, datos);

    if (r.estado === "ok") {
      alCambiar(false);
      avisar({ titulo: t("enviado") });
    }

    return r;
  }, { estado: "inicial" });
  const tipos = destinos ? (["consulta", "error", "sugerencia"] as const) : (["error", "sugerencia"] as const);

  return (
    <SidePanelForm open={abierto} onOpenChange={alCambiar} title={t(destinos ? "contactar" : "reportar")} icon={MessageSquare} submitLabel={t("enviar")} submitIcon={<Send aria-hidden />} pending={enviando} action={enviar}>
      <input type="hidden" name="pantalla" value={ruta} />
      {destinos && (
        <div className="space-y-1.5">
          <Label htmlFor="soporte-destino">{t("para")}</Label>
          <select id="soporte-destino" name="destino" className="campo w-full">
            {destinos.map((d) => (
              <option key={d.clave} value={d.clave}>{d.nombre ?? t(`destino.${d.clave}`)}</option>
            ))}
          </select>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="soporte-tipo">{t("tipo")}</Label>
        <select id="soporte-tipo" name="tipo" className="campo w-full">
          {tipos.map((x) => (
            <option key={x} value={x}>{t(`tipos.${x}`)}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="soporte-mensaje">{t("mensaje")}</Label>
        <Textarea id="soporte-mensaje" name="mensaje" required minLength={5} maxLength={LARGO_REPORTE} className="min-h-32" placeholder={t("ejemplo")} aria-describedby="soporte-cuidado" />
        <p id="soporte-cuidado" className="text-meta">{t("cuidado")}</p>
      </div>
      {estado.estado !== "inicial" && estado.estado !== "ok" && (
        <p role="alert" className="text-label text-status-danger-fg">{t(`errores.${estado.estado}`)}</p>
      )}
    </SidePanelForm>
  );
}

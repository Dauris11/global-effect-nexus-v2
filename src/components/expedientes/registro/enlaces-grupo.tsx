"use client";

import { useState, useTransition } from "react";
import QRCode from "qrcode";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { MenuMasAcciones } from "@/components/app/menu-mas-acciones";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Copy, Link2, QrCode, RefreshCw, X } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { BLANCO, TINTA } from "@/lib/paleta";
import { abrirEnlace, cerrarEnlace } from "@/server/registro/acciones";
import type { EnlaceGrupo } from "@/server/registro/consultas";

const direccion = (token: string) => `${window.location.origin}/registro/${token}`;

/** Abrir el registro de un grupo: de ahí sale el enlace que se manda por WhatsApp o se enseña como QR. */
export function AbrirRegistro({ grupoActual }: { grupoActual: number }) {
  const t = useTranslations("registroGrupo.equipo");
  const te = useTranslations("estados");
  const avisar = useToast();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<"error" | "grupo_invalido" | null>(null);
  const [guardando, guardar] = useTransition();

  return (
    <>
      <Button type="button" onClick={() => setAbierto(true)}>
        <Link2 aria-hidden />
        {t("abrir")}
      </Button>
      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t("abrirTitulo")}
        icon={Link2}
        submitLabel={t("crearEnlace")}
        pending={guardando}
        onSubmit={(e) => {
          e.preventDefault();
          const datos = new FormData(e.currentTarget);

          guardar(async () => {
            const r = await abrirEnlace(Number(datos.get("grupo")), String(datos.get("situacion"))).catch(() => "error");

            setError(r === "ok" ? null : r === "grupo_invalido" ? r : "error");
            if (r !== "ok") return;
            setAbierto(false);
            avisar({ titulo: t("enlaceListo", { n: String(datos.get("grupo")) }) });
            router.refresh();
          });
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="registro-grupo">{t("grupo")}</Label>
          <Input id="registro-grupo" name="grupo" type="number" min={1} max={999} required defaultValue={grupoActual} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="registro-situacion">{t("situacion")}</Label>
          <select id="registro-situacion" name="situacion" required className="campo w-full" defaultValue="">
            <option value="" disabled>{t("elige")}</option>
            <option value="academia_liderazgo">{te("academia_liderazgo")}</option>
            <option value="activo">{te("activo")}</option>
          </select>
          <p className="text-meta">{t("situacionAyuda")}</p>
        </div>
        {error && <p role="alert" className="text-label rounded-control bg-tinta px-3 py-2 text-background">{t(`errores.${error}`)}</p>}
      </SidePanelForm>
    </>
  );
}

export function EnlacesGrupo({ enlaces }: { enlaces: readonly EnlaceGrupo[] }) {
  const t = useTranslations("registroGrupo.equipo");
  const te = useTranslations("estados");
  const avisar = useToast();
  const router = useRouter();
  const [qr, setQr] = useState<{ grupo: number; imagen: string } | null>(null);
  const [aCambiar, setACambiar] = useState<{ enlace: EnlaceGrupo; que: "cerrar" | "renovar" } | null>(null);
  const [trabajando, trabajar] = useTransition();

  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {enlaces.map((e) => (
          <li key={e.grupo} className="flex items-center gap-2 rounded-card border border-linea bg-card p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-tinta">{t("grupoN", { n: e.grupo })}</p>
              <p className="text-meta">{te(e.situacion)}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                navigator.clipboard.writeText(direccion(e.token)).then(
                  () => avisar({ titulo: t("copiado") }),
                  () => avisar({ titulo: t("noCopiado") }),
                )
              }
            >
              <Copy aria-hidden />
              {t("copiar")}
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={t("verQr", { n: e.grupo })}
              onClick={() => void QRCode.toDataURL(direccion(e.token), { width: 640, margin: 2, color: { dark: TINTA, light: BLANCO } }).then((imagen) => setQr({ grupo: e.grupo, imagen }))}
            >
              <QrCode />
            </Button>
            <MenuMasAcciones
              compacto
              acciones={[
                { etiqueta: t("renovar"), icono: <RefreshCw />, onClick: () => setACambiar({ enlace: e, que: "renovar" }) },
                { etiqueta: t("cerrar"), icono: <X />, peligro: true, onClick: () => setACambiar({ enlace: e, que: "cerrar" }) },
              ]}
            />
          </li>
        ))}
      </ul>

      <Dialog open={qr !== null} onOpenChange={(v) => !v && setQr(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("qrTitulo", { n: qr?.grupo ?? 0 })}</DialogTitle>
          </DialogHeader>
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen generada aquí mismo */}
          {qr && <img src={qr.imagen} alt={t("qrAlt", { n: qr.grupo })} className="mx-auto w-full max-w-80 rounded-control" />}
        </DialogContent>
      </Dialog>

      <DialogoConfirmacion
        abierto={aCambiar !== null}
        alCambiar={(v) => !v && setACambiar(null)}
        titulo={t(aCambiar?.que === "renovar" ? "renovarTitulo" : "cerrarTitulo", { n: aCambiar?.enlace.grupo ?? 0 })}
        mensaje={t(aCambiar?.que === "renovar" ? "renovarMensaje" : "cerrarMensaje")}
        etiquetaConfirmar={t(aCambiar?.que === "renovar" ? "renovar" : "cerrar")}
        destructivo
        cargando={trabajando}
        alConfirmar={() =>
          trabajar(async () => {
            if (!aCambiar) return;
            const { enlace, que } = aCambiar;
            const r = await (que === "renovar" ? abrirEnlace(enlace.grupo, enlace.situacion) : cerrarEnlace(enlace.grupo)).catch(() => "error");

            setACambiar(null);
            avisar({ titulo: r === "ok" ? t(que === "renovar" ? "enlaceListo" : "cerrado", { n: enlace.grupo }) : t("errores.error") });
            router.refresh();
          })
        }
      />
    </>
  );
}

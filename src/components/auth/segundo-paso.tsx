"use client";

import { useActionState, useState, useTransition } from "react";
import { AlertCircle, ArrowLeft, Loader2, Mail, QrCode, ShieldCheck, Smartphone } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ALERTA_RIESGO } from "@/lib/paleta";
import type { MetodoSegundoPaso } from "@/lib/segundo-paso";
import {
  enviarCodigoCorreo,
  prepararTotp,
  verificarCodigoCorreo,
  verificarTotp,
  type EstadoSegundoPaso,
} from "@/server/auth/acciones-segundo-paso";

const INICIAL: EstadoSegundoPaso = { estado: "inicial" };

function Aviso({ estado }: { estado: EstadoSegundoPaso["estado"] }) {
  const t = useTranslations("segundoPaso");
  const texto =
    estado === "codigo_invalido"
      ? t("error.codigo")
      : estado === "espera"
        ? t("error.espera")
        : estado === "demasiados"
          ? t("error.demasiados")
          : estado === "error" || estado === "sin_sesion"
            ? t("error.general")
            : null;

  if (!texto) return null;

  return (
    <p role="alert" className={ALERTA_RIESGO.contenedor}>
      <AlertCircle className={ALERTA_RIESGO.icono} />
      <span className={ALERTA_RIESGO.texto}>{texto}</span>
    </p>
  );
}

/** Campo de 6 dígitos + «Confiar en este dispositivo» + botón. Lo comparten los dos métodos. */
function CampoCodigo({ factorId, enviando }: { factorId?: string; enviando: boolean }) {
  const t = useTranslations("segundoPaso");

  return (
    <>
      {factorId && <input type="hidden" name="factor" value={factorId} />}
      <div className="space-y-1.5">
        <Label htmlFor="codigo">{t("codigo")}</Label>
        <Input
          id="codigo"
          name="codigo"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          autoFocus
          placeholder="000000"
          className="text-center font-mono text-xl tracking-[0.4em]"
        />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-tinta">
        <input type="checkbox" name="confiar" value="1" className="size-4 accent-marca-500" />
        {t("confiar")}
      </label>
      <Button type="submit" className="h-10 w-full pointer-coarse:h-11" disabled={enviando}>
        {enviando ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
        {t("verificar")}
      </Button>
    </>
  );
}

/** El código por correo: primero «Enviarme el código», después el campo. */
function FlujoCorreo() {
  const t = useTranslations("segundoPaso");
  const [envio, enviar, enviandoCorreo] = useActionState(enviarCodigoCorreo, INICIAL);
  const [estado, verificar, verificando] = useActionState(verificarCodigoCorreo, INICIAL);
  const enviado = envio.estado === "enviado" || estado.estado !== "inicial";

  return (
    <div className="space-y-4">
      <form action={enviar}>
        <Button type="submit" variant={enviado ? "outline" : "default"} className="h-10 w-full pointer-coarse:h-11" disabled={enviandoCorreo}>
          {enviandoCorreo ? <Loader2 className="animate-spin" /> : <Mail />}
          {enviado ? t("reenviar") : t("enviarCodigo")}
        </Button>
      </form>
      <Aviso estado={envio.estado} />
      {enviado && (
        <form action={verificar} className="space-y-4">
          <p className="text-meta">{t("revisaCorreo")}</p>
          <CampoCodigo enviando={verificando} />
          <Aviso estado={estado.estado} />
        </form>
      )}
    </div>
  );
}

/** Al entrar: pide el código del método configurado. */
export function VerificarSegundoPaso({ metodo }: { metodo: MetodoSegundoPaso }) {
  const t = useTranslations("segundoPaso");
  const [estado, verificar, verificando] = useActionState(verificarTotp, INICIAL);

  if (metodo === "correo") return <FlujoCorreo />;

  return (
    <form action={verificar} className="space-y-4">
      <p className="text-meta">{t("abreApp")}</p>
      <CampoCodigo enviando={verificando} />
      <Aviso estado={estado.estado} />
    </form>
  );
}

/** Primera vez: elegir método. App → QR (y la clave para teclearla); correo → código. */
export function ConfigurarSegundoPaso() {
  const t = useTranslations("segundoPaso");
  const [eleccion, setEleccion] = useState<MetodoSegundoPaso | null>(null);
  const [totp, setTotp] = useState<{ factorId: string; qr: string; secreto: string } | null>(null);
  const [fallo, setFallo] = useState(false);
  const [preparando, empezar] = useTransition();
  const [estado, verificar, verificando] = useActionState(verificarTotp, INICIAL);

  const elegirApp = () => {
    setEleccion("totp");
    setFallo(false);
    empezar(async () => {
      const r = await prepararTotp();

      if (r.ok) setTotp({ factorId: r.factorId, qr: r.qr, secreto: r.secreto });
      else setFallo(true);
    });
  };

  if (!eleccion) {
    const opcion = "flex w-full items-start gap-3 rounded-card border border-linea bg-card p-4 text-left transition-colors hover:border-marca-500 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

    return (
      <div className="space-y-3">
        <button type="button" onClick={elegirApp} className={opcion}>
          <Smartphone aria-hidden className="mt-0.5 size-5 shrink-0 text-marca-600" />
          <span>
            <b className="block text-body font-semibold text-tinta">{t("metodo.totp")}</b>
            <span className="text-meta">{t("metodo.totpDetalle")}</span>
          </span>
        </button>
        <button type="button" onClick={() => setEleccion("correo")} className={opcion}>
          <Mail aria-hidden className="mt-0.5 size-5 shrink-0 text-marca-600" />
          <span>
            <b className="block text-body font-semibold text-tinta">{t("metodo.correo")}</b>
            <span className="text-meta">{t("metodo.correoDetalle")}</span>
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => {
          setEleccion(null);
          setTotp(null);
        }}
        className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-medium text-tinta-2 hover:text-tinta focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t("otroMetodo")}
      </button>

      {eleccion === "correo" ? (
        <FlujoCorreo />
      ) : preparando || (!totp && !fallo) ? (
        <p className="text-meta flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" />
          {t("preparando")}
        </p>
      ) : fallo || !totp ? (
        <Aviso estado="error" />
      ) : (
        <form action={verificar} className="space-y-4">
          <p className="text-meta flex items-start gap-2">
            <QrCode aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t("escanea")}
          </p>
          {/* El QR lo genera Supabase como SVG en data URL: no sale de este navegador. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL local, no optimizable */}
          <img src={totp.qr} alt={t("qrAlt")} className="mx-auto size-48 rounded-card border border-linea bg-white p-2" />
          <p className="text-meta text-center">
            {t("claveManual")} <code className="font-mono text-tinta select-all">{totp.secreto}</code>
          </p>
          <CampoCodigo factorId={totp.factorId} enviando={verificando} />
          <Aviso estado={estado.estado} />
        </form>
      )}
    </div>
  );
}

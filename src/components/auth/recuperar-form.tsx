"use client";

import { useRef, useState } from "react";
import { Mail } from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { ComprobacionHumana } from "@/components/seguridad/comprobacion-humana";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { solicitarRecuperacionContrasena } from "@/server/auth/acciones";

/**
 * Pide el enlace para crear una contraseña nueva.
 *
 * Responde SIEMPRE lo mismo, exista o no el correo y falle o no el envío (Supabase puede dar
 * 429 o un error de SMTP): cualquier diferencia le diría a un desconocido qué correos están
 * registrados. La única excepción es no tener red, que no depende del correo.
 *
 * Va por el cliente del navegador y no por una Server Action porque con PKCE el verificador
 * del código se guarda en una cookie de ESTE navegador, y `/recuperar/nueva` lo necesita para
 * canjear el enlace.
 */
export function RecuperarForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [correo, setCorreo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [sinRed, setSinRed] = useState(false);
  const [noPersona, setNoPersona] = useState(false);
  const [comprobacion, setComprobacion] = useState("");
  const [intento, setIntento] = useState(0);
  const refCorreo = useRef<HTMLInputElement>(null);

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSinRed(false);
    setNoPersona(false);

    if (!correo.trim()) {
      refCorreo.current?.focus();

      return;
    }

    if (!navigator.onLine) {
      setSinRed(true);
      refCorreo.current?.focus();

      return;
    }

    setEnviando(true);

    try {
      const r = await solicitarRecuperacionContrasena(correo.trim(), locale, comprobacion);

      // Decirlo no revela si el correo existe: se comprueba antes de buscarlo.
      if (!r.ok) {
        setNoPersona(true);
        setIntento((n) => n + 1);
        setEnviando(false);

        return;
      }
    } catch {
      // Se ignora a propósito: ver el comentario del componente.
    }

    setEnviando(false);
    setEnviado(true);
  }

  if (enviado) {
    return (
      <div className="space-y-5">
        <Alert variant="info">
          <p>{t("recover.sent")}</p>
        </Alert>
        <Button asChild variant="secondary" className="h-10 w-full pointer-coarse:h-11">
          <Link href="/login">{t("recover.backToLogin")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void enviar(e)} className="space-y-4" noValidate>
      {sinRed && (
        <Alert variant="danger" className="auth-sacudida">
          <p>{t("offline")}</p>
        </Alert>
      )}

      {noPersona && (
        <Alert variant="danger">
          <p>{t("recover.notHuman")}</p>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="correo-recuperar">{t("emailLabel")}</Label>
        <Input
          ref={refCorreo}
          id="correo-recuperar"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          autoFocus
          value={correo}
          onChange={(e) => setCorreo(e.target.value)}
        />
      </div>

      <ComprobacionHumana alResponder={setComprobacion} intento={intento} />

      <Button type="submit" cargando={enviando} className="h-10 w-full pointer-coarse:h-11">
        <Mail className="size-4" aria-hidden />
        {t("recover.send")}
      </Button>

      <p className="text-center text-body">
        <Link
          href="/login"
          className="relative pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:-inset-y-[13px] pointer-coarse:after:content-[''] rounded-sm font-semibold text-marca-700 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("recover.backToLogin")}
        </Link>
      </p>
    </form>
  );
}

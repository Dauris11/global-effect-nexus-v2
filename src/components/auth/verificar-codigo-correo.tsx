"use client";

import { useState } from "react";
import { KeyRound, Loader2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { crearClienteNavegador } from "@/lib/supabase/client";

type Props = {
  correoInicial?: string;
  modoDirecto?: boolean;
  onVerificado: () => void;
};

/**
 * Verificación manual con el código OTP incluido en los correos de invitación y
 * recuperación. Rescata a usuarios cuyo cliente o filtro corporativo consumió el
 * enlace directo de un solo uso antes de abrirlo.
 */
export function VerificarCodigoCorreo({
  correoInicial = "",
  modoDirecto = false,
  onVerificado,
}: Props) {
  const t = useTranslations("auth.verifyCode");
  const [correo, setCorreo] = useState(correoInicial);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [verificando, setVerificando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const correoLimpio = correo.trim().toLowerCase();
    const codigoLimpio = codigo.trim().replace(/\s+/g, "");

    if (!correoLimpio || !codigoLimpio) {
      setError(t("missingFields"));

      return;
    }

    setVerificando(true);

    const supabase = crearClienteNavegador();
    const { error: fallo } = await supabase.auth.verifyOtp({
      email: correoLimpio,
      token: codigoLimpio,
      type: "recovery",
    });

    if (fallo) {
      setVerificando(false);
      setError(t("invalidCode"));

      return;
    }

    window.history.replaceState(null, "", window.location.pathname);
    onVerificado();
  }

  return (
    <form onSubmit={(e) => void enviar(e)} className="space-y-4" noValidate>
      {modoDirecto ? (
        <Alert variant="info">
          <p className="font-semibold">{t("title")}</p>
          <p className="mt-0.5 text-xs">{t("hint")}</p>
        </Alert>
      ) : (
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-tinta">{t("title")}</h2>
          <p className="text-xs text-tinta-2">{t("hint")}</p>
        </div>
      )}

      {error && (
        <Alert variant="danger" className="auth-sacudida">
          <p>{error}</p>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="otp-email">{t("emailLabel")}</Label>
        <Input
          id="otp-email"
          type="email"
          autoComplete="email"
          required
          value={correo}
          onChange={(e) => setCorreo(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="otp-code">{t("codeLabel")}</Label>
        <Input
          id="otp-code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder={t("codePlaceholder")}
          required
          autoFocus={Boolean(correoInicial)}
          className="text-center font-mono text-base tracking-[0.25em]"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
        />
      </div>

      <Button type="submit" disabled={verificando} className="h-10 w-full pointer-coarse:h-11">
        {verificando ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <KeyRound className="size-4" aria-hidden />
        )}
        {verificando ? t("verifying") : t("submit")}
      </Button>
    </form>
  );
}

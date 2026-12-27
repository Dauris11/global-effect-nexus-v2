"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2, Save } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { VerificarCodigoCorreo } from "@/components/auth/verificar-codigo-correo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cerrarOtrosAccesos } from "@/server/auth/acciones-segundo-paso";

/**
 * Elegir la contraseña la primera vez. El enlace del correo trae la sesión temporal en
 * la dirección (`#access_token=…` o `?code=…`), o bien se verifica con el código OTP
 * cuando se entra desde `?modo=codigo`.
 */
export function EstablecerClave() {
  const t = useTranslations("auth.setPassword");
  const router = useRouter();
  const [listo, setListo] = useState<"cargando" | "si" | "codigo" | "no">("cargando");
  const [correoCodigo, setCorreoCodigo] = useState("");
  const [clave, setClave] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vivo = true;

    async function activar() {
      const supabase = crearClienteNavegador();
      const query = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const codigo = query.get("code");
      const modo = query.get("modo");
      const correoUrl = query.get("email") ?? "";
      const acceso = hash.get("access_token");
      const refresco = hash.get("refresh_token");

      if (codigo) {
        await supabase.auth.exchangeCodeForSession(codigo).catch(() => null);
      } else if (acceso && refresco) {
        await supabase.auth.setSession({ access_token: acceso, refresh_token: refresco }).catch(() => null);
      }

      if (codigo || acceso) {
        // Se borra la dirección: la sesión no debe quedar a la vista ni en el historial.
        window.history.replaceState(null, "", window.location.pathname);
      }

      const { data } = await supabase.auth.getSession();

      if (!vivo) return;

      if (correoUrl) setCorreoCodigo(correoUrl);

      if (data.session) setListo("si");
      else if (modo === "codigo") setListo("codigo");
      else setListo("no");
    }

    void activar();

    return () => {
      vivo = false;
    };
  }, []);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (clave.length < 8) return setError(t("tooShort"));
    if (clave !== repetida) return setError(t("mismatch"));

    setGuardando(true);

    const supabase = crearClienteNavegador();
    const { error: fallo } = await supabase.auth.updateUser({ password: clave });

    if (fallo) {
      setGuardando(false);

      return setError(t("error"));
    }

    // Antes de salir, que después ya no hay sesión con la que saber de quién son los dispositivos.
    await cerrarOtrosAccesos().catch(() => null);
    // Se cierra la sesión temporal: entra con su contraseña nueva, como siempre.
    await supabase.auth.signOut();
    router.push("/login");
  };

  if (listo === "cargando") return <Loader2 className="size-5 animate-spin" aria-label={t("loading")} />;

  if (listo === "codigo") {
    return (
      <VerificarCodigoCorreo
        correoInicial={correoCodigo}
        modoDirecto
        onVerificado={() => setListo("si")}
      />
    );
  }

  if (listo === "no") {
    return (
      <div className="space-y-5">
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>{t("expired")}</span>
        </p>
        <VerificarCodigoCorreo
          correoInicial={correoCodigo}
          onVerificado={() => setListo("si")}
        />
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void guardar(e)} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="clave-nueva">{t("password")}</Label>
        <Input id="clave-nueva" type="password" autoComplete="new-password" required minLength={8} value={clave} onChange={(e) => setClave(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="clave-repetida">{t("repeat")}</Label>
        <Input id="clave-repetida" type="password" autoComplete="new-password" required value={repetida} onChange={(e) => setRepetida(e.target.value)} />
      </div>
      {error && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>{error}</span>
        </p>
      )}
      <Button type="submit" cargando={guardando} className="w-full">
        {guardando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
        {t("save")}
      </Button>
    </form>
  );
}

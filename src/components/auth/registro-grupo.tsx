"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { GoogleLogo } from "@/components/auth/google-logo";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { enviarRegistro, usarOtraCuenta, type EstadoRegistro } from "@/server/registro/acciones";

/** Paso 1: quién eres. Sin `hd`: la mayoría entra con su Gmail personal y no con un correo de la Fundación. */
export function EntrarConGoogle({ token }: { token: string }) {
  const t = useTranslations("registroGrupo");
  const [yendo, setYendo] = useState(false);
  const [fallo, setFallo] = useState(false);

  const entrar = async () => {
    setYendo(true);
    setFallo(false);
    const { crearClienteNavegador } = await import("@/lib/supabase/client");
    const { error } = await crearClienteNavegador().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(`/registro/${token}`)}`, queryParams: { prompt: "select_account" } },
    });

    if (error) {
      setYendo(false);
      setFallo(true);
    }
  };

  return (
    <div className="mt-8 space-y-4">
      {fallo && <Alert variant="danger"><p>{t("errores.error")}</p></Alert>}
      <Button type="button" variant="outline" size="lg" className="w-full" cargando={yendo} onClick={() => void entrar()}>
        <GoogleLogo />
        {t("google")}
      </Button>
    </div>
  );
}

/** Paso 2: nombre completo y cédula. Un fallo no borra lo escrito. */
export function DatosDelRegistro({ token, correo, previo }: { token: string; correo: string; previo: { nombre: string; cedula: string } | null }) {
  const t = useTranslations("registroGrupo");
  const [nombre, setNombre] = useState(previo?.nombre ?? "");
  const [cedula, setCedula] = useState(previo?.cedula ?? "");
  const [estado, enviar, enviando] = useActionState<EstadoRegistro, FormData>(enviarRegistro, { estado: "inicial" });
  const error = estado.estado === "inicial" || estado.estado === "ok" ? null : estado.estado;

  return (
    <form action={enviar} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      {error && <Alert variant="danger" id="error-registro"><p>{t(`errores.${error}`)}</p></Alert>}
      <div className="space-y-1.5">
        <Label htmlFor="registro-nombre">{t("nombre")}</Label>
        <Input id="registro-nombre" name="nombre" autoComplete="name" required maxLength={160} value={nombre} onChange={(e) => setNombre(e.target.value)} aria-invalid={error === "nombre"} aria-describedby={error === "nombre" ? "error-registro" : undefined} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="registro-cedula">{t("cedula")}</Label>
        <Input id="registro-cedula" name="cedula" autoComplete="off" required maxLength={20} value={cedula} onChange={(e) => setCedula(e.target.value)} aria-invalid={error === "cedula"} aria-describedby={error === "cedula" ? "error-registro" : undefined} />
      </div>
      <Button type="submit" size="lg" className="w-full" cargando={enviando}>{t("enviar")}</Button>
      <OtraCuenta token={token} correo={correo} />
    </form>
  );
}

export function OtraCuenta({ token, correo }: { token: string; correo: string }) {
  const t = useTranslations("registroGrupo");
  const [saliendo, salir] = useTransition();

  return (
    <p className="text-meta flex flex-wrap items-center gap-x-1">
      <span className="break-all">{t("entrasteCon", { correo })}</span>
      <button type="button" disabled={saliendo} onClick={() => salir(() => usarOtraCuenta(token))} className="min-h-8 font-semibold text-marca-700 hover:underline pointer-coarse:min-h-11">
        {t("otraCuenta")}
      </button>
    </p>
  );
}

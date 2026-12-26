"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { AppWindow, Eye, EyeOff, ShieldCheck } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { GoogleLogo } from "@/components/auth/google-logo";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { MARCA_APP } from "@/lib/app-escritorio";
import { mailtoSoporte } from "@/lib/contacto-soporte";
import { iniciarSesion, type EstadoLogin, type ErrorLogin } from "@/server/auth/acciones";

/** Errores que además de los del servidor puede mostrar este formulario (Google, enlace de vuelta, sin red). */
export type ErrorFormulario = ErrorLogin | "oauth";

type ErrorMostrado = { clave: ErrorFormulario; intento: number; esperaS?: number };

const CLAVE_CORREO_RECORDADO = "ge_ultimo_correo";

/** localStorage puede faltar o lanzar (ventana privada, datos bloqueados): el formulario funciona igual sin él. */
function leerCorreoRecordado(): string {
  try {
    return window.localStorage.getItem(CLAVE_CORREO_RECORDADO) ?? "";
  } catch {
    return "";
  }
}

/** Con «Confiar en este dispositivo» se recuerda la cuenta; sin la marca, se olvida. */
function recordarCorreo(correo: string, confiar: boolean) {
  try {
    if (confiar && correo) window.localStorage.setItem(CLAVE_CORREO_RECORDADO, correo);
    else window.localStorage.removeItem(CLAVE_CORREO_RECORDADO);
  } catch {
    /* sin almacenamiento: no pasa nada, solo no se recuerda */
  }
}

/** Para Google, que no pasa por la Server Action: la misma preferencia, como cookie del navegador. */
function guardarConfianza(confiar: boolean) {
  document.cookie = `ge-recordar=${confiar ? "1" : "0"}; path=/; max-age=${60 * 60 * 24 * 400}; samesite=lax`;
}

/** Dominio del Workspace de la Fundación: opcional a propósito, no se inventa uno (ver `.env.example`). */
const DOMINIO_GOOGLE = process.env.NEXT_PUBLIC_GOOGLE_HD;

/**
 * Formulario de acceso: Google primero, luego correo y contraseña.
 *
 * Google no puede ir por Server Action porque OAuth necesita una redirección del navegador
 * con su propio `state`; se lanza desde el cliente y vuelve por `/auth/callback`, que canjea
 * el código por sesión y respeta `next`.
 *
 * Los dos formatos de error se funden en uno solo (`mostrado`): el del servidor
 * (`estado.error`) y el local (Google, sin red, el aviso que trae la URL desde el callback).
 * Gana el local mientras exista, y se borra al volver a enviar. Cada aparición sacude el aviso
 * y manda el foco al campo culpable; el atributo `key` por intento reinicia la animación aunque
 * el error se repita.
 *
 * Los inputs son controlados: React 19 reinicia los campos no controlados al terminar la acción
 * de un `<form action>`, y el correo desaparecería justo cuando hay que corregir la contraseña.
 */
export function LoginForm({ destino, errorInicial }: { destino?: string; errorInicial?: ErrorFormulario }) {
  const t = useTranslations("auth");
  const [estado, enviar, enviando] = useActionState<EstadoLogin, FormData>(iniciarSesion, {});
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [mayusActivadas, setMayusActivadas] = useState(false);
  const [yendoAGoogle, setYendoAGoogle] = useState(false);
  const [enNavegador, setEnNavegador] = useState(false);
  const [errorLocal, setErrorLocal] = useState<ErrorMostrado | null>(
    errorInicial ? { clave: errorInicial, intento: 0 } : null,
  );
  const [descartado, setDescartado] = useState<number | null>(null);
  const [confiar, setConfiar] = useState(true);
  /** Cuenta recordada de este dispositivo: entonces solo se pide la contraseña. */
  const [recordado, setRecordado] = useState("");

  const refCorreo = useRef<HTMLInputElement>(null);
  const refClave = useRef<HTMLInputElement>(null);

  const mostrado: ErrorMostrado | null =
    errorLocal ??
    (estado.error && estado.intento !== descartado
      ? { clave: estado.error, intento: estado.intento ?? 0, esperaS: estado.esperaS }
      : null);

  // Correo recordado y foco inicial: en la contraseña si el correo ya viene puesto. Se lee en el
  // cliente porque en el servidor no hay localStorage; el relleno va en una microtarea para no
  // encadenar un render síncrono dentro del efecto.
  useEffect(() => {
    const recordado = leerCorreoRecordado();

    if (recordado) {
      void Promise.resolve().then(() => {
        setCorreo(recordado);
        setRecordado(recordado);
      });
    }
    (recordado ? refClave : refCorreo).current?.focus();
  }, []);

  // Foco en el campo culpable. Credenciales: la contraseña (se selecciona para reescribir);
  // cuenta/confirmación/conexión: el correo.
  const claveMostrada = mostrado?.clave;
  const intentoMostrado = mostrado?.intento;
  useEffect(() => {
    if (!claveMostrada) return;

    if (claveMostrada === "invalidCredentials") {
      refClave.current?.focus();
      refClave.current?.select();
    } else if (claveMostrada === "required") {
      (correo ? refClave : refCorreo).current?.focus();
    } else {
      refCorreo.current?.focus();
    }
    // Solo cuando aparece un error nuevo: teclear no debe robar el foco otra vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveMostrada, intentoMostrado]);

  function alEnviar(evento: React.FormEvent<HTMLFormElement>) {
    recordarCorreo(correo.trim(), confiar);
    setErrorLocal(null);

    // Sin red el envío fallaría con una excepción de la Server Action, no con un mensaje: se atrapa antes.
    if (!navigator.onLine) {
      evento.preventDefault();
      setErrorLocal({ clave: "offline", intento: Date.now() });
    }
  }

  async function entrarConGoogle() {
    setErrorLocal(null);

    if (!navigator.onLine) {
      setErrorLocal({ clave: "offline", intento: Date.now() });

      return;
    }

    setYendoAGoogle(true);
    guardarConfianza(confiar);

    // supabase-js (~57 KB gz) solo hace falta para este botón: se carga al pulsarlo y no en cada visita al
    // login (medición del 20 dic 2026; el usuario y la contraseña van por una acción de servidor).
    const { crearClienteNavegador } = await import("@/lib/supabase/client");
    const supabase = crearClienteNavegador();
    const siguiente = destino ? `?next=${encodeURIComponent(destino)}` : "";
    const consulta: Record<string, string> = {};

    // `hd` solo orienta el selector de cuentas de Google; el acceso lo manda la tabla `usuario`.
    if (DOMINIO_GOOGLE) consulta.hd = DOMINIO_GOOGLE;
    if (correo.includes("@")) consulta.login_hint = correo.trim();

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback${siguiente}`, queryParams: consulta },
    });

    if (error) {
      setErrorLocal({ clave: "oauth", intento: Date.now() });
      setYendoAGoogle(false);
    } else if (navigator.userAgent.includes(MARCA_APP)) {
      // En la app de escritorio Google se abre en el navegador y esta pantalla se queda: hay que decir dónde seguir.
      setYendoAGoogle(false);
      setEnNavegador(true);
    }
  }

  const invalidaClave = mostrado?.clave === "invalidCredentials";
  const invalidaCorreo = mostrado ? ["notRegistered", "inactive", "suspended", "unconfirmed"].includes(mostrado.clave) : false;

  if (enNavegador) {
    return (
      <div role="status" className="flex flex-col items-center gap-5 py-6 text-center">
        <span className="auth-espera flex size-16 items-center justify-center rounded-full bg-marca-50 text-marca-700">
          <AppWindow aria-hidden className="size-6" />
        </span>
        <div>
          <p className="text-section font-semibold text-tinta">{t("sigueEnNavegador")}</p>
          <p className="mt-1 text-body text-tinta-2">{t("volveras")}</p>
        </div>
        <div className="flex w-full flex-col gap-2">
          <Button type="button" variant="secondary" className="w-full" onClick={entrarConGoogle} cargando={yendoAGoogle}>
            {t("abrirOtraVez")}
          </Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => setEnNavegador(false)}>
            {t("cancelar")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5 in-data-app:space-y-3">
      <Button
        type="button"
        variant="secondary"
        className="h-10 w-full pointer-coarse:h-11"
        onClick={entrarConGoogle}
        cargando={yendoAGoogle}
        disabled={enviando}
      >
        <GoogleLogo className="size-[18px]" />
        {t("continueWithGoogle")}
      </Button>

      <div className="flex items-center gap-3" aria-hidden>
        <span className="h-px flex-1 bg-linea" />
        <span className="text-meta text-tinta-3">{t("orEmail")}</span>
        <span className="h-px flex-1 bg-linea" />
      </div>

      <form action={enviar} onSubmit={alEnviar} className="space-y-4 in-data-app:space-y-3" noValidate>
        <input type="hidden" name="next" value={destino ?? ""} />
        <input type="hidden" name="recordar" value={confiar ? "1" : "0"} />

        {mostrado && (
          <Alert key={mostrado.intento} id="error-login" variant="danger" className="auth-sacudida">
            <p>{t(mostrado.clave)}</p>
            {mostrado.clave === "tooManyAttempts" && mostrado.esperaS ? (
              <CuentaAtras
                key={mostrado.intento}
                inicio={mostrado.esperaS}
                alTerminar={() => (errorLocal ? setErrorLocal(null) : setDescartado(estado.intento ?? null))}
              />
            ) : null}
            {(mostrado.clave === "notRegistered" || mostrado.clave === "unconfirmed") && (
              <Button asChild variant="secondary" size="sm" className="mt-2.5">
                {/* Sin acción de servidor segura para reenviar invitaciones: el botón lleva al correo de soporte. */}
                <a href={mailtoSoporte(t("supportSubject"))}>
                  {mostrado.clave === "notRegistered" ? t("writeSupport") : t("resendInvite")}
                </a>
              </Button>
            )}
          </Alert>
        )}

        {recordado ? (
          // Cuenta recordada: una tarjeta en vez del campo, y el correo viaja oculto.
          <div className="flex items-center gap-3 rounded-card border border-linea bg-card p-3">
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-marca-50 text-body font-semibold text-marca-700 uppercase">
              {recordado.charAt(0)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-label text-tinta-2">{t("continueAs")}</p>
              <p className="truncate text-body font-semibold text-tinta">{recordado}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRecordado("");
                setCorreo("");
                recordarCorreo("", false);
                window.setTimeout(() => refCorreo.current?.focus(), 0);
              }}
              className="h-11 shrink-0 rounded-control px-2 text-label font-semibold text-marca-700 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {t("otherAccount")}
            </button>
            <input type="hidden" name="email" value={correo} />
          </div>
        ) : (
        <div className="space-y-1.5">
          <Label htmlFor="email">{t("emailLabel")}</Label>
          <Input
            ref={refCorreo}
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={correo}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            className="text-base"
            onChange={(e) => setCorreo(e.target.value)}
            aria-invalid={invalidaCorreo || undefined}
            aria-describedby={invalidaCorreo ? "error-login" : undefined}
          />
        </div>
        )}

        <div className="space-y-1.5">
          {/* En táctil la fila crece a 44 px por el enlace; todo se pega abajo para que la etiqueta siga junto a su
              campo, como la del correo, y el alto extra quede arriba. */}
          <div className="flex items-baseline justify-between gap-3 pointer-coarse:items-end">
            <Label htmlFor="password">{t("password")}</Label>
            <Link
              href="/recuperar"
              className="inline-flex items-center rounded-sm text-label font-semibold text-marca-700 underline-offset-4 hover:underline pointer-coarse:min-h-11 pointer-coarse:items-end focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {t("forgot")}
            </Link>
          </div>
          <div className="relative">
            <Input
              ref={refClave}
              id="password"
              name="password"
              type={verClave ? "text" : "password"}
              autoComplete="current-password"
              required
              className="pr-12 text-base"
              enterKeyHint="go"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              onKeyDown={(e) => setMayusActivadas(e.getModifierState("CapsLock"))}
              onKeyUp={(e) => setMayusActivadas(e.getModifierState("CapsLock"))}
              onBlur={() => setMayusActivadas(false)}
              aria-invalid={invalidaClave || undefined}
              aria-describedby={invalidaClave ? "error-login" : undefined}
            />
            <button
              type="button"
              onClick={() => setVerClave((valor) => !valor)}
              aria-pressed={verClave}
              aria-label={t("showPassword")}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-full text-tinta-2 transition-colors hover:text-tinta focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {verClave ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            </button>
          </div>
          {mayusActivadas && (
            <p role="status" className="text-meta font-medium text-tinta-2">
              {t("capsLock")}
            </p>
          )}
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control">
          <input
            type="checkbox"
            checked={confiar}
            onChange={(e) => setConfiar(e.target.checked)}
            className="size-5 shrink-0 accent-marca-500"
          />
          <span className="flex-1 text-body text-tinta">{t("trustDevice")}</span>
          <ShieldCheck aria-hidden className="size-4 text-tinta-3" />
        </label>

        <Button type="submit" cargando={enviando} disabled={yendoAGoogle} className="h-10 w-full pointer-coarse:h-11">
          {t("signIn")}
        </Button>
      </form>

      {/* Enlace suelto: en táctil un ::after invisible le da 44 px de toque sin crecer ni empujar nada (hay
          aire de sobra arriba y abajo). Entre dos campos no cabe: ahí se agranda la fila («¿La olvidaste?»). */}
      <p className="pt-1 text-center text-body text-tinta-2">
        {t("noAccess")}{" "}
        <a
          href={mailtoSoporte(t("accessSubject"))}
          className="relative pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:-inset-y-[13px] pointer-coarse:after:content-[''] rounded-sm font-semibold text-marca-700 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("requestAccess")}
        </a>
      </p>
    </div>
  );
}

/**
 * Cuenta atrás visible del bloqueo por exceso de intentos. Es solo apoyo visual (`aria-hidden`):
 * el texto del aviso ya dice «espera 1 minuto», y un lector de pantalla no debe leer un cambio por segundo.
 */
function CuentaAtras({ inicio, alTerminar }: { inicio: number; alTerminar: () => void }) {
  const t = useTranslations("auth");
  const [resta, setResta] = useState(inicio);

  useEffect(() => {
    if (resta <= 0) {
      alTerminar();

      return;
    }

    const id = window.setTimeout(() => setResta((r) => r - 1), 1000);

    return () => window.clearTimeout(id);
    // `alTerminar` cambia en cada render del padre; solo importa el segundo que corre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resta]);

  return (
    <p aria-hidden className="mt-1 text-meta tabular-nums">
      {t("retryIn", { segundos: resta })}
    </p>
  );
}

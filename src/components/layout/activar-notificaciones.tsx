"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BellRing, X } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { esAppDeEscritorio } from "@/lib/app-escritorio";

type Estado = "cargando" | "no_soportado" | "instalar_ios" | "pedir" | "activo" | "bloqueado";

const CLAVE_POSPUESTO = "notificaciones.pospuesto";

/** La clave VAPID pública en base64url → el `Uint8Array` que pide `subscribe`. */
function claveAplicacion(base64: string): Uint8Array<ArrayBuffer> {
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const crudo = atob((base64 + relleno).replace(/-/g, "+").replace(/_/g, "/"));

  return Uint8Array.from(crudo, (c) => c.charCodeAt(0));
}

function mismaClave(guardada: ArrayBuffer | null, actual: Uint8Array): boolean {
  if (!guardada) return false;
  const a = new Uint8Array(guardada);

  return a.length === actual.length && a.every((b, i) => b === actual[i]);
}

async function suscribir(registro: ServiceWorkerRegistration): Promise<boolean> {
  const publica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  if (!publica) return false;

  const clave = claveAplicacion(publica);
  let actual = await registro.pushManager.getSubscription();

  // Una suscripción hecha con OTRA clave pública (cambiaron las claves VAPID, como el 21 dic 2026) la rechazan Google
  // y Apple para siempre: se da de baja y se crea de nuevo con la clave actual.
  if (actual && !mismaClave(actual.options.applicationServerKey, clave)) {
    await actual.unsubscribe().catch(() => false);
    actual = null;
  }
  const sub = actual ?? (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave }));
  const res = await fetch("/api/push/suscripcion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });

  return res.ok;
}

/**
 * Aviso para activar las notificaciones (solo lo urgente). La Fundación quiere que se ACTIVEN en Android e
 * iPhone, así que el aviso insiste: reaparece al día siguiente si se pospone, y solo desaparece al activarlas.
 * Ningún navegador deja activarlas sin un toque de la persona; y si las bloqueó, solo ella puede
 * desbloquearlas en los ajustes del teléfono (el aviso lo dice).
 *
 * En iPhone solo funcionan con la app añadida a la pantalla de inicio (iOS 16.4+): fuera de ella se explica
 * cómo instalarla.
 */
export function ActivarNotificaciones() {
  const t = useTranslations("notificacionesPush");
  // Solo en Inicio: en cada pantalla ocupaba ~70 px arriba (y en Configuración, con otro ancho).
  const enInicio = /^\/(en\/)?inicio\/?$/.test(usePathname() ?? "");
  const [estado, setEstado] = useState<Estado>("cargando");
  const [pospuesto, setPospuesto] = useState(true);

  useEffect(() => {
    try {
      const hasta = Number(localStorage.getItem(CLAVE_POSPUESTO) ?? 0);

      // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee del navegador al montar
      setPospuesto(hasta > Date.now());
    } catch {
      setPospuesto(false);
    }

    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const instalada = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

    // La app de escritorio avisa por su cuenta (`desktop/main/avisos.mjs`): aquí la suscripción siempre fallaría.
    if (esAppDeEscritorio(navigator.userAgent)) return;

    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setEstado(ios && !instalada ? "instalar_ios" : "no_soportado");
      return;
    }

    navigator.serviceWorker
      .register("/sw.js")
      .then(async (registro) => {
        if (Notification.permission === "granted") {
          await suscribir(registro).catch(() => false);
          setEstado("activo");
        } else {
          setEstado(Notification.permission === "denied" ? "bloqueado" : "pedir");
        }
      })
      .catch(() => setEstado("no_soportado"));
  }, []);

  const activar = async () => {
    const permiso = await Notification.requestPermission();

    if (permiso !== "granted") {
      setEstado(permiso === "denied" ? "bloqueado" : "pedir");
      return;
    }

    const registro = await navigator.serviceWorker.ready;

    setEstado((await suscribir(registro).catch(() => false)) ? "activo" : "pedir");
  };

  const posponer = () => {
    setPospuesto(true);
    try {
      // 30 días: «Ahora no» en serio. Con 24 h volvía a ocupar el alto de cada pantalla al día siguiente.
      localStorage.setItem(CLAVE_POSPUESTO, String(Date.now() + 30 * 24 * 3_600_000));
    } catch {
      // Sin almacenamiento: se oculta solo en esta visita.
    }
  };

  if (!enInicio || pospuesto || (estado !== "pedir" && estado !== "instalar_ios" && estado !== "bloqueado")) return null;

  return (
    <div role="status" className="mb-5 flex items-start gap-3 rounded-card border border-linea bg-card p-3.5 shadow-card print:hidden sm:items-center">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-marca-50 text-marca-700">
        <BellRing aria-hidden className="size-5" />
      </span>
      <p className="text-label min-w-0 flex-1 text-tinta">
        {estado === "instalar_ios" ? t("instalarIos") : estado === "bloqueado" ? t("bloqueadas") : t("pedir")}
      </p>
      {estado === "pedir" && (
        <Button type="button" size="sm" onClick={activar}>
          {t("activar")}
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={posponer}
        aria-label={t("ahoraNo")}
        title={t("ahoraNo")}
        className="text-tinta-3 enabled:hover:bg-muted hover:text-tinta"
      >
        <X className="size-4" />
      </Button>
    </div>
  );
}

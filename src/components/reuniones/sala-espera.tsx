"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { AlertCircle, Loader2, UserPlus, Video } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { PREGUNTA_ESPERA_MS, type EstadoInvitado } from "@/lib/reuniones";

type Estado = EstadoInvitado | "terminada" | null;

/**
 * La antesala del enlace compartido. Sin cuenta: elegir entre entrar con la del portal o dar el nombre. Con cuenta solo
 * hay que pedirlo. Mientras espera, pregunta cada pocos segundos; al admitirlo pasa solo a la sala.
 */
export function SalaEspera({
  token, reunionId, titulo, horario, organizador, nombre: nombreCuenta, estadoInicial,
}: {
  token: string;
  reunionId: string;
  titulo: string;
  horario: string;
  organizador: string;
  /** Con sesión del portal, el nombre de la cuenta; sin ella, `null`. */
  nombre: string | null;
  estadoInicial: EstadoInvitado | null;
}) {
  const t = useTranslations("salaNativa.espera");
  const router = useRouter();
  const conCuenta = nombreCuenta !== null;
  const [estado, setEstado] = useState<Estado>(estadoInicial);
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<"nombre" | "llena" | "muchos" | "error" | null>(null);
  const [enviando, setEnviando] = useState(false);
  const ruta = `/api/reuniones/enlace/${token}`;

  useEffect(() => {
    if (estado !== "espera" && estado !== "admitido") return;
    const preguntar = async () => {
      const r = await fetch(`${ruta}${conCuenta ? "?cuenta=1" : ""}`).catch(() => null);
      const nuevo = r?.ok ? ((await r.json()) as { estado: Estado | "convocado" }).estado : undefined;

      if (nuevo === undefined) return;
      if (nuevo === "convocado") router.replace(`/calendario/reuniones/sala/${reunionId}`);
      // Sin cuenta la sala está en esta misma dirección: el servidor ya la pinta.
      else if (nuevo === "admitido") router.refresh();
      else setEstado(nuevo);
    };
    const reloj = setInterval(() => void preguntar(), PREGUNTA_ESPERA_MS);

    return () => clearInterval(reloj);
  }, [estado, ruta, conCuenta, reunionId, router]);

  const pedir = async () => {
    setEnviando(true);
    setError(null);
    const r = await fetch(ruta, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(conCuenta ? { conCuenta: true } : { nombre }) }).catch(() => null);
    const datos = ((await r?.json().catch(() => null)) ?? { error: "error" }) as { estado?: EstadoInvitado | "convocado"; error?: string };

    setEnviando(false);
    if (datos.estado === "convocado") return router.replace(`/calendario/reuniones/sala/${reunionId}`);
    if (datos.estado) return setEstado(datos.estado);
    if (datos.error === "noEncontrado") return setEstado("terminada");
    setError(datos.error === "nombre" || datos.error === "llena" || datos.error === "muchos" ? datos.error : "error");
  };
  const esperando = estado === "espera" || estado === "admitido";

  return (
    <section className="mx-auto w-full max-w-md space-y-5 rounded-hoja border border-linea bg-card p-6 shadow-card sm:p-8">
      <header className="space-y-1">
        <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-marca-50 text-marca-700">
          <Video className="size-5" aria-hidden />
        </span>
        <h1 className="text-page font-semibold text-balance text-tinta">{titulo}</h1>
        <p className="text-body text-tinta-2">{horario}</p>
        <p className="text-body text-tinta-2">{t("organiza", { nombre: organizador })}</p>
      </header>

      {estado === "terminada" && <p className="text-body text-tinta">{t("yaTermino")}</p>}
      {esperando && (
        <p role="status" className="text-body flex items-center gap-3 rounded-control bg-marca-50 px-4 py-3 text-marca-700">
          <Loader2 className="size-5 shrink-0 animate-spin" aria-hidden />
          {t("esperando")}
        </p>
      )}
      {(estado === "rechazado" || estado === "retirado") && <p role="status" className="text-body text-tinta">{t(estado)}</p>}
      {error && (
        <p role="alert" className="text-label flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
          <AlertCircle className="size-4 shrink-0" />
          {t(`errores.${error}`)}
        </p>
      )}

      {!esperando && estado !== "terminada" && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void pedir();
          }}
        >
          {conCuenta ? (
            <p className="text-body text-tinta">{t("conTuCuenta", { nombre: nombreCuenta })}</p>
          ) : (
            <>
              <Button asChild size="lg" className="w-full">
                <Link href={`/login?next=/calendario/reuniones/entrar/${token}`}>{t("entrarConCuenta")}</Link>
              </Button>
              <p className="text-label flex items-center gap-3 text-tinta-2 before:h-px before:flex-1 before:bg-linea after:h-px after:flex-1 after:bg-linea">{t("oInvitado")}</p>
              <label className="text-label block space-y-1.5 text-tinta">
                <span>{t("tuNombre")}</span>
                <Input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} minLength={2} required autoComplete="name" />
              </label>
            </>
          )}
          <Button type="submit" size="lg" variant={conCuenta ? "default" : "outline"} className="w-full" cargando={enviando}>
            <UserPlus className="size-4" />
            {conCuenta ? t("pedir") : t("pedirInvitado")}
          </Button>
          <p className="text-meta text-tinta-2">{t("nota")}</p>
        </form>
      )}
    </section>
  );
}

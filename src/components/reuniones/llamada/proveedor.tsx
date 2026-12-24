"use client";

import dynamic from "next/dynamic";
import type { AbstractIntlMessages } from "next-intl";
import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ComponentProps } from "react";

import { AlertCircle } from "@/components/ui/icon";
import { usePathname } from "@/i18n/navigation";

import type { SalaNativa } from "../sala-nativa";
import type { FaseSala } from "../sala/use-sala";

/**
 * La llamada vive en el armazón del portal y no en su página: al cambiar de pantalla la página se desmonta, y con ella
 * se cortaba la reunión. La página de la sala solo comprueba el acceso y la REGISTRA aquí (`AbrirSala`).
 */
export type DatosSala = Omit<ComponentProps<typeof SalaNativa>, "mini" | "volver" | "alCambiarFase" | "invitado">;
export type Llamada = {
  sala: DatosSala;
  /** Los textos de la sala, que solo manda su página: el resto del portal no los descarga. */
  mensajes: AbstractIntlMessages;
  /** Dirección de su página: en ella se ve entera, en las demás flota. */
  ruta: string;
};

type Valor = { llamada: Llamada | null; viva: boolean; abrir: (l: Llamada) => void; cerrar: () => void; alCambiarFase: (f: FaseSala) => void };

const Contexto = createContext<Valor | null>(null);

/** Solo se descarga cuando alguien entra a una reunión. */
const Anfitrion = dynamic(() => import("./anfitrion").then((m) => m.AnfitrionLlamada), { ssr: false });

export function ProveedorLlamada({ children }: { children: React.ReactNode }) {
  const [llamada, setLlamada] = useState<Llamada | null>(null);
  const [fase, setFase] = useState<FaseSala>("previa");
  const cerrar = useCallback(() => {
    setLlamada(null);
    setFase("previa");
  }, []);
  const valor = useMemo<Valor>(
    () => ({ llamada, viva: Boolean(llamada) && (fase === "entrando" || fase === "dentro"), abrir: setLlamada, cerrar, alCambiarFase: setFase }),
    [llamada, fase, cerrar],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useLlamada(): Valor {
  const valor = useContext(Contexto);

  if (!valor) throw new Error("useLlamada necesita <ProveedorLlamada> (está en AppShell).");

  return valor;
}

/** Donde se pinta la llamada. Siempre en el mismo sitio del armazón: si cambiara de sitio, React la montaría de nuevo. */
export function LugarDeLlamada() {
  return useLlamada().llamada && <Anfitrion />;
}

/** Lo único que pinta la página de la sala: registra la reunión, o avisa si ya se está en otra. */
export function AbrirSala({ sala, mensajes }: Pick<Llamada, "sala" | "mensajes">) {
  const t = useTranslations("salaNativa");
  const { llamada, viva, abrir } = useLlamada();
  const ruta = usePathname();
  const otra = viva && llamada?.sala.reunionId !== sala.reunionId;

  useEffect(() => {
    if (!otra) abrir({ sala, mensajes, ruta });
  }, [otra, sala, mensajes, ruta, abrir]);

  if (!otra) return null;

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <AlertCircle className="size-6 text-marca-600" aria-hidden />
      <h1 className="text-page font-semibold text-tinta">{t("otra.titulo")}</h1>
      <p className="text-body text-tinta-2">{t("otra.ayuda", { actual: llamada?.sala.titulo ?? "", nueva: sala.titulo })}</p>
    </div>
  );
}

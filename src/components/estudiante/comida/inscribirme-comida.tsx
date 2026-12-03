"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Utensils } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { inscribirmeAComida, type EstadoComida } from "@/server/comida/acciones";

/**
 * Un botón y nada más: el estudiante ya tiene sesión, así que no escribe su nombre.
 *
 * «Ya estaba inscrito» (`duplicado`) se trata como éxito: si se apuntó antes por
 * la puerta pública, lo que quiere saber es que está en la lista.
 */
export function InscribirmeComida({
  inscrito,
  abierto,
  textos,
}: {
  inscrito: boolean;
  abierto: boolean;
  textos: { accion: string; inscrito: string; cerrado: string; fueraDeHora: string; error: string };
}) {
  const [estado, enviar, enviando] = useActionState<EstadoComida, FormData>(inscribirmeAComida, { estado: "inicial" });
  const dentro = inscrito || estado.estado === "ok" || estado.estado === "duplicado";

  if (dentro) {
    return (
      <p role="status" className="text-body flex items-center gap-2 font-semibold text-tinta">
        <CheckCircle2 aria-hidden className="size-5 text-status-success" />
        {textos.inscrito}
      </p>
    );
  }

  const error =
    estado.estado === "fuera_de_hora" ? textos.fueraDeHora : estado.estado === "invalido" ? textos.error : null;

  return (
    <form action={enviar} className="space-y-3">
      {error && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>{error}</span>
        </p>
      )}
      {abierto ? (
        <Button type="submit" size="lg" disabled={enviando} className="w-full sm:w-auto">
          {enviando ? <Loader2 className="animate-spin" /> : <Utensils />}
          {textos.accion}
        </Button>
      ) : (
        <p className="text-label text-tinta-2">{textos.cerrado}</p>
      )}
    </form>
  );
}

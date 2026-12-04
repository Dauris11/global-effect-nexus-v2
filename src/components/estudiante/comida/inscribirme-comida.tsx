"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Clock, Loader2, Utensils, UtensilsCrossed } from "@/components/ui/icon";

import { Button } from "@/components/ui/button";
import type { FaseComedor } from "@/lib/comedor";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { inscribirmeAComida, quitarmeDeComida, type EstadoComida } from "@/server/comida/acciones";
import type { EstadoInscripcion } from "@/server/comida/consultas";

type Textos = {
  inscribirme: string;
  ponermeEnEspera: string;
  avisoEspera: string;
  inscrito: string;
  enEspera: string;
  retirado: string;
  rechazado: string;
  quitarme: string;
  antes: string;
  cerrado: string;
  error: string;
};

/**
 * La comida de hoy del estudiante, según la fase del comedor y su fila:
 *
 *  - abierto: «Inscribirme» (o «No voy a comer hoy» si ya está).
 *  - espera (pasó el cierre): «Ponerme en espera», con el aviso de que no asegura plato; si ya está
 *    inscrito o en espera, puede quitarse.
 *  - antes / cerrado: solo su estado.
 *
 * El estado que llega del servidor manda; la respuesta de la acción solo lo actualiza mientras la
 * página se revalida.
 */
export function InscribirmeComida({
  fase,
  estadoInicial,
  textos,
}: {
  fase: FaseComedor;
  estadoInicial: EstadoInscripcion | null;
  textos: Textos;
}) {
  const [respuestaAlta, alta, dando] = useActionState<EstadoComida, FormData>(inscribirmeAComida, { estado: "inicial" });
  const [respuestaBaja, baja, quitando] = useActionState<EstadoComida, FormData>(quitarmeDeComida, { estado: "inicial" });

  // Lo último que se hizo manda sobre lo que trajo la página.
  const ultimo = [respuestaAlta, respuestaBaja].find((r) => r.estado !== "inicial");
  const estado: EstadoInscripcion | null =
    respuestaBaja.estado === "retirado"
      ? "retirado"
      : respuestaAlta.estado === "ok"
        ? "inscrito"
        : respuestaAlta.estado === "espera"
          ? "espera"
          : estadoInicial;
  const sePuedeTocar = fase === "abierto" || fase === "espera";
  const error =
    ultimo?.estado === "fuera_de_hora" || ultimo?.estado === "invalido" || ultimo?.estado === "no_inscrito" ? textos.error : null;

  const linea = (Icono: typeof CheckCircle2, texto: string, clase = "text-status-success") => (
    <p role="status" className="text-body flex items-start gap-2 font-semibold text-tinta">
      <Icono aria-hidden className={`mt-0.5 size-5 shrink-0 ${clase}`} />
      {texto}
    </p>
  );

  return (
    <div className="space-y-4">
      {estado === "inscrito" && linea(CheckCircle2, textos.inscrito)}
      {estado === "espera" && linea(Clock, textos.enEspera, "text-status-warning")}
      {estado === "retirado" && linea(UtensilsCrossed, textos.retirado, "text-tinta-3")}
      {estado === "rechazado" && linea(AlertCircle, textos.rechazado, "text-status-danger")}

      {error && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>{error}</span>
        </p>
      )}

      {!sePuedeTocar ? (
        !estado && <p className="text-label text-tinta-2">{fase === "antes" ? textos.antes : textos.cerrado}</p>
      ) : estado === "inscrito" || estado === "espera" ? (
        <form action={baja}>
          <Button type="submit" variant="secondary" disabled={quitando} className="w-full sm:w-auto">
            {quitando ? <Loader2 className="animate-spin" /> : <UtensilsCrossed />}
            {textos.quitarme}
          </Button>
        </form>
      ) : (
        <form action={alta} className="space-y-3">
          {fase === "espera" && <p className="text-meta">{textos.avisoEspera}</p>}
          <Button type="submit" size="lg" disabled={dando} className="w-full sm:w-auto">
            {dando ? <Loader2 className="animate-spin" /> : <Utensils />}
            {fase === "espera" ? textos.ponermeEnEspera : textos.inscribirme}
          </Button>
        </form>
      )}
    </div>
  );
}

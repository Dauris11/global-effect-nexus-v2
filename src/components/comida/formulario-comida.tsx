"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Utensils } from "@/components/ui/icon";

import { ComprobacionHumana } from "@/components/seguridad/comprobacion-humana";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ALERTA_RIESGO } from "@/lib/paleta";
import {
  inscribirseAComida,
  type EstadoComida,
} from "@/server/comida/acciones";

/**
 * Formulario de inscripción al almuerzo.
 *
 * Los cuatro resultados posibles llegan como estado desde la Server Action, no
 * como excepción: "ya estás inscrito" y "cerró la inscripción" son respuestas
 * normales del sistema, no errores.
 *
 * Los textos vienen por props para no arrastrar el espacio `comida` al
 * navegador.
 */
export function FormularioComida({
  abierto,
  enEspera = false,
  textos,
}: {
  /** Calculado en el servidor con la hora de la base: admite inscripciones (lista o espera). */
  abierto: boolean;
  /** Pasó el cierre: lo que se envía entra a la lista de espera, sin plato asegurado. */
  enEspera?: boolean;
  textos: {
    ejemploNombre: string;
    espera: string;
    enviarEspera: string;
    avisoEspera: string;
    nombre: string;
    enviar: string;
    ok: string;
    duplicado: string;
    homonimo: string;
    fueraDeHora: string;
    invalido: string;
    noPersona: string;
    cerrado: string;
  };
}) {
  const [estado, enviar, enviando] = useActionState<EstadoComida, FormData>(
    inscribirseAComida,
    { estado: "inicial" },
  );

  if (estado.estado === "ok" || estado.estado === "espera") {
    return (
      <p role="status" className="text-body flex items-start gap-2 font-semibold text-tinta">
        <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-status-success" />
        {estado.estado === "espera" ? textos.espera : textos.ok}
      </p>
    );
  }

  const mensaje =
    estado.estado === "duplicado"
      ? textos.duplicado
      : estado.estado === "homonimo"
        ? textos.homonimo
        : estado.estado === "fuera_de_hora"
          ? textos.fueraDeHora
          : estado.estado === "invalido"
            ? textos.invalido
            : estado.estado === "no_persona"
              ? textos.noPersona
              : null;

  return (
    <form action={enviar} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="nombre">{textos.nombre}</Label>
        <Input
          id="nombre"
          name="nombre"
          required
          minLength={3}
          autoComplete="name"
          placeholder={textos.ejemploNombre}
          disabled={!abierto}
          aria-invalid={(mensaje !== null && estado.estado !== "no_persona") || undefined}
        />
      </div>

      {mensaje && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>{mensaje}</span>
        </p>
      )}

      {enEspera && abierto && <p className="text-meta">{textos.avisoEspera}</p>}

      {abierto && <ComprobacionHumana intento={estado} />}

      <Button type="submit" size="lg" className="w-full" disabled={enviando || !abierto}>
        {enviando ? <Loader2 className="animate-spin" /> : <Utensils />}
        {!abierto ? textos.cerrado : enEspera ? textos.enviarEspera : textos.enviar}
      </Button>
    </form>
  );
}

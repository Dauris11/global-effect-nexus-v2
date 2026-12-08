"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Save, Send } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Interruptor } from "@/components/ui/interruptor";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { MAXIMO_INTENTOS, type CuentaIntento, type Navegacion, type Presentacion, type Revision } from "@/lib/examenes";
import { cn } from "@/lib/utils";
import { guardarConfigExamen, type ErrorExamen } from "@/server/examenes/acciones";
import type { ExamenDocente } from "@/server/examenes/consultas";

const elegido = (si: boolean) => (si ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-fuerte text-tinta hover:bg-muted");

/** Grupo de opciones excluyentes, del tamaño del pulgar. */
function Opciones<T extends string>({ nombre, etiqueta, valor, opciones, onCambio }: {
  nombre: string;
  etiqueta: string;
  valor: T;
  opciones: readonly { valor: T; texto: string }[];
  onCambio: (v: T) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-label mb-2 font-medium">{etiqueta}</legend>
      <input type="hidden" name={nombre} value={valor} />
      <div className="grid gap-2 sm:grid-cols-3">
        {opciones.map((o) => (
          <button key={o.valor} type="button" role="radio" aria-checked={valor === o.valor} onClick={() => onCambio(o.valor)}
            className={cn("text-label flex min-h-11 items-center rounded-control border px-3 text-left font-medium", elegido(valor === o.valor))}>
            {o.texto}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Interruptores({ nombre, etiqueta, activo, onCambio }: { nombre: string; etiqueta: string; activo: boolean; onCambio: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-4">
      <span className="text-body">{etiqueta}</span>
      <input type="hidden" name={nombre} value={String(activo)} />
      <Interruptor activo={activo} onCambio={onCambio} etiqueta={etiqueta} />
    </label>
  );
}

/** Cómo se toma el examen. La primera vez que se guarda lo publica y avisa a los estudiantes. */
export function AjustesExamen({ examen }: { examen: ExamenDocente }) {
  const t = useTranslations("examenes.settings");
  const te = useTranslations("examenes.errors");
  const router = useRouter();
  const avisar = useToast();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<ErrorExamen | null>(null);
  const c = examen.config;

  const [intentos, setIntentos] = useState(String(c.intentosMax));
  const [cuenta, setCuenta] = useState<CuentaIntento>(c.cuentaIntento);
  const [navegacion, setNavegacion] = useState<Navegacion>(c.navegacion);
  const [presentacion, setPresentacion] = useState<Presentacion>(c.presentacion);
  const [revision, setRevision] = useState<Revision>(c.revision);
  const [mostrarNota, setMostrarNota] = useState(c.mostrarNota);
  const [mostrarRespuestas, setMostrarRespuestas] = useState(c.mostrarRespuestas);
  const [barajarPreguntas, setBarajarPreguntas] = useState(c.barajarPreguntas);
  const [barajarOpciones, setBarajarOpciones] = useState(c.barajarOpciones);

  function guardar(datos: FormData) {
    setError(null);
    iniciar(async () => {
      const r = await guardarConfigExamen(examen.id, datos);
      if (!r.ok) return setError(r.error);
      avisar({ titulo: examen.listo ? t("saved") : t("published") });
      router.refresh();
    });
  }

  return (
    <form action={guardar} className="max-w-2xl space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="ex-abre">{t("opens")}</Label>
          <Input id="ex-abre" name="abre" type="datetime-local" defaultValue={c.abreLocal} />
          <p className="text-meta">{t("opensHint")}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="ex-cierra">{t("closes")}</Label>
          <Input id="ex-cierra" name="cierra" type="datetime-local" defaultValue={examen.cierraLocal} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ex-duracion">{t("duration")}</Label>
          <Input id="ex-duracion" name="duracion" type="number" inputMode="numeric" min={1} max={600} defaultValue={c.duracionMin ?? ""} placeholder={t("durationNone")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ex-intentos">{t("attempts")}</Label>
          <Input id="ex-intentos" name="intentos_max" type="number" inputMode="numeric" min={1} max={MAXIMO_INTENTOS} value={intentos} onChange={(e) => setIntentos(e.target.value)} />
        </div>
      </div>

      {Number(intentos) > 1 ? (
        <Opciones nombre="cuenta_intento" etiqueta={t("counts")} valor={cuenta} onCambio={setCuenta}
          opciones={[{ valor: "mejor", texto: t("countsBest") }, { valor: "ultimo", texto: t("countsLast") }]} />
      ) : (
        <input type="hidden" name="cuenta_intento" value={cuenta} />
      )}

      <Opciones nombre="navegacion" etiqueta={t("navigation")} valor={navegacion} onCambio={setNavegacion}
        opciones={[{ valor: "libre", texto: t("navFree") }, { valor: "secuencial", texto: t("navForward") }]} />

      {/* «Solo hacia adelante» obliga al paso a paso: con todas a la vista no habría «adelante». */}
      {navegacion === "libre" ? (
        <Opciones nombre="presentacion" etiqueta={t("layout")} valor={presentacion} onCambio={setPresentacion}
          opciones={[{ valor: "una", texto: t("layoutOne") }, { valor: "todas", texto: t("layoutAll") }]} />
      ) : (
        <>
          <input type="hidden" name="presentacion" value="una" />
          <p className="text-meta">{t("layoutForced")}</p>
        </>
      )}

      <Opciones nombre="revision" etiqueta={t("review")} valor={revision} onCambio={setRevision}
        opciones={[
          { valor: "al_entregar", texto: t("reviewSubmit") },
          { valor: "al_cerrar", texto: t("reviewClose") },
          { valor: "nunca", texto: t("reviewNever") },
        ]} />

      <div className="divide-y divide-linea rounded-card border border-linea px-4">
        <Interruptores nombre="mostrar_nota" etiqueta={t("showScore")} activo={mostrarNota} onCambio={setMostrarNota} />
        <Interruptores nombre="mostrar_respuestas" etiqueta={t("showAnswers")} activo={mostrarRespuestas} onCambio={setMostrarRespuestas} />
        <Interruptores nombre="barajar_preguntas" etiqueta={t("shuffleQuestions")} activo={barajarPreguntas} onCambio={setBarajarPreguntas} />
        <Interruptores nombre="barajar_opciones" etiqueta={t("shuffleOptions")} activo={barajarOpciones} onCambio={setBarajarOpciones} />
      </div>

      {error && (
        <p role="alert" className="text-label flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
          <AlertCircle aria-hidden className="size-4 shrink-0" />
          {te(error)}
        </p>
      )}

      <Button type="submit" cargando={pendiente}>
        {examen.listo ? <Save aria-hidden /> : <Send aria-hidden />}
        {examen.listo ? t("save") : t("publish")}
      </Button>
    </form>
  );
}

"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Check, Plus, Save, X } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { SelectorTipo } from "@/components/examenes/selector-tipo";
import { Button } from "@/components/ui/button";
import { EditorMarkdown } from "@/components/ui/editor-markdown";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fraseConHuecos, MAXIMO_OPCIONES, parsearFrase, type Pregunta, type TipoPregunta } from "@/lib/examenes";
import { GRUPOS_FORMATO, GRUPOS_POR_DEFECTO, type GrupoFormato } from "@/lib/tareas-entrega";
import { cn } from "@/lib/utils";
import { guardarPreguntaExamen, type ErrorExamen, type PreguntaEntrada } from "@/server/examenes/acciones";

type Opcion = { id: string; texto: string };

const nuevaOpcion = (lista: Opcion[]): Opcion => {
  let n = lista.length + 1;
  while (lista.some((o) => o.id === `o${n}`)) n++;
  return { id: `o${n}`, texto: "" };
};

const BOTON_ELECCION = "flex min-h-11 items-center gap-2 rounded-control border px-3 text-label font-medium transition-colors";
const elegido = (si: boolean) => (si ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-fuerte text-tinta hover:bg-muted");

/** Los grupos de formato que ya tenía una pregunta de archivo, para volver a marcarlos al editar. */
function gruposDe(formatos: readonly string[] | undefined): GrupoFormato[] {
  if (!formatos?.length) return [...GRUPOS_POR_DEFECTO];
  return (Object.keys(GRUPOS_FORMATO) as GrupoFormato[]).filter((g) => GRUPOS_FORMATO[g].some((f) => formatos.includes(f)));
}

/**
 * Crear o corregir una pregunta. Cada tipo pide solo lo suyo y la respuesta correcta va al lado de la
 * pregunta, no en otra pantalla. Con intentos hechos, el tipo y las opciones quedan fijos (el servidor lo
 * exige igual): se puede corregir la clave y el servidor recalifica.
 *
 * Una pregunta NUEVA se arma en serie: «Guardar y agregar otra» la agrega al examen y deja el panel
 * abierto con la siguiente en blanco (del mismo tipo y con los mismos puntos), hasta que el docente
 * decide terminar. Quien la monta cambia la `key` para vaciar el formulario.
 *
 * Todo va en UN bloque a propósito: `SidePanelForm` reparte en pasos los formularios largos, y cada opción
 * cuenta como un campo. Con cinco opciones las escondía en otro paso, y con ellas «Guardar y agregar otra».
 */
export function EditorPregunta({
  asignacionId,
  pregunta,
  numero: numeroEnExamen,
  tipoInicial = "seleccion_unica",
  puntosIniciales = 1,
  conIntentos,
  abierto,
  onCambio,
  onGuardada,
}: {
  asignacionId: string;
  pregunta: Pregunta | null;
  /** El número que tendrá en el examen (1, 2, 3…). */
  numero: number;
  tipoInicial?: TipoPregunta;
  puntosIniciales?: number;
  conIntentos: boolean;
  abierto: boolean;
  onCambio: (abierto: boolean) => void;
  /** `siguiente`: el docente quiere agregar otra; `tipo` y `puntos` se reusan para ella. */
  onGuardada: (siguiente: boolean, tipo: TipoPregunta, puntos: number) => void;
}) {
  const t = useTranslations("examenes");
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<ErrorExamen | null>(null);

  const [tipo, setTipo] = useState<TipoPregunta>(pregunta?.tipo ?? tipoInicial);
  const [enunciado, setEnunciado] = useState(pregunta?.enunciado ?? "");
  const [puntos, setPuntos] = useState(String(pregunta?.puntos ?? puntosIniciales));
  const [opciones, setOpciones] = useState<Opcion[]>(
    pregunta?.datos.opciones ?? [{ id: "o1", texto: "" }, { id: "o2", texto: "" }],
  );
  const [correctas, setCorrectas] = useState<string[]>(pregunta?.clave.correctas ?? []);
  const [valor, setValor] = useState<boolean | undefined>(pregunta?.clave.valor);
  const [aceptadas, setAceptadas] = useState((pregunta?.clave.aceptadas ?? []).join("\n"));
  const [frase, setFrase] = useState(
    pregunta?.datos.partes && pregunta.clave.huecos ? fraseConHuecos(pregunta.datos.partes, pregunta.clave.huecos) : "",
  );
  const [numero, setNumero] = useState(pregunta?.clave.numero !== undefined ? String(pregunta.clave.numero) : "");
  const [tolerancia, setTolerancia] = useState(pregunta?.clave.tolerancia ? String(pregunta.clave.tolerancia) : "");
  const [grupos, setGrupos] = useState<GrupoFormato[]>(gruposDe(pregunta?.datos.formatos));
  const [modelo, setModelo] = useState(pregunta?.clave.modelo ?? "");
  const [explicacion, setExplicacion] = useState(pregunta?.explicacion ?? "");

  const huecos = parsearFrase(frase)?.huecos.length ?? 0;
  const multiple = tipo === "seleccion_multiple";
  const formaFija = conIntentos && !!pregunta;

  function marcarCorrecta(id: string) {
    setCorrectas((c) => (multiple ? (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]) : [id]));
  }

  /** Lo ya escrito se queda. De «varias correctas» a «una» sobran marcas, y con dos el servidor no la guarda. */
  function cambiarTipo(nuevo: TipoPregunta) {
    setTipo(nuevo);
    if (nuevo === "seleccion_unica") setCorrectas((c) => c.slice(0, 1));
  }

  function guardar(siguiente: boolean) {
    setError(null);
    const numeroLimpio = numero.trim().replace(",", ".");
    const entrada: PreguntaEntrada = {
      id: pregunta?.id,
      tipo,
      enunciado,
      puntos: Number(puntos.replace(",", ".")),
      opciones,
      correctas,
      valor,
      aceptadas: aceptadas.split("\n"),
      frase,
      numero: numeroLimpio ? Number(numeroLimpio) : null,
      tolerancia: tolerancia.trim() ? Number(tolerancia.replace(",", ".")) : null,
      formatos: grupos,
      modelo,
      explicacion,
    };
    iniciar(async () => {
      const r = await guardarPreguntaExamen(asignacionId, entrada);
      if (r.ok) {
        onGuardada(siguiente, tipo, entrada.puntos);
        if (!siguiente) onCambio(false);
      } else {
        setError(r.error);
      }
    });
  }

  return (
    <SidePanelForm
      open={abierto}
      onOpenChange={onCambio}
      title={pregunta ? t("editor.editTitle") : t("editor.newTitle", { n: numeroEnExamen })}
      submitLabel={pregunta ? t("editor.save") : t("editor.saveAndNext")}
      submitIcon={pregunta ? <Save aria-hidden /> : <Plus aria-hidden />}
      secondaryAction={pregunta ? undefined : { label: t("editor.saveAndFinish"), icon: <Check aria-hidden />, onClick: () => guardar(false) }}
      pending={pendiente}
      onSubmit={(e) => {
        e.preventDefault();
        guardar(!pregunta);
      }}
    >
      <div className="space-y-5">
      <fieldset className="space-y-2" disabled={formaFija}>
        <legend className="text-label mb-2 font-medium">{t("editor.type")}</legend>
        <SelectorTipo valor={tipo} onElegir={cambiarTipo} />
        {!formaFija && <p className="text-meta">{t("editor.typeNote")}</p>}
        {formaFija && <p className="text-meta">{t("editor.lockedShape")}</p>}
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="p-enunciado">{t("editor.statement")}</Label>
        <EditorMarkdown id="p-enunciado" value={enunciado} onChange={setEnunciado} rows={4} maxLength={5000} />
      </div>

      {tipo === "verdadero_falso" && (
        <div className="space-y-2">
          <p className="text-label font-medium">{t("editor.correctAnswer")}</p>
          <div className="grid grid-cols-2 gap-2">
            {[true, false].map((v) => (
              <button key={String(v)} type="button" role="radio" aria-checked={valor === v} onClick={() => setValor(v)} className={cn(BOTON_ELECCION, "justify-center", elegido(valor === v))}>
                {v ? t("types.true") : t("types.false")}
              </button>
            ))}
          </div>
        </div>
      )}

      {(tipo === "seleccion_unica" || multiple) && (
        <div className="space-y-2">
          <p className="text-label font-medium">{multiple ? t("editor.optionsMany") : t("editor.optionsOne")}</p>
          <ul className="space-y-2">
            {opciones.map((o, i) => (
              <li key={o.id} className="flex items-center gap-2">
                <input
                  type={multiple ? "checkbox" : "radio"}
                  name="correcta"
                  checked={correctas.includes(o.id)}
                  onChange={() => marcarCorrecta(o.id)}
                  aria-label={t("editor.markCorrect", { n: i + 1 })}
                  className="size-5 shrink-0 accent-marca-500"
                />
                <Input
                  value={o.texto}
                  maxLength={500}
                  onChange={(e) => setOpciones((l) => l.map((x) => (x.id === o.id ? { ...x, texto: e.target.value } : x)))}
                  placeholder={t("editor.optionN", { n: i + 1 })}
                  aria-label={t("editor.optionN", { n: i + 1 })}
                />
                {!formaFija && opciones.length > 2 && (
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={t("editor.removeOption")} onClick={() => {
                    setOpciones((l) => l.filter((x) => x.id !== o.id));
                    setCorrectas((c) => c.filter((x) => x !== o.id));
                  }}>
                    <X aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {!formaFija && opciones.length < MAXIMO_OPCIONES && (
            <Button type="button" variant="outline" size="sm" onClick={() => setOpciones((l) => [...l, nuevaOpcion(l)])}>
              <Plus aria-hidden />
              {t("editor.addOption")}
            </Button>
          )}
        </div>
      )}

      {tipo === "completar" && (
        <div className="space-y-2">
          <Label htmlFor="p-aceptadas">{t("editor.accepted")}</Label>
          <Textarea id="p-aceptadas" rows={3} value={aceptadas} onChange={(e) => setAceptadas(e.target.value)} placeholder={t("editor.acceptedHint")} />
          <p className="text-meta">{t("editor.acceptedNote")}</p>
        </div>
      )}

      {tipo === "llenar_frase" && (
        <div className="space-y-2">
          <Label htmlFor="p-frase">{t("editor.phrase")}</Label>
          <Textarea id="p-frase" rows={3} maxLength={2000} value={frase} onChange={(e) => setFrase(e.target.value)} placeholder={t("editor.phraseHint")} />
          <p className="text-meta">{huecos > 0 ? t("editor.blanks", { n: huecos }) : t("editor.phraseNote")}</p>
        </div>
      )}

      {tipo === "respuesta_escrita" && (
        <div className="space-y-2">
          <Label htmlFor="p-modelo">{t("editor.model")}</Label>
          <Textarea id="p-modelo" rows={4} maxLength={5000} value={modelo} onChange={(e) => setModelo(e.target.value)} placeholder={t("editor.modelHint")} />
          <p className="text-meta">{t("editor.writtenNote")}</p>
        </div>
      )}

      {tipo === "ejercicio" && (
        <div className="space-y-2">
          <p className="text-label font-medium">{t("editor.exerciseAnswer")}</p>
          <div className="grid grid-cols-2 gap-2">
            <Input inputMode="decimal" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder={t("editor.number")} aria-label={t("editor.number")} />
            <Input inputMode="decimal" value={tolerancia} onChange={(e) => setTolerancia(e.target.value)} placeholder={t("editor.tolerance")} aria-label={t("editor.tolerance")} />
          </div>
          <p className="text-meta">{t("editor.exerciseNote")}</p>
        </div>
      )}

      {tipo === "archivo" && (
        <fieldset className="space-y-2">
          <legend className="text-label mb-2 font-medium">{t("editor.formats")}</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(GRUPOS_FORMATO) as GrupoFormato[]).map((g) => (
              <button key={g} type="button" role="checkbox" aria-checked={grupos.includes(g)}
                onClick={() => setGrupos((l) => (l.includes(g) ? l.filter((x) => x !== g) : [...l, g]))}
                className={cn("text-label inline-flex h-[30px] items-center rounded-full border px-3 font-medium", elegido(grupos.includes(g)))}>
                {t(`formats.${g}`)}
              </button>
            ))}
          </div>
          <p className="text-meta">{t("editor.fileNote")}</p>
        </fieldset>
      )}

      <div className="space-y-2">
        <Label htmlFor="p-puntos">{t("editor.points")}</Label>
        <Input id="p-puntos" inputMode="decimal" className="w-28" value={puntos} onChange={(e) => setPuntos(e.target.value)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="p-explicacion">{t("editor.explanation")}</Label>
        <Textarea id="p-explicacion" rows={2} maxLength={2000} value={explicacion} onChange={(e) => setExplicacion(e.target.value)} placeholder={t("editor.explanationHint")} />
      </div>

      {error && (
        <p role="alert" className="text-label flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
          <AlertCircle aria-hidden className="size-4 shrink-0" />
          {t(`errors.${error}`)}
        </p>
      )}
      </div>
    </SidePanelForm>
  );
}

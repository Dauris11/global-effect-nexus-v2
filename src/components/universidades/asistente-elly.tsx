"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { Loader2, Sparkles } from "@/components/ui/icon";
import { codificarReferencia, type ReferenciaSubida } from "@/lib/subidas";
import { leerPensumConElly, proponerReglasConElly, type ReglasPropuestas } from "@/server/universidades/acciones-elly";

/*
 * Elly AI dentro de los formularios del catálogo (20 dic 2026). Solo RELLENA campos para que la persona los
 * revise: el guardado sigue siendo el del formulario, y las reglas del índice quedan sin confirmar.
 */

function useLecturaElly<T>(accion: (d: FormData) => Promise<T>) {
  const [pendiente, iniciar] = useTransition();
  const [vuelta, setVuelta] = useState(0);
  const leer = (ref: ReferenciaSubida, alTerminar: (r: T) => void) => {
    const datos = new FormData();
    datos.set("archivo", codificarReferencia(ref));
    iniciar(async () => {
      alTerminar(await accion(datos));
      // La acción ya borró el temporal: el campo se vacía para no reenviar una referencia muerta.
      setVuelta((v) => v + 1);
    });
  };
  return { pendiente, vuelta, leer };
}

function Aviso({ texto, error }: { texto: string; error?: boolean }) {
  return (
    <p role="status" className={error ? "text-meta text-status-danger" : "text-meta text-tinta-2"}>
      {texto}
    </p>
  );
}

/** Sube el pensum en PDF o foto y Elly llena el cuadro de la carga de materias (`#carga-lista`). */
export function PensumConElly() {
  const t = useTranslations("catalog.elly");
  const { pendiente, vuelta, leer } = useLecturaElly(leerPensumConElly);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);

  return (
    <div className="space-y-2 rounded-control border border-linea bg-marca-50/40 p-3">
      <p className="flex items-center gap-2 text-sm font-medium text-tinta">
        <Sparkles aria-hidden className="size-4 text-marca-600" />
        {t("pensumTitle")}
      </p>
      <CampoArchivo
        key={vuelta}
        name="pensum_elly"
        tipo="documento"
        extensiones={["pdf", "jpg", "jpeg", "png", "webp"]}
        maxMb={5}
        reducirImagenes={{ lado: 2000, calidad: 0.85 }}
        deshabilitado={pendiente}
        onCambio={(refs) => {
          if (!refs[0]) return;
          setAviso(null);
          leer(refs[0], (r) => {
            if (!r.ok) return setAviso({ texto: t(`error.${r.motivo}`), error: true });
            const cuadro = document.getElementById("carga-lista") as HTMLTextAreaElement | null;
            if (cuadro) cuadro.value = r.texto;
            setAviso({ texto: t("pensumListo", { materias: r.materias }) });
          });
        }}
      />
      {pendiente && (
        <p className="text-meta flex items-center gap-2 text-tinta-2">
          <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
          {t("leyendo")}
        </p>
      )}
      {aviso && <Aviso {...aviso} />}
    </div>
  );
}

/** Pone un valor en el campo `name` del formulario que contiene al asistente. */
function poner(formulario: HTMLFormElement, name: string, valor: string | null) {
  if (valor === null) return false;
  const campo = formulario.elements.namedItem(name);
  if (!(campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement || campo instanceof HTMLSelectElement)) return false;
  campo.value = valor;
  return true;
}

/** Sube el reglamento y Elly propone las reglas del índice en el formulario de la universidad. */
export function ReglasConElly() {
  const t = useTranslations("catalog.elly");
  const ancla = useRef<HTMLDivElement>(null);
  const { pendiente, vuelta, leer } = useLecturaElly(proponerReglasConElly);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);

  const aplicar = (r: ReglasPropuestas) => {
    const formulario = ancla.current?.closest("form");
    if (!formulario) return 0;
    const n = (v: number | null) => (v === null ? null : String(v));
    const hechos = [
      poner(formulario, "regimen", r.regimen),
      poner(formulario, "puntos", r.puntos),
      poner(formulario, "letra_minima", r.letraMinima),
      poner(formulario, "retirada", r.retirada === null ? null : r.retirada ? "si" : "no"),
      poner(formulario, "redondeo", r.redondeo),
      poner(formulario, "decimales", n(r.decimales)),
      poner(formulario, "repetidas", r.repetidas),
      poner(formulario, "nota_aprobatoria", n(r.notaAprobatoria)),
      poner(formulario, "nota_retirada", n(r.notaRetirada)),
      poner(formulario, "indice_maximo", n(r.indiceMaximo)),
      poner(formulario, "minimo_periodo", n(r.minimoPeriodo)),
      poner(formulario, "minimo_acumulado", n(r.minimoAcumulado)),
      poner(formulario, "creditos_maximos", n(r.creditosMaximos)),
      poner(formulario, "reglamento_actualizado", r.vigencia),
      poner(formulario, "requisitos_graduacion", r.requisitos),
      poner(formulario, "reglamento_resumen", r.resumen),
    ].filter(Boolean).length;
    // Lo propuesto por Elly NUNCA queda confirmado solo: lo confirma una persona tras revisarlo.
    const confirmadas = formulario.elements.namedItem("confirmadas");
    if (confirmadas instanceof HTMLInputElement) confirmadas.checked = false;
    formulario.querySelectorAll("details").forEach((d) => (d.open = true));
    return hechos;
  };

  return (
    <div ref={ancla} className="space-y-2 rounded-control border border-linea bg-marca-50/40 p-3">
      <p className="flex items-center gap-2 text-sm font-medium text-tinta">
        <Sparkles aria-hidden className="size-4 text-marca-600" />
        {t("reglasTitle")}
      </p>
      <CampoArchivo
        key={vuelta}
        name="reglamento_elly"
        tipo="documento"
        extensiones={["pdf", "jpg", "jpeg", "png", "webp"]}
        maxMb={5}
        reducirImagenes={{ lado: 2000, calidad: 0.85 }}
        deshabilitado={pendiente}
        onCambio={(refs) => {
          if (!refs[0]) return;
          setAviso(null);
          leer(refs[0], (r) => {
            if (!r.ok) return setAviso({ texto: t(`error.${r.motivo}`), error: true });
            setAviso({ texto: t("reglasListas", { campos: aplicar(r.reglas) }) });
          });
        }}
      />
      {pendiente && (
        <p className="text-meta flex items-center gap-2 text-tinta-2">
          <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
          {t("leyendo")}
        </p>
      )}
      {aviso && <Aviso {...aviso} />}
    </div>
  );
}

"use client";

import { useActionState, useState } from "react";
import { AlertCircle, FileUp, ScanSearch } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { rondasDelRegimen } from "@/lib/gradua";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { crearCargaCalificaciones, type EstadoCarga } from "@/server/universidades/carga-acciones";

const CLASE_SELECT =
  "campo w-full";

type Universidad = { id: string; siglas: string; nombre: string; regimen: string };

/**
 * Subir las calificaciones de una universidad: el botón principal de la página abre un panel
 * lateral (docs/ux-rules.md §6–7) con universidad, período y medio, los tres obligatorios, así que
 * no hay «Más detalles». Lee el documento, empareja y lleva a la pantalla de revisión; nada se
 * guarda en el récord de nadie hasta confirmar allí.
 */
export function FormularioCarga({
  universidades,
  anioInicial,
  universidadInicial = "",
}: {
  universidades: Universidad[];
  anioInicial: number;
  /** Llega elegida desde Estudiantes cuando la lista está filtrada por universidad. */
  universidadInicial?: string;
}) {
  const t = useTranslations("catalog.upload");
  const tr = useTranslations("catalog.regime");
  const router = useRouter();
  // Desde Estudiantes la universidad ya llega elegida: el panel se abre solo para no pedir un
  // clic más a quien vino justamente a subir esas calificaciones.
  const [abierto, setAbierto] = useState(Boolean(universidadInicial));
  const [universidadId, setUniversidadId] = useState(universidadInicial);
  const [anio, setAnio] = useState(String(anioInicial));
  const [ronda, setRonda] = useState("1");
  const [medio, setMedio] = useState<"archivo" | "lista">("archivo");
  const universidad = universidades.find((u) => u.id === universidadId);
  const rondas = rondasDelRegimen(universidad?.regimen);
  const elegirUniversidad = (id: string) => {
    setUniversidadId(id);
    // Un cuarto período elegido para otra universidad se enviaría sin verse en la lista.
    if (Number(ronda) > rondasDelRegimen(universidades.find((u) => u.id === id)?.regimen)) setRonda("1");
  };

  const [estado, enviar, enviando] = useActionState<EstadoCarga, FormData>(async (previo, datos) => {
    const r = await crearCargaCalificaciones(previo, datos);

    if (r.estado === "ok" && r.cargaId) router.push(`/academico/calificaciones/${r.cargaId}`);

    return r;
  }, { estado: "inicial" });

  return (
    <>
      <Button type="button" onClick={() => setAbierto(true)}>
        <FileUp className="size-4" />
        {t("title")}
      </Button>

      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t("title")}
        icon={FileUp}
        submitLabel={enviando ? t("form.reading") : t("form.submit")}
        submitIcon={medio === "archivo" ? <FileUp className="size-4" /> : <ScanSearch className="size-4" />}
        pending={enviando}
        action={enviar}
      >
        <input type="hidden" name="periodo" value={`${anio}-${ronda}`} />
        <input type="hidden" name="medio" value={medio} />

        <div className="space-y-1.5">
          <Label htmlFor="carga-universidad">{t("form.university")}</Label>
          <select id="carga-universidad" name="universidad" required value={universidadId} onChange={(e) => elegirUniversidad(e.target.value)} className={CLASE_SELECT}>
            <option value="">{t("form.chooseUniversity")}</option>
            {universidades.map((u) => (
              <option key={u.id} value={u.id}>{u.siglas} · {u.nombre}</option>
            ))}
          </select>
          {universidad && <p className="texto-meta">{t("form.regime", { regime: tr(universidad.regimen as "cuatrimestre") })}</p>}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="carga-anio">{t("form.year")}</Label>
            <Input id="carga-anio" type="number" inputMode="numeric" min={2000} max={anioInicial + 1} required value={anio} onChange={(e) => setAnio(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="carga-ronda">{t("form.round")}</Label>
            <select id="carga-ronda" value={ronda} onChange={(e) => setRonda(e.target.value)} className={CLASE_SELECT}>
              {(["1", "2", "3", "4"] as const).slice(0, rondas).map((r) => (
                <option key={r} value={r}>{t(`form.rounds.${r}`)}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-label font-semibold text-tinta">{t("form.medium")}</p>
          <div role="radiogroup" aria-label={t("form.medium")} className="flex flex-wrap gap-2">
            {(["archivo", "lista"] as const).map((m) => (
              <Button key={m} type="button" role="radio" aria-checked={medio === m} variant={medio === m ? "default" : "outline"} onClick={() => setMedio(m)}>
                {m === "archivo" ? <FileUp className="size-4" /> : <ScanSearch className="size-4" />}
                {m === "archivo" ? t("form.mediumFile") : t("form.mediumList")}
              </Button>
            ))}
          </div>

          {medio === "archivo" ? (
            // Lo que acepta la lectura con IA (TIPOS_DOCUMENTO_OCR) y su tope (MAXIMO_DOCUMENTO_OCR, 5 MB).
            // `SidePanelForm` no deja desactivar el botón: mientras sube, lo frena la validez nativa del campo.
            <CampoArchivo
              name="archivo"
              tipo="documento"
              etiqueta={t("form.file")}
              extensiones={["pdf", "jpg", "jpeg", "png", "webp"]}
              maxMb={5}
              requerido
            />
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="carga-lista">{t("form.list")}</Label>
              <Textarea id="carga-lista" name="lista" rows={8} required className="font-mono text-sm" />
            </div>
          )}
        </div>

        {estado.estado !== "inicial" && estado.estado !== "ok" && (
          <p role="alert" className={ALERTA_RIESGO.contenedor}>
            <AlertCircle className={ALERTA_RIESGO.icono} />
            <span className={ALERTA_RIESGO.texto}>{t(`errors.${estado.estado}`)}</span>
          </p>
        )}
      </SidePanelForm>
    </>
  );
}

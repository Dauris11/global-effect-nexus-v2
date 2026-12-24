"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Save, Upload } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  AccionesFormulario,
  FormularioGuiado,
  PasoFormulario,
} from "@/components/ui/formulario-guiado";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  editarDocumento,
  ingerirDocumento,
  type EstadoConocimiento,
} from "@/server/ia/acciones-conocimiento";
import type { DocumentoEditable } from "@/server/ia/consultas-admin";

const INICIAL: EstadoConocimiento = { estado: "inicial" };

/**
 * Cargar un documento (el texto se corta en fragmentos y queda asignado a
 * agentes) o, con `documento`, editar uno existente: el servidor reemplaza sus
 * fragmentos en una transacción. Un `import type` basta aquí: el tipo no
 * arrastra código de servidor al navegador.
 */
export function FormularioDocumento({
  agentes,
  documento,
}: {
  /** Agentes que quien carga puede usar, ya con su nombre traducido. */
  agentes: { clave: string; nombre: string }[];
  documento?: DocumentoEditable;
}) {
  const t = useTranslations("iaAdmin");
  const [estado, accion, pendiente] = useActionState(
    documento ? editarDocumento : ingerirDocumento,
    INICIAL,
  );

  return (
    <form action={accion} className="space-y-4">
      {documento && <input type="hidden" name="documento" value={documento.documentoId} />}
      <FormularioGuiado>
        <PasoFormulario titulo={t("pasos.documento")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="doc-titulo">{t("knowledge.docTitle")}</Label>
              <Input id="doc-titulo" name="titulo" required maxLength={160} defaultValue={documento?.titulo} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-fuente">{t("knowledge.source")}</Label>
              <Input id="doc-fuente" name="fuente" required maxLength={240} placeholder={t("knowledge.sourceHint")} defaultValue={documento?.fuente} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-version">{t("knowledge.version")}</Label>
              <Input id="doc-version" name="version" maxLength={40} defaultValue={documento?.version} />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="doc-verificado">{t("knowledge.verifiedOn")}</Label>
                <Input id="doc-verificado" name="verificado_el" type="date" defaultValue={documento?.verificadoEl} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-vigente">{t("knowledge.validUntil")}</Label>
                <Input id="doc-vigente" name="vigente_hasta" type="date" defaultValue={documento?.vigenteHasta} />
              </div>
            </div>
          </div>
        </PasoFormulario>

        <PasoFormulario titulo={t("pasos.agentes")}>
          <fieldset>
            <legend className="text-sm font-medium">{t("knowledge.agents")}</legend>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              {agentes.map((agente) => (
                <label key={agente.clave} className="flex min-h-11 items-center gap-2 text-[15px]">
                  <input
                    type="checkbox"
                    name="agentes"
                    value={agente.clave}
                    defaultChecked={documento?.agentes.includes(agente.clave)}
                    className="size-4"
                  />
                  {agente.nombre}
                </label>
              ))}
            </div>
          </fieldset>
        </PasoFormulario>

        <PasoFormulario titulo={t("pasos.contenido")}>
          <div className="space-y-1.5">
            <Label htmlFor="doc-texto">{t("knowledge.text")}</Label>
            <textarea
              id="doc-texto"
              name="texto"
              required
              rows={documento ? 18 : 10}
              defaultValue={documento?.texto}
              className="border-linea-fuerte bg-background w-full rounded-control border px-3 py-2 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </PasoFormulario>

        <AccionesFormulario>
          <div className="flex items-center gap-3">
            <Button type="submit" cargando={pendiente}>
              {pendiente ? (
                <Loader2 className="size-4 animate-spin" />
              ) : documento ? (
                <Save className="size-4" />
              ) : (
                <Upload className="size-4" />
              )}
              {documento ? t("knowledge.save") : t("knowledge.upload")}
            </Button>

            {estado.estado === "ok" && (
              <p role="status" className="text-marca-700 flex items-center gap-1.5 text-sm font-medium">
                <CheckCircle2 className="size-4" />
                {documento ? t("knowledge.saved") : t("knowledge.uploaded")}
              </p>
            )}
            {estado.estado !== "ok" && estado.estado !== "inicial" && (
              <p role="alert" className="text-tinta flex items-center gap-1.5 text-sm font-medium">
                <AlertCircle className="size-4" />
                {t(`knowledge.error.${estado.estado}`)}
              </p>
            )}
          </div>
        </AccionesFormulario>
      </FormularioGuiado>
    </form>
  );
}

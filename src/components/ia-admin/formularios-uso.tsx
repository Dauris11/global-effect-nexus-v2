"use client";

import { useActionState } from "react";
import {
  AlertCircle,
  Bot,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  Crown,
  GraduationCap,
  Loader2,
  FileText,
  Mail,
  Save,
  ShieldCheck,
  Sparkles,
  Truck,
  UserRound,
  Users,
  Zap,
  type LucideIcon,
} from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  guardarAgente,
  guardarCuota,
  guardarPrecio,
  type EstadoIAAdmin,
} from "@/server/ia/acciones-admin";

const INICIAL: EstadoIAAdmin = { estado: "inicial" };

const SELECT =
  "campo w-full";

const ICONO_AGENTE: Record<string, LucideIcon> = {
  agente_admin: ShieldCheck,
  agente_colaborador: Truck,
  agente_contabilidad: Calculator,
  agente_correos: Mail,
  agente_minutas: FileText,
  agente_direccion: Crown,
  agente_docente: GraduationCap,
  agente_estudiante: UserRound,
  agente_habitudes: Users,
};

/** Resultado de guardar, con el icono que lo distingue aun sin color. */
function Resultado({ estado, pendiente }: { estado: EstadoIAAdmin["estado"]; pendiente: boolean }) {
  const t = useTranslations("iaAdmin");

  if (pendiente) return <Loader2 className="text-tinta-2 size-4 animate-spin" aria-hidden />;
  if (estado === "inicial") return null;

  return estado === "ok" ? (
    <p role="status" className="text-marca-700 flex items-center gap-1.5 text-sm font-medium">
      <CheckCircle2 className="size-4" />
      {t("form.saved")}
    </p>
  ) : (
    <p role="alert" className="text-tinta flex items-center gap-1.5 text-sm font-medium">
      <AlertCircle className="size-4" />
      {t(`form.error.${estado}`)}
    </p>
  );
}

export function FormularioCuota() {
  const t = useTranslations("iaAdmin");
  const [estado, accion, pendiente] = useActionState(guardarCuota, INICIAL);

  return (
    <form action={accion} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="cuota-alcance">{t("quotas.scope")}</Label>
        <select id="cuota-alcance" name="alcance" className={SELECT} defaultValue="rol">
          <option value="rol">{t("quotas.scopeRole")}</option>
          <option value="usuario">{t("quotas.scopeUser")}</option>
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cuota-quien">{t("quotas.who")}</Label>
        <Input id="cuota-quien" name="quien" required placeholder={t("quotas.whoHint")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cuota-tokens">{t("quotas.tokens")}</Label>
        <Input id="cuota-tokens" name="tokens_mes" type="number" min={1} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cuota-aviso">{t("quotas.warnAt")}</Label>
        <Input id="cuota-aviso" name="aviso_pct" type="number" min={1} max={100} defaultValue={80} />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" cargando={pendiente}>
          <Save className="size-4" />
          {t("form.save")}
        </Button>
        <Resultado estado={estado.estado} pendiente={pendiente} />
      </div>
    </form>
  );
}

export function FormularioPrecio() {
  const t = useTranslations("iaAdmin");
  const [estado, accion, pendiente] = useActionState(guardarPrecio, INICIAL);

  return (
    <form action={accion} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="precio-modelo">{t("prices.model")}</Label>
        <Input id="precio-modelo" name="modelo" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="precio-entrada">{t("prices.input")}</Label>
        <Input id="precio-entrada" name="entrada" inputMode="decimal" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="precio-salida">{t("prices.output")}</Label>
        <Input id="precio-salida" name="salida" inputMode="decimal" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="precio-cache">{t("prices.cache")}</Label>
        <Input id="precio-cache" name="cache" inputMode="decimal" defaultValue="0" />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" cargando={pendiente}>
          <Save className="size-4" />
          {t("form.save")}
        </Button>
        <Resultado estado={estado.estado} pendiente={pendiente} />
      </div>
    </form>
  );
}

export function EditorAgente({
  clave,
  nombre,
  roles,
  instrucciones,
  modelo,
  maxTokens,
  limiteHora,
  permiteAcciones,
  maxPasosAccion,
  estiloRespuesta,
  activo,
}: {
  clave: string;
  nombre: string;
  roles: string;
  instrucciones: string;
  modelo: string;
  maxTokens: number | null;
  limiteHora: number;
  permiteAcciones: boolean;
  maxPasosAccion: number;
  estiloRespuesta: "conciso" | "normal" | "detallado";
  activo: boolean;
}) {
  const t = useTranslations("iaAdmin");
  const [estado, accion, pendiente] = useActionState(guardarAgente, INICIAL);
  const Icono = ICONO_AGENTE[clave] ?? Bot;

  return (
    <details className="group rounded-card border border-linea bg-card transition-colors open:border-marca-500/40">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 hover:bg-muted/30 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-marca-500/20 bg-marca-50 text-marca-700">
            <Icono className="size-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-tinta">{nombre}</span>
            <span className="text-meta block truncate">{roles || t("agents.roleAuto")}</span>
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-2.5">
          <span className="text-meta hidden items-center gap-3 text-xs lg:inline-flex">
            <span className="inline-flex items-center gap-1 font-mono">
              <Cpu className="size-4 text-tinta-3" aria-hidden />
              {modelo || t("agents.modelDefault")}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="size-4 text-tinta-3" aria-hidden />
              {t("agents.hourlyShort", { n: limiteHora })}
            </span>
            {permiteAcciones && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Zap className="size-4 text-tinta-3" aria-hidden />
                {t("agents.stepsShort", { n: maxPasosAccion })}
              </span>
            )}
          </span>

          <span className="flex flex-wrap items-center justify-end gap-1.5">
            <StatusBadge
              status={activo ? "activo" : "inactivo"}
              label={activo ? t("agents.on") : t("agents.off")}
            />
            <StatusBadge
              status={permiteAcciones ? "aprobada" : "borrador"}
              label={permiteAcciones ? t("agents.actionsOn") : t("agents.actionsOff")}
              className="hidden sm:inline-flex"
            />
          </span>

          <ChevronDown
            className="size-4 shrink-0 text-tinta-3 transition-transform duration-150 group-open:rotate-180"
            aria-hidden
          />
        </span>
      </summary>

      <form action={accion} className="border-linea space-y-4 border-t p-4">
        <input type="hidden" name="clave" value={clave} />

        <div>
          <Label htmlFor={`ag-ins-${clave}`} className="mb-1.5 flex items-center gap-1.5">
            <Sparkles className="size-4 text-marca-500" aria-hidden />
            {t("agents.instructions")}
          </Label>
          <textarea
            id={`ag-ins-${clave}`}
            name="instrucciones"
            rows={3}
            maxLength={4000}
            defaultValue={instrucciones}
            className="border-linea-fuerte bg-background w-full rounded-control border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5">
            <Label htmlFor={`ag-mod-${clave}`}>{t("agents.model")}</Label>
            <Input id={`ag-mod-${clave}`} name="modelo" defaultValue={modelo} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`ag-max-${clave}`}>{t("agents.maxTokens")}</Label>
            <Input id={`ag-max-${clave}`} name="max_tokens" type="number" min={0} defaultValue={maxTokens ?? 0} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`ag-lim-${clave}`}>{t("agents.hourlyLimit")}</Label>
            <Input id={`ag-lim-${clave}`} name="limite_hora" type="number" min={1} max={1000} defaultValue={limiteHora} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`ag-pasos-${clave}`}>{t("agents.maxActionSteps")}</Label>
            <Input id={`ag-pasos-${clave}`} name="max_pasos_accion" type="number" min={1} max={20} defaultValue={maxPasosAccion} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`ag-est-${clave}`}>{t("agents.responseStyle")}</Label>
            <select id={`ag-est-${clave}`} name="estilo_respuesta" defaultValue={estiloRespuesta} className={SELECT}>
              <option value="conciso">{t("agents.styleConcise")}</option>
              <option value="normal">{t("agents.styleNormal")}</option>
              <option value="detallado">{t("agents.styleDetailed")}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-linea pt-3">
          <div className="flex flex-wrap gap-5">
            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" name="activo" defaultChecked={activo} className="size-4 accent-marca-500" />
              {t("agents.active")}
            </label>
            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" name="permite_acciones" defaultChecked={permiteAcciones} className="size-4 accent-marca-500" />
              {t("agents.allowActions")}
            </label>
          </div>

          <div className="flex items-center gap-3">
            <Resultado estado={estado.estado} pendiente={pendiente} />
            <Button type="submit" size="sm" cargando={pendiente}>
              <Save className="size-4" />
              {t("form.save")}
            </Button>
          </div>
        </div>
      </form>
    </details>
  );
}

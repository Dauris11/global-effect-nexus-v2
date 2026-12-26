"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { AvatarPersona } from "@/components/app/avatar-persona";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { Contrasena } from "@/components/personal/contrasena";
import { Button } from "@/components/ui/button";
import { AlertCircle, Save, ShieldCheck, UserCheck, UserPlus, UserX } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Interruptor } from "@/components/ui/interruptor";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ACCESO_BASICO, ACCESOS_DEL_EQUIPO } from "@/lib/equipo-contable";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { PERMISOS_QUE_NO_TIENE_EL_ASISTENTE } from "@/lib/permisos-edicion";
import type { Permiso } from "@/lib/rbac";
import { crearAyudanteContable, guardarAccesosAyudante, suspenderAyudante, type ResultadoEquipo } from "@/server/contabilidad/equipo/acciones";
import type { MiembroContable } from "@/server/contabilidad/equipo/consultas";

type Ventana = { tipo: "crear" } | { tipo: "accesos" | "suspender"; persona: MiembroContable } | null;

/** El contable ve a su equipo, crea ayudantes y elige qué puede hacer cada uno. */
export function EquipoContable({ equipo, yoId, puedeManejar }: { equipo: readonly MiembroContable[]; yoId: string; puedeManejar: boolean }) {
  const t = useTranslations("equipoContable");
  const tp = useTranslations("permisosAdmin");
  const tEstados = useTranslations("estados");
  const avisar = useToast();
  const [ventana, setVentana] = useState<Ventana>(null);
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [motivo, setMotivo] = useState("");
  const [accesos, setAccesos] = useState<Permiso[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [clave, setClave] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();

  const deFabrica = ACCESOS_DEL_EQUIPO.filter((p) => !(PERMISOS_QUE_NO_TIENE_EL_ASISTENTE as readonly Permiso[]).includes(p) && p.startsWith("contabilidad.") && p !== "contabilidad.auditar");

  const abrir = (v: Ventana) => {
    setVentana(v);
    setError(null);
    setNombre("");
    setEmail("");
    setMotivo("");
    setAccesos(v?.tipo === "accesos" ? [...v.persona.accesos] : deFabrica);
  };

  const enviar = (accion: () => Promise<ResultadoEquipo>, aviso: string) =>
    empezar(async () => {
      const r = await accion().catch((): ResultadoEquipo => ({ ok: false, error: "error" }));
      if (!r.ok) return setError(t(`error.${r.error}`));
      setVentana(null);
      if (r.contrasena) setClave(r.contrasena);
      avisar({ titulo: aviso });
    });

  const guardar = () => {
    setError(null);
    if (!ventana) return;
    if (ventana.tipo === "crear") enviar(() => crearAyudanteContable({ nombre, email, accesos }), t("creado"));
    else if (ventana.tipo === "accesos") enviar(() => guardarAccesosAyudante(ventana.persona.id, accesos), t("guardado"));
    else enviar(() => suspenderAyudante(ventana.persona.id, false, motivo), t("suspendida"));
  };

  return (
    <div className="space-y-4">
      {puedeManejar && (
        <Button type="button" onClick={() => abrir({ tipo: "crear" })}>
          <UserPlus aria-hidden />
          {t("crear")}
        </Button>
      )}
      {clave && <Contrasena valor={clave} alCerrar={() => setClave(null)} />}

      <ul className="divide-y divide-linea rounded-card border border-linea bg-card">
        {equipo.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <AvatarPersona nombre={p.nombre} url={p.foto} nombreAlLado />
            <div className="min-w-0 flex-1 basis-52">
              <p className="truncate text-sm font-semibold text-tinta">{p.nombre}</p>
              <p className="truncate text-meta">{p.email}</p>
            </div>
            <StatusBadge status={p.activo ? "activo" : "suspendido"} label={!p.activo ? tEstados("suspendido") : p.limitado ? t("limitado", { n: p.accesos.length }) : t("pleno")} />
            {puedeManejar && p.limitado && p.id !== yoId && (
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => abrir({ tipo: "accesos", persona: p })}>
                  <ShieldCheck aria-hidden />
                  {t("accesos")}
                </Button>
                {p.activo ? (
                  <Button type="button" size="sm" variant="ghost" onClick={() => abrir({ tipo: "suspender", persona: p })}>
                    <UserX aria-hidden />
                    {t("suspender")}
                  </Button>
                ) : (
                  <Button type="button" size="sm" variant="ghost" disabled={guardando} onClick={() => enviar(() => suspenderAyudante(p.id, true, ""), t("reactivada"))}>
                    <UserCheck aria-hidden />
                    {t("reactivar")}
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      <SidePanelForm
        open={ventana !== null}
        onOpenChange={(v) => !v && abrir(null)}
        title={ventana?.tipo === "crear" ? t("crear") : ventana?.tipo === "accesos" ? t("accesosDe", { nombre: ventana.persona.nombre }) : ventana ? t("suspenderA", { nombre: ventana.persona.nombre }) : ""}
        icon={ventana?.tipo === "suspender" ? UserX : ventana?.tipo === "accesos" ? ShieldCheck : UserPlus}
        submitLabel={ventana?.tipo === "suspender" ? t("suspender") : ventana?.tipo === "crear" ? t("crear") : t("guardar")}
        submitIcon={ventana?.tipo === "suspender" ? <UserX aria-hidden /> : <Save aria-hidden />}
        pending={guardando}
        onSubmit={(e) => {
          e.preventDefault();
          guardar();
        }}
      >
        {ventana?.tipo === "crear" && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="equipo-nombre">{t("nombre")}</Label>
              <Input id="equipo-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} required autoComplete="off" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="equipo-correo">{t("correo")}</Label>
              <Input id="equipo-correo" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
            </div>
          </>
        )}
        {ventana && ventana.tipo !== "suspender" && (
          <fieldset className="space-y-2">
            <legend className="text-label font-semibold text-tinta">{t("puede")}</legend>
            <ul className="divide-y divide-linea rounded-card border border-linea">
              {ACCESOS_DEL_EQUIPO.map((p) => {
                const etiqueta = tp(`permission.${p.replace(/\./g, "_")}` as never);
                return (
                  <li key={p} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2">
                    <span className="text-sm text-tinta">{etiqueta}</span>
                    <Interruptor
                      activo={p === ACCESO_BASICO || accesos.includes(p)}
                      etiqueta={etiqueta}
                      deshabilitado={p === ACCESO_BASICO || guardando}
                      onCambio={(si) => setAccesos((a) => (si ? [...a, p] : a.filter((x) => x !== p)))}
                    />
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}
        {ventana?.tipo === "suspender" && (
          <div className="space-y-1.5">
            <Label htmlFor="equipo-motivo">{t("motivo")}</Label>
            <Textarea id="equipo-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} required />
          </div>
        )}
        {error && (
          <p role="alert" className={ALERTA_RIESGO.contenedor}>
            <AlertCircle aria-hidden className={ALERTA_RIESGO.icono} />
            <span className={ALERTA_RIESGO.texto}>{error}</span>
          </p>
        )}
      </SidePanelForm>
    </div>
  );
}

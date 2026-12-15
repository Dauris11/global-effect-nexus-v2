"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, FolderKanban, Loader2, Pencil, Plus, Power, X } from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Interruptor } from "@/components/ui/interruptor";
import { Label } from "@/components/ui/label";
import {
  cambiarEstadoProgramaNominaAction,
  guardarProgramaNominaAction,
} from "@/server/contabilidad/nomina/configuracion/acciones";
import type { ProgramaNomina } from "@/server/contabilidad/nomina/configuracion/consultas";

import { SeccionConfig } from "./seccion-config";

import { Paginado } from "@/components/app/paginado";
type EstadoFormulario = {
  id?: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
};

const FORM_INICIAL: EstadoFormulario = {
  nombre: "",
  descripcion: "",
  activo: true,
};

/**
 * Mantenimiento de "Programas" en Configuración de Nómina:
 * crear, editar, activar/desactivar y listar los programas asignables a empleados.
 */
export function MantenimientoProgramas({
  programas,
  puedeEditar,
}: {
  programas: ProgramaNomina[];
  puedeEditar: boolean;
}) {
  const t = useTranslations("contab.nomina.config");
  const router = useRouter();
  const [enCurso, iniciar] = useTransition();

  const [editando, setEditando] = useState<EstadoFormulario | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const abrirNuevo = () => {
    setAviso(null);
    setEditando({ ...FORM_INICIAL });
  };

  const abrirEditar = (p: ProgramaNomina) => {
    setAviso(null);
    setEditando({
      id: p.id,
      nombre: p.nombre,
      descripcion: p.descripcion ?? "",
      activo: p.activo,
    });
  };

  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editando) return;
    setAviso(null);
    iniciar(async () => {
      const r = await guardarProgramaNominaAction({
        id: editando.id,
        nombre: editando.nombre,
        descripcion: editando.descripcion,
        activo: editando.activo,
      });
      if (!r.ok) {
        setAviso({ tipo: "error", texto: t(`errores.${r.error}`) });
        return;
      }
      setEditando(null);
      setAviso({ tipo: "ok", texto: t("programas.guardado") });
      router.refresh();
    });
  };

  const alternarEstado = (p: ProgramaNomina) => {
    setAviso(null);
    iniciar(async () => {
      const r = await cambiarEstadoProgramaNominaAction({ id: p.id, activo: !p.activo });
      if (!r.ok) {
        setAviso({ tipo: "error", texto: t(`errores.${r.error}`) });
        return;
      }
      setAviso({
        tipo: "ok",
        texto: !p.activo ? t("programas.activado") : t("programas.desactivado"),
      });
      router.refresh();
    });
  };

  return (
    <SeccionConfig
      titulo={t("programas.titulo")}
      ayuda={t("programas.ayuda")}
      etiquetaAyuda={t("masInformacion")}
      acciones={
        puedeEditar && !editando ? (
          <Button type="button" size="sm" onClick={abrirNuevo} disabled={enCurso}>
            <Plus className="size-4" />
            {t("programas.nuevo")}
          </Button>
        ) : undefined
      }
    >
      {aviso && (
        <div
          role={aviso.tipo === "error" ? "alert" : "status"}
          className={
            aviso.tipo === "error"
              ? "rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg"
              : "rounded-lg border border-status-success-border bg-status-success-bg px-3 py-2 text-sm text-status-success-fg"
          }
        >
          {aviso.texto}
        </div>
      )}

      {editando && puedeEditar && (
        <form
          onSubmit={guardar}
          className="rounded-lg border border-linea bg-surface-2/60 p-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-tinta">
              {editando.id ? t("programas.editarTitulo") : t("programas.nuevoTitulo")}
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setEditando(null)}
              aria-label={t("programas.cancelar")}
            >
              <X className="size-4" />
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prog-nombre">{t("programas.nombre")}</Label>
              <Input
                id="prog-nombre"
                value={editando.nombre}
                onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                placeholder={t("programas.nombrePlaceholder")}
                maxLength={120}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prog-desc">{t("programas.descripcion")}</Label>
              <Input
                id="prog-desc"
                value={editando.descripcion}
                onChange={(e) => setEditando({ ...editando, descripcion: e.target.value })}
                placeholder={t("programas.descripcionPlaceholder")}
                maxLength={240}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2.5 text-sm text-tinta">
              <Interruptor
                activo={editando.activo}
                onCambio={(v) => setEditando({ ...editando, activo: v })}
                etiqueta={t("programas.activo")}
              />
              <span>{t("programas.activo")}</span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditando(null)}
                disabled={enCurso}
              >
                {t("programas.cancelar")}
              </Button>
              <Button type="submit" size="sm" disabled={enCurso || !editando.nombre.trim()}>
                {enCurso ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                {t("programas.guardar")}
              </Button>
            </div>
          </div>
        </form>
      )}

      {programas.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={t("programas.vacioTitulo")}
          description={t("programas.vacioDescripcion")}
          action={
            puedeEditar ? (
              <Button type="button" size="sm" onClick={abrirNuevo}>
                <Plus className="size-4" />
                {t("programas.nuevo")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-linea">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-linea text-xs font-medium text-tinta-2 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-2.5">{t("programas.nombre")}</th>
                <th className="px-4 py-2.5">{t("programas.descripcion")}</th>
                <th className="px-4 py-2.5 text-right">{t("programas.empleados")}</th>
                <th className="px-4 py-2.5 text-center">{t("programas.estado")}</th>
                {puedeEditar && <th className="px-4 py-2.5 text-right">{t("programas.acciones")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              <Paginado>{programas.map((p) => (
                <tr key={p.id} className="hover:bg-surface-2/50">
                  <td className="px-4 py-2.5 font-medium text-tinta">{p.nombre}</td>
                  <td className="px-4 py-2.5 text-tinta-2">
                    {p.descripcion || <span className="text-tinta-3">—</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-tinta-2">
                    {p.empleadosAsignados}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <StatusBadge
                      status={p.activo ? "activo" : "inactivo"}
                      label={p.activo ? t("programas.estadoActivo") : t("programas.estadoInactivo")}
                    />
                  </td>
                  {puedeEditar && (
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => abrirEditar(p)}
                          disabled={enCurso}
                        >
                          <Pencil className="size-3.5" />
                          {t("programas.editar")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => alternarEstado(p)}
                          disabled={enCurso}
                        >
                          <Power className="size-3.5" />
                          {p.activo ? t("programas.desactivar") : t("programas.activar")}
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}</Paginado>
            </tbody>
          </table>
        </div>
      )}
    </SeccionConfig>
  );
}

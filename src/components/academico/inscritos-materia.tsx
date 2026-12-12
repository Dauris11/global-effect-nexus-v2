"use client";

import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { AlertCircle, Loader2, RotateCcw, UserMinus, UserPlus, Users } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import {
  cambiarInscripcionAdmin,
  cargarInscritosMateria,
  inscribirEnMateriaAdmin,
  type CandidatoMateria,
  type EstadoInscripcionAdmin,
  type InscritoMateria,
} from "@/server/academico/inscripciones";

const SELECT =
  "h-9 w-full rounded-control border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

/**
 * Las inscripciones de una materia universitaria, administradas por la Fundación: quién está, inscribir a un
 * becado (fuera de la ventana de prematrícula, con el tope de créditos de su universidad) y retirar o reactivar.
 * Se carga al abrir: la lista de materias no trae los inscritos de todas.
 */
export function InscritosMateria({ materiaId, nombre, sinPeriodo }: { materiaId: string; nombre: string; sinPeriodo: boolean }) {
  const t = useTranslations("academic.inscritosAdmin");
  const [abierto, setAbierto] = useState(false);
  const [datos, setDatos] = useState<{ inscritos: InscritoMateria[]; candidatos: CandidatoMateria[] } | null>(null);
  const [elegido, setElegido] = useState("");
  const [aviso, setAviso] = useState<EstadoInscripcionAdmin | null>(null);
  const [ocupado, iniciar] = useTransition();

  const recargar = () =>
    iniciar(async () => {
      setDatos(await cargarInscritosMateria(materiaId));
    });

  useEffect(() => {
    if (abierto) recargar();
    // Solo al abrir el panel: recargar después de cada cambio lo hace cada acción.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const tras = (resultado: EstadoInscripcionAdmin) => {
    setAviso(resultado.estado === "ok" ? null : resultado);
    if (resultado.estado === "ok") {
      setElegido("");
      recargar();
    }
  };

  const inscribir = (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!elegido) return;
    iniciar(async () => tras(await inscribirEnMateriaAdmin(materiaId, elegido)));
  };

  const cambiar = (id: string, nuevo: "retirada" | "activa") =>
    iniciar(async () => tras(await cambiarInscripcionAdmin(id, nuevo)));

  return (
    <>
      <Button type="button" size="sm" variant="outline" className="shrink-0" onClick={() => setAbierto(true)}>
        <Users className="size-4" />
        {t("abrir")}
      </Button>

      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t("titulo", { materia: nombre })}
        submitLabel={t("inscribir")}
        submitIcon={<UserPlus className="size-4" />}
        pending={ocupado}
        onSubmit={inscribir}
      >
        {sinPeriodo ? (
          <p className="flex items-start gap-2 rounded-control bg-marca-50 p-3 text-sm text-marca-700">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {t("sinPeriodo")}
          </p>
        ) : (
          <div className="space-y-2">
            <Label htmlFor={`inscribir-${materiaId}`}>{t("estudiante")}</Label>
            <select
              id={`inscribir-${materiaId}`}
              value={elegido}
              onChange={(e) => setElegido(e.target.value)}
              className={SELECT}
              required
            >
              <option value="">{t("elegir")}</option>
              {datos?.candidatos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
        )}

        {aviso && (
          <p role="alert" className="mt-3 flex items-start gap-2 rounded-control bg-tinta p-3 text-sm text-background">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {t(`error.${aviso.estado}`, { tope: aviso.tope ?? 0 })}
          </p>
        )}

        <h3 className="text-label mt-6 mb-2 font-semibold text-tinta">
          {t("inscritos", { n: datos?.inscritos.filter((i) => i.estado !== "retirada").length ?? 0 })}
        </h3>

        {!datos ? (
          <Loader2 className="size-4 animate-spin text-marca-500" aria-label={t("cargando")} />
        ) : datos.inscritos.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("vacio")}</p>
        ) : (
          <ul className="divide-y divide-linea">
            {datos.inscritos.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm text-tinta">{i.nombre}</span>
                <StatusBadge status={i.estado} />
                {i.estado === "activa" && (
                  <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={() => cambiar(i.id, "retirada")}>
                    <UserMinus className="size-4" />
                    {t("retirar")}
                  </Button>
                )}
                {i.estado === "retirada" && (
                  <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={() => cambiar(i.id, "activa")}>
                    <RotateCcw className="size-4" />
                    {t("reactivar")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </SidePanelForm>
    </>
  );
}

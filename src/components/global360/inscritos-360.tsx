"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { AlertCircle, CheckCircle2, Loader2, UserPlus, Users } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  cargarInscritos360,
  inscribirLote360,
  type DatosInscripcion360,
  type ResultadoLote360,
} from "@/server/global360/inscripcion-lote";

/** Sin tildes ni mayúsculas: «jose» encuentra a «José». */
const normalizarBusqueda = (texto: string) =>
  texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/**
 * Estudiantes de una materia de 360 en un período: quién está, cuánto cupo queda e inscribir a varios
 * becados de una vez en una tanda. El servidor manda en el cupo y en la regla de una materia por tanda;
 * aquí solo se avisa antes (contador y casillas desactivadas) para no enviar lo que no va a entrar.
 */
export function Inscritos360({
  materiaId,
  nombre,
  periodos,
  periodoInicial,
}: {
  materiaId: string;
  nombre: string;
  periodos: readonly { id: string; nombre: string }[];
  periodoInicial: string | null;
}) {
  const t = useTranslations("global360.lote");
  const tg = useTranslations("global360");
  const [abierto, setAbierto] = useState(false);
  const [periodo, setPeriodo] = useState(periodoInicial ?? periodos[0]?.id ?? "");
  const [ronda, setRonda] = useState(1);
  const [datos, setDatos] = useState<DatosInscripcion360 | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [buscar, setBuscar] = useState("");
  const [resultado, setResultado] = useState<ResultadoLote360 | null>(null);
  const [ocupado, iniciar] = useTransition();

  const recargar = (p = periodo) =>
    iniciar(async () => {
      setDatos(p ? await cargarInscritos360(materiaId, p) : null);
    });

  useEffect(() => {
    if (abierto) recargar();
    // Al abrir y al cambiar de período; tras inscribir recarga la propia acción.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, periodo]);

  const libres = datos ? Math.max(0, datos.cupo - datos.ocupado) : 0;
  const ocupadaLaTanda = (c: DatosInscripcion360["candidatos"][number]) => (ronda === 1 ? c.tanda1 : c.tanda2);

  const visibles = useMemo(() => {
    const q = normalizarBusqueda(buscar);

    return (datos?.candidatos ?? []).filter((c) => !q || normalizarBusqueda(c.nombre).includes(q));
  }, [datos, buscar]);

  const alternar = (id: string) =>
    setMarcados((previos) => {
      const siguiente = new Set(previos);

      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);

      return siguiente;
    });

  const enviar = (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    // Se envían en el orden de la lista (alfabético): si no caben todos, entran los primeros.
    const ids = (datos?.candidatos ?? []).filter((c) => marcados.has(c.id) && !ocupadaLaTanda(c)).map((c) => c.id);

    if (ids.length === 0) {
      setResultado({ estado: "invalida" });
      return;
    }

    iniciar(async () => {
      const r = await inscribirLote360(materiaId, periodo, ronda, ids);

      setResultado(r);
      if (r.estado === "ok") {
        setMarcados(new Set());
        setDatos(await cargarInscritos360(materiaId, periodo));
      }
    });
  };

  const elegidos = [...marcados].filter((id) => datos?.candidatos.some((c) => c.id === id && !ocupadaLaTanda(c))).length;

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
        submitLabel={t("inscribir", { n: elegidos })}
        submitIcon={<UserPlus className="size-4" />}
        pending={ocupado}
        onSubmit={enviar}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`lote-periodo-${materiaId}`}>{t("periodo")}</Label>
            <select
              id={`lote-periodo-${materiaId}`}
              value={periodo}
              onChange={(e) => {
                setPeriodo(e.target.value);
                setMarcados(new Set());
                setResultado(null);
              }}
              className="campo w-full"
            >
              {periodos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`lote-tanda-${materiaId}`}>{t("tanda")}</Label>
            <select
              id={`lote-tanda-${materiaId}`}
              value={ronda}
              onChange={(e) => setRonda(Number(e.target.value))}
              className="campo w-full"
            >
              <option value={1}>{tg("tanda1")}</option>
              <option value={2}>{tg("tanda2")}</option>
            </select>
          </div>
        </div>

        {datos && (
          <p className="text-meta mt-3 tabular-nums" aria-live="polite">
            {t("cupo", { ocupado: datos.ocupado, cupo: datos.cupo, libres })}
          </p>
        )}

        {resultado && resultado.estado === "ok" && (
          <div role="status" className="mt-3 space-y-1 rounded-control bg-marca-50 p-3 text-sm text-marca-700">
            <p className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              {t("hecho", { n: resultado.inscritos ?? 0 })}
            </p>
            {(resultado.sinCupo?.length ?? 0) > 0 && <p>{t("sinCupo", { nombres: resultado.sinCupo!.join(", ") })}</p>}
            {(resultado.conflicto?.length ?? 0) > 0 && (
              <p>{t("conflicto", { nombres: resultado.conflicto!.join(", ") })}</p>
            )}
          </div>
        )}
        {resultado && resultado.estado !== "ok" && (
          <p role="alert" className="mt-3 flex items-start gap-2 rounded-control bg-tinta p-3 text-sm text-background">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {t(`error.${resultado.estado}`)}
          </p>
        )}

        <h3 className="text-label mt-5 mb-2 font-semibold text-tinta">{t("candidatos")}</h3>
        <Input
          type="search"
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
          placeholder={t("buscar")}
          aria-label={t("buscar")}
        />

        {!datos ? (
          <Loader2 className="mt-3 size-4 animate-spin text-marca-500" aria-label={t("cargando")} />
        ) : visibles.length === 0 ? (
          <p className="mt-3 text-sm text-tinta-2">{t("sinCandidatos")}</p>
        ) : (
          <ul className="mt-2 max-h-72 divide-y divide-linea overflow-y-auto">
            {visibles.map((c) => {
              const bloqueado = ocupadaLaTanda(c);

              return (
                <li key={c.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2 has-[:disabled]:cursor-not-allowed">
                    <input
                      type="checkbox"
                      checked={marcados.has(c.id) && !bloqueado}
                      disabled={bloqueado}
                      onChange={() => alternar(c.id)}
                      className="size-4 rounded border-input text-marca-600 focus:ring-ring"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm text-tinta">{c.nombre}</span>
                    {bloqueado && <span className="text-meta shrink-0">{t("otraTanda")}</span>}
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        {elegidos > libres && datos && (
          <p className="text-meta mt-2">{t("excede", { libres })}</p>
        )}

        <h3 className="text-label mt-6 mb-2 font-semibold text-tinta">
          {t("inscritos", { n: datos?.inscritos.filter((i) => i.estado !== "retirada").length ?? 0 })}
        </h3>
        {datos && datos.inscritos.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("vacio")}</p>
        ) : (
          <ul className="divide-y divide-linea">
            {datos?.inscritos.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm text-tinta">{i.nombre}</span>
                <span className="text-meta shrink-0">{tg(i.ronda === 1 ? "tanda1" : "tanda2")}</span>
                <StatusBadge status={i.estado} />
              </li>
            ))}
          </ul>
        )}
      </SidePanelForm>
    </>
  );
}

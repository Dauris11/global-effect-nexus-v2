"use client";

import { RolBadge } from "@/components/app/rol-badge";
import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Cpu, RotateCcw, Save, Search, UserCheck, UserRound } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { ListaPermisos } from "@/components/permisos/lista-permisos";
import { FuncionesPersona } from "@/components/permisos/funciones-persona";
import { VistaModulos } from "@/components/permisos/vista-modulos";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/app/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { modulosQueHabilita } from "@/lib/nav";
import { PERMISOS, type Permiso } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { PERMISOS_QUE_NO_TIENE_EL_ASISTENTE, puedeDarAPersona, puedeHacerAsistente, puedeTocarPersona, type AutorPermisos } from "@/lib/permisos-edicion";
import { guardarAsistenteContable, guardarExcepcionPermiso } from "@/server/configuracion/acciones-permisos";
import { guardarCuotaUsuario, restablecerCuotaUsuario } from "@/server/ia/acciones-admin";
import type { LimiteConsumoUsuario } from "@/server/ia/consultas-admin";
import type {
  PermisosDeRol,
  PersonaConPermisos,
} from "@/server/configuracion/consultas-permisos";

/**
 * Cambios personales sobre lo que trae el rol. Un solo interruptor por
 * permiso: si lo dejas distinto de lo que da el rol, se guarda como cambio
 * personal; si lo devuelves a lo del rol, el cambio se borra solo.
 */
export function PermisosPorPersona({
  personas: inicial,
  roles,
  limitesIA: limitesIniciales = [],
  autor,
}: {
  personas: PersonaConPermisos[];
  roles: PermisosDeRol[];
  limitesIA?: LimiteConsumoUsuario[];
  autor: AutorPermisos;
}) {
  const t = useTranslations("permisosAdmin");
  const tRoles = useTranslations("roles");

  const [personas, setPersonas] = useState(inicial);
  const [limitesIA, setLimitesIA] = useState(limitesIniciales);
  const [limitesInput, setLimitesInput] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      limitesIniciales.map((l) => [l.usuarioId, String(l.topeUsuario ?? l.topeRol ?? 250000)]),
    ),
  );
  const [cuotaGuardadaId, setCuotaGuardadaId] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [seleccionadaId, setSeleccionadaId] = useState(inicial[0]?.id ?? "");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState(false);
  const [pendiente, iniciar] = useTransition();

  const persona = personas.find((p) => p.id === seleccionadaId);
  // Un admin ve a todos, pero a sí mismo y a owner/developer solo los mira: lo dice la acción, no esto.
  const editable = persona ? puedeTocarPersona(autor, persona) : false;
  const limitePersona = limitesIA.find((l) => l.usuarioId === seleccionadaId);
  const delRol = new Set<Permiso>(
    roles.find((r) => r.rol === persona?.rol)?.permisos ?? [],
  );

  const filtro = busqueda.trim().toLowerCase();
  const visibles = personas.filter(
    (p) =>
      !filtro ||
      p.nombre.toLowerCase().includes(filtro) ||
      p.email.toLowerCase().includes(filtro) ||
      tRoles(p.rol).toLowerCase().includes(filtro),
  );

  const esAsistente = PERMISOS_QUE_NO_TIENE_EL_ASISTENTE.every((p) =>
    persona?.excepciones.some((e) => e.permiso === p && !e.concedido),
  );

  const alternarAsistente = () => {
    if (!persona) return;
    setError(false);
    const { id } = persona;

    iniciar(async () => {
      const res = await guardarAsistenteContable(id, !esAsistente);
      if (!res.ok) {
        setError(true);
        return;
      }
      setPersonas((previo) =>
        previo.map((p) => {
          if (p.id !== id) return p;
          const otras = p.excepciones.filter(
            (e) => !(PERMISOS_QUE_NO_TIENE_EL_ASISTENTE as readonly Permiso[]).includes(e.permiso) || (esAsistente && e.concedido),
          );

          return {
            ...p,
            excepciones: esAsistente
              ? otras
              : [...otras, ...PERMISOS_QUE_NO_TIENE_EL_ASISTENTE.map((permiso) => ({ permiso, concedido: false, motivo: null }))],
          };
        }),
      );
    });
  };

  const guardar = (permiso: Permiso, concedido: boolean | null) => {
    if (!persona) return;
    setError(false);
    const id = persona.id;

    iniciar(async () => {
      const res = await guardarExcepcionPermiso({
        usuarioId: id,
        permiso,
        concedido,
        motivo,
      });
      if (!res.ok) {
        setError(true);
        return;
      }
      setPersonas((previo) =>
        previo.map((p) =>
          p.id !== id
            ? p
            : {
                ...p,
                excepciones: [
                  ...p.excepciones.filter((e) => e.permiso !== permiso),
                  ...(concedido === null
                    ? []
                    : [{ permiso, concedido, motivo: motivo || null }]),
                ],
              },
        ),
      );
    });
  };

  // Lo que la persona puede de verdad: el rol más sus cambios personales.
  const efectivos = new Set<Permiso>(
    PERMISOS.filter((permiso) => {
      const excepcion = persona?.excepciones.find((e) => e.permiso === permiso);
      return excepcion ? excepcion.concedido : delRol.has(permiso);
    }),
  );

  const cambiar = (permiso: Permiso, activo: boolean) =>
    // Igual a lo que da el rol = sin cambio personal.
    guardar(permiso, activo === delRol.has(permiso) ? null : activo);

  return (
    <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
      <div className="space-y-3">
        <div className="relative">
          <Search className="text-tinta-3 pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder={t("searchPerson")}
            aria-label={t("searchPerson")}
            className="pl-9"
          />
        </div>

        {visibles.length === 0 ? (
          <EmptyState
            icon={Search}
            title={t("noResults")}
            action={
              <Button type="button" variant="ghost" size="sm" onClick={() => setBusqueda("")}>
                {t("clearSearch")}
              </Button>
            }
          />
        ) : (
          <ul className="sin-barra max-h-80 space-y-1 overflow-y-auto lg:max-h-[640px]">
            {visibles.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setSeleccionadaId(p.id)}
                  aria-current={p.id === seleccionadaId ? "true" : undefined}
                  className={cn(
                    "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-left transition-colors duration-(--duracion-rapida)",
                    p.id === seleccionadaId
                      ? "bg-marca-50"
                      : "hover:bg-muted/60",
                  )}
                >
                  <span className="bg-muted text-tinta-2 flex size-9 shrink-0 items-center justify-center rounded-full">
                    <UserRound className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-tinta">
                      {p.nombre}
                    </span>
                    <span className="texto-meta block truncate">
                      {tRoles(p.rol)}
                      {p.excepciones.length > 0 &&
                        ` · ${t("exceptionsCount", { count: p.excepciones.length })}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="min-w-0 space-y-5">
        {!persona ? (
          <EmptyState icon={UserRound} title={t("selectPerson")} readOnly />
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="texto-titulo-seccion truncate">{persona.nombre}</h2>
                <RolBadge rol={persona.rol} className="mt-1" />
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <Input
                  disabled={!editable}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder={t("reasonPlaceholder")}
                  aria-label={t("reasonPlaceholder")}
                  className="sm:w-72"
                />
                {editable && persona.excepciones.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    cargando={pendiente}
                    onClick={() =>
                      persona.excepciones.forEach((e) => guardar(e.permiso, null))
                    }
                  >
                    <RotateCcw className="size-4" />
                    {t("restore")}
                  </Button>
                )}
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="flex items-center gap-3 rounded-card bg-tinta p-4 text-sm text-background"
              >
                <AlertCircle className="size-5 shrink-0" />
                {t("errorSaving")}
              </p>
            )}

            {puedeHacerAsistente(autor, persona) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-linea bg-card p-4">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="font-semibold text-tinta">{t("asistente.titulo")}</p>
                  <p className="text-meta mt-1">{t(esAsistente ? "asistente.activo" : "asistente.explica")}</p>
                </div>
                <Button type="button" variant={esAsistente ? "outline" : "default"} cargando={pendiente} onClick={alternarAsistente}>
                  {esAsistente ? <RotateCcw className="size-4" /> : <UserCheck className="size-4" />}
                  {t(esAsistente ? "asistente.quitar" : "asistente.hacer")}
                </Button>
              </div>
            )}

            <FuncionesPersona
              key={`funciones-${persona.id}`}
              autor={autor}
              persona={persona}
              delRol={[...delRol]}
              alCambiar={(excepciones) => setPersonas((previo) => previo.map((p) => (p.id === persona.id ? { ...p, excepciones } : p)))}
            />

            {!editable && <p className="texto-meta">{t("personLocked")}</p>}

            <VistaModulos rol={persona.rol} permisos={efectivos} compacto />

            {limitePersona && (
              <Card>
                <CardContent className="space-y-3 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Cpu className="text-marca-600 size-4" />
                      <span className="text-sm font-semibold text-tinta">
                        {t("tokenLimit.title")}
                      </span>
                      {cuotaGuardadaId === persona.id && (
                        <span className="text-marca-700 inline-flex items-center gap-1 text-xs font-medium">
                          <CheckCircle2 className="size-4" />
                          {t("tokenLimit.saved")}
                        </span>
                      )}
                    </div>
                    <span className="texto-meta font-mono tabular-nums">
                      {limitePersona.topeEfectivo
                        ? t("tokenLimit.usage", {
                            usados: new Intl.NumberFormat().format(limitePersona.tokensMes),
                            tope: new Intl.NumberFormat().format(limitePersona.topeEfectivo),
                            pct: Math.round((limitePersona.tokensMes / limitePersona.topeEfectivo) * 100),
                          })
                        : t("tokenLimit.unlimited", {
                            usados: new Intl.NumberFormat().format(limitePersona.tokensMes),
                          })}
                    </span>
                  </div>

                  <Progress
                    value={
                      limitePersona.topeEfectivo
                        ? Math.min(100, Math.round((limitePersona.tokensMes / limitePersona.topeEfectivo) * 100))
                        : 0
                    }
                    tono={
                      limitePersona.topeEfectivo &&
                      Math.round((limitePersona.tokensMes / limitePersona.topeEfectivo) * 100) >=
                        limitePersona.avisoPct
                        ? "tinta"
                        : "acento"
                    }
                    className={cn("h-1.5", !limitePersona.topeEfectivo && "opacity-60")}
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="number"
                      min={1000}
                      step={5000}
                      value={limitesInput[persona.id] ?? ""}
                      onChange={(e) =>
                        setLimitesInput((prev) => ({ ...prev, [persona.id]: e.target.value }))
                      }
                      aria-label={t("tokenLimit.title")}
                      className="w-36 font-mono text-sm tabular-nums"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pendiente}
                      onClick={() => {
                        const tokensMes = Math.trunc(Number(limitesInput[persona.id] ?? ""));
                        if (!(tokensMes > 0)) return;
                        iniciar(async () => {
                          const res = await guardarCuotaUsuario({
                            usuarioId: persona.id,
                            tokensMes,
                            avisoPct: limitePersona.avisoPct,
                          });
                          if (res.ok) {
                            setLimitesIA((prev) =>
                              prev.map((l) =>
                                l.usuarioId === persona.id
                                  ? { ...l, topeUsuario: tokensMes, topeEfectivo: tokensMes, anuladaHasta: null }
                                  : l,
                              ),
                            );
                            setCuotaGuardadaId(persona.id);
                          }
                        });
                      }}
                    >
                      <Save className="size-4" />
                      {t("tokenLimit.save")}
                    </Button>
                    {limitePersona.topeUsuario !== null && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={pendiente}
                        onClick={() => {
                          iniciar(async () => {
                            const res = await restablecerCuotaUsuario(persona.id);
                            if (res.ok) {
                              setLimitesIA((prev) =>
                                prev.map((l) =>
                                  l.usuarioId === persona.id
                                    ? { ...l, topeUsuario: null, topeEfectivo: l.topeRol, anuladaHasta: null }
                                    : l,
                                ),
                              );
                              setLimitesInput((prev) => ({
                                ...prev,
                                [persona.id]: String(limitePersona.topeRol ?? 250000),
                              }));
                              setCuotaGuardadaId(persona.id);
                            }
                          });
                        }}
                      >
                        <RotateCcw className="size-4" />
                        {t("tokenLimit.reset")}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            <ListaPermisos
              key={persona.id}
              deshabilitado={pendiente}
              habilitaDe={(permiso) =>
                modulosQueHabilita(persona.rol, permiso).map((item) => item.etiqueta)
              }
              estadoDe={(permiso) => {
                const excepcion = persona.excepciones.find(
                  (e) => e.permiso === permiso,
                );
                const bloqueado = !editable || !puedeDarAPersona(autor, permiso, persona);
                if (!excepcion)
                  return { activo: delRol.has(permiso), origen: "rol", bloqueado };
                return {
                  activo: excepcion.concedido,
                  origen: excepcion.concedido ? "habilitado" : "retirado",
                  bloqueado,
                };
              }}
              onCambio={cambiar}
            />
          </>
        )}
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Mail, GraduationCap, Sparkles } from "@/components/ui/icon";
import { clasesDeClave } from "@/lib/paleta-ampliada";
import { FUNCIONES_POR_PERSONA, permisosQueCambia, puedeDarFuncion, type AutorPermisos, type FuncionPersona, type ModoFuncion } from "@/lib/permisos-edicion";
import type { Permiso } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { guardarFuncionPersona } from "@/server/configuracion/acciones-permisos";
import type { PersonaConPermisos } from "@/server/configuracion/consultas-permisos";

const ICONO = { clases360: GraduationCap, profesorHabitudes: Sparkles, cartas: Mail } as const;
const FUNCIONES = Object.keys(FUNCIONES_POR_PERSONA) as FuncionPersona[];

/** Trabajos que se le dan a una persona aunque no sean de su rol, sin buscar cada permiso en la lista de abajo. */
export function FuncionesPersona({
  autor,
  persona,
  delRol,
  alCambiar,
}: {
  autor: AutorPermisos;
  persona: PersonaConPermisos;
  delRol: Permiso[];
  alCambiar: (excepciones: PersonaConPermisos["excepciones"]) => void;
}) {
  const t = useTranslations("permisosAdmin");
  const avisar = useToast();
  const [enCurso, setEnCurso] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const tiene = (p: Permiso) => persona.excepciones.find((e) => e.permiso === p)?.concedido ?? delRol.includes(p);
  const puede = (f: FuncionPersona, modo: ModoFuncion) => puedeDarFuncion(autor, persona, f, modo, delRol);
  // Lo que ya es de su rol no se ofrece: no hay nada que darle.
  const visibles = FUNCIONES.filter((f) => !FUNCIONES_POR_PERSONA[f].every((p) => delRol.includes(p)) && puede(f, "dar"));

  if (visibles.length === 0) return null;

  const guardar = (funcion: FuncionPersona, modo: ModoFuncion) => {
    setEnCurso(`${funcion}-${modo}`);
    iniciar(async () => {
      const r = await guardarFuncionPersona(persona.id, funcion, modo).catch(() => ({ ok: false as const }));

      if (!r.ok) return avisar({ titulo: t("errorSaving") });
      const { dar, retirar } = permisosQueCambia(funcion, modo, delRol);
      const tocados: readonly Permiso[] = [...FUNCIONES_POR_PERSONA[funcion], ...dar, ...retirar];

      alCambiar([
        ...persona.excepciones.filter((e) => !tocados.includes(e.permiso)),
        ...dar.map((permiso) => ({ permiso, concedido: true, motivo: null })),
        ...retirar.map((permiso) => ({ permiso, concedido: false, motivo: null })),
      ]);
    });
  };

  return (
    <section aria-labelledby="funciones-persona" className="space-y-2">
      <h3 id="funciones-persona" className="text-label font-semibold text-tinta">{t("funciones.titulo")}</h3>
      <ul className="divide-y divide-linea rounded-card border border-linea bg-card">
        {visibles.map((f) => {
          const Icono = ICONO[f];
          const color = clasesDeClave(f);
          const activa = FUNCIONES_POR_PERSONA[f].every(tiene);

          return (
            <li key={f} className="flex flex-wrap items-center gap-3 p-4">
              <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", color.suave, color.texto)}>
                <Icono className="size-5" />
              </span>
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold text-tinta">{t(`funciones.${f}.titulo`)}</p>
                <p className="text-meta">{t(`funciones.${f}.explica`)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {f === "cartas" && puede(f, "solo") && permisosQueCambia(f, "solo", delRol).retirar.some(tiene) && (
                  <Button type="button" size="sm" variant="outline" disabled={pendiente} cargando={pendiente && enCurso === `${f}-solo`} onClick={() => guardar(f, "solo")}>
                    {t("funciones.solo")}
                  </Button>
                )}
                <Button type="button" size="sm" variant={activa ? "outline" : "default"} disabled={pendiente} cargando={pendiente && enCurso !== `${f}-solo` && enCurso?.startsWith(f)} onClick={() => guardar(f, activa ? "quitar" : "dar")}>
                  {t(activa ? "funciones.quitar" : "funciones.dar")}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

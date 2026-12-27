"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, ChevronDown, Search } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { aciertos, palabrasDe, terminosDe } from "@/lib/busqueda";
import type { TareaResuelta } from "@/server/manual/consultas";

type Grupo = { clave: string; nombre: string; tareas: TareaResuelta[] };
type Textos = Record<"buscar" | "sinResultados" | "sinResultadosAyuda" | "verTodo" | "abrir" | "quien" | "despues" | "errores", string>;

/**
 * El manual por temas, con buscador. Cada tarea es un `<details>`: se abre sin JavaScript, la encuentra el buscador del
 * navegador y admite enlace directo (`/ayuda#cerrar-mes`), que es lo que da Elly.
 */
export function ListaTareas({ grupos, textos }: { grupos: readonly Grupo[]; textos: Textos }) {
  const [consulta, setConsulta] = useState("");

  useEffect(() => {
    const abrir = () => {
      const tarea = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));

      if (tarea instanceof HTMLDetailsElement) {
        tarea.open = true;
        tarea.scrollIntoView({ block: "start" });
      }
    };

    abrir();
    window.addEventListener("hashchange", abrir);

    return () => window.removeEventListener("hashchange", abrir);
  }, []);

  const indice = useMemo(
    () => new Map(grupos.flatMap((g) => g.tareas.map((t) => [t.id, palabrasDe(`${g.nombre} ${t.titulo} ${t.para} ${t.pantalla ?? ""} ${t.pasos.join(" ")}`)] as const))),
    [grupos],
  );
  const terminos = terminosDe(consulta);
  // Aquí se filtra (todas las palabras) en vez de ordenar: la lista conserva su sitio mientras se escribe.
  const visibles = grupos
    .map((g) => ({ ...g, tareas: g.tareas.filter((t) => aciertos(terminos, indice.get(t.id) ?? []) === terminos.length) }))
    .filter((g) => g.tareas.length > 0);

  return (
    <div className="space-y-8">
      <div className="relative max-w-xl">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-tinta-3" />
        <Input type="search" value={consulta} onChange={(e) => setConsulta(e.target.value)} placeholder={textos.buscar} aria-label={textos.buscar} className="pl-12" />
      </div>

      {visibles.length === 0 && (
        <EmptyState
          icon={Search}
          title={textos.sinResultados}
          description={textos.sinResultadosAyuda}
          action={<Button variant="outline" onClick={() => setConsulta("")}>{textos.verTodo}</Button>}
        />
      )}

      {visibles.map((g) => (
        <section key={g.clave} aria-labelledby={`grupo-${g.clave}`} className="space-y-3">
          <h2 id={`grupo-${g.clave}`} className="text-section">{g.nombre}</h2>
          <div className="divide-y divide-linea overflow-hidden rounded-card border border-linea bg-card">
            {g.tareas.map((t) => (
              <Tarea key={t.id} tarea={t} textos={textos} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Tarea({ tarea, textos }: { tarea: TareaResuelta; textos: Textos }) {
  return (
    <details id={tarea.id} className="group scroll-mt-24">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 transicion-control hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
        <h3 className="flex-1 text-[15px] font-semibold text-tinta">{tarea.titulo}</h3>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-tinta-3 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>

      <div className="max-w-3xl space-y-5 px-5 pt-1 pb-6 text-body">
        <p className="text-tinta-2">{tarea.para}</p>

        {tarea.quien && (
          <p>
            <span className="font-semibold">{textos.quien}: </span>
            {tarea.quien}
          </p>
        )}

        <ol className="space-y-2.5">
          {tarea.pasos.map((paso, i) => (
            <li key={i} className="flex gap-3">
              <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-marca-50 text-meta font-semibold text-marca-700">{i + 1}</span>
              <span className="min-w-0 flex-1 pt-0.5">{paso}</span>
            </li>
          ))}
        </ol>

        {tarea.captura && (
          <figure className="space-y-2">
            <Image src={`/manual/${tarea.captura.archivo}`} width={tarea.captura.ancho} height={tarea.captura.alto} alt={tarea.captura.texto} sizes="(min-width: 768px) 720px, 100vw" className="h-auto w-full rounded-control border border-linea" />
            <figcaption className="text-meta">{tarea.captura.texto}</figcaption>
          </figure>
        )}

        <div>
          <h4 className="text-label font-semibold">{textos.despues}</h4>
          <p className="mt-1">{tarea.despues}</p>
        </div>

        <div>
          <h4 className="text-label font-semibold">{textos.errores}</h4>
          <dl className="mt-1 space-y-2.5">
            {tarea.errores.map((e) => (
              <div key={e.pasa}>
                <dt className="font-medium">{e.pasa}</dt>
                <dd className="text-tinta-2">{e.hacer}</dd>
              </div>
            ))}
          </dl>
        </div>

        {tarea.ruta && (
          <Button asChild variant="outline" size="sm">
            <Link href={tarea.ruta}>
              {textos.abrir}
              {tarea.pantalla ? ` ${tarea.pantalla}` : ""}
              <ArrowUpRight className="size-4" />
            </Link>
          </Button>
        )}
      </div>
    </details>
  );
}

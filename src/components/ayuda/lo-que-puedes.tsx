import { Button } from "@/components/ui/button";
import { ArrowUpRight, ChevronDown } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import type { PasoListo } from "@/server/recorrido/consultas";

/** Lo mismo que dice el recorrido, para leerlo: cada módulo de esta persona y lo que puede hacer en él. */
export function LoQuePuedes({ titulo, abrir, pasos }: { titulo: string; abrir: string; pasos: readonly PasoListo[] }) {
  const modulos: PasoListo[] = [];

  // El recorrido parte un módulo grande en varios pasos; para leer, va entero.
  for (const p of pasos) {
    const anterior = modulos.at(-1);

    if (anterior && anterior.modulo === p.modulo && anterior.objetivo === p.objetivo) modulos[modulos.length - 1] = { ...anterior, pantallas: [...anterior.pantallas, ...p.pantallas] };
    else modulos.push(p);
  }

  return (
    <section aria-labelledby="lo-que-puedes" className="space-y-3">
      <h2 id="lo-que-puedes" className="text-section">{titulo}</h2>
      <div className="divide-y divide-linea overflow-hidden rounded-card border border-linea bg-card">
        {modulos.map((p) => {
          const ruta = p.enlace ?? (p.objetivo?.startsWith("/") ? p.objetivo : null);

          return (
            <details key={p.id} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 transicion-control hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
                <h3 className="flex-1 text-[15px] font-semibold text-tinta">{p.modulo}</h3>
                <ChevronDown aria-hidden className="size-4 shrink-0 text-tinta-3 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <div className="text-body max-w-3xl space-y-3 px-5 pt-1 pb-5">
                {p.pantallas.map((x, i) => (
                  <div key={i}>
                    {x.nombre && <h4 className="text-label font-semibold">{x.nombre}</h4>}
                    <ul className="space-y-1 text-tinta-2">
                      {x.acciones.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                  </div>
                ))}
                {ruta && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={ruta}>
                      {abrir}
                      <ArrowUpRight className="size-4" />
                    </Link>
                  </Button>
                )}
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}

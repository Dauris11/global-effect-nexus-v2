"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { FormularioPuntual } from "@/components/transporte/formulario-puntual";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Check, MapPin, Search, UserPlus, Users } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import type { TransporteHorario, TransporteParada } from "@/lib/transporte";
import { cn } from "@/lib/utils";
import { inscribirPasajeroAsistido, marcarAbordaje } from "@/server/transporte/acciones";
import type { PasajeroEnLista } from "@/server/transporte/consultas";

/** Desde cuántos pasajeros vale la pena un buscador; con menos, se ven todos de un vistazo. */
const MINIMO_PARA_BUSCAR = 12;

/**
 * La lista del chofer: por parada, en el orden de la ruta, y un toque por persona al subir. Sin páginas ni gráficas:
 * con la guagua parada en una esquina, lo único que importa es quién falta por subir ahí.
 */
export function PasajerosChofer({
  pasajeros,
  horarioId,
  hoy,
  horariosDisponibles,
  paradas,
  dialogoAbierto,
  alCambiarDialogo,
  alRecargarPasajeros,
  alMarcar,
}: {
  pasajeros: PasajeroEnLista[];
  horarioId: string;
  hoy: string;
  horariosDisponibles: TransporteHorario[];
  paradas: TransporteParada[];
  dialogoAbierto: boolean;
  alCambiarDialogo: (abierto: boolean) => void;
  alRecargarPasajeros: () => void;
  alMarcar: (clave: string, subio: boolean) => void;
}) {
  const t = useTranslations("transport");
  const [busqueda, setBusqueda] = useState("");
  const [guardando, setGuardando] = useState<ReadonlySet<string>>(new Set());
  const [fallo, setFallo] = useState(false);

  const q = busqueda.trim().toLowerCase();
  const visibles = q ? pasajeros.filter((p) => p.nombre.toLowerCase().includes(q)) : pasajeros;
  const orden = new Map(paradas.map((p, i) => [p.nombre, i]));
  const grupos = [...new Set(visibles.map((p) => p.parada_abordaje_nombre))].sort((a, b) => (orden.get(a) ?? 99) - (orden.get(b) ?? 99));
  const aBordo = pasajeros.filter((p) => p.presente).length;

  const alternar = async (p: PasajeroEnLista) => {
    const subio = !p.presente;

    setFallo(false);
    setGuardando((g) => new Set(g).add(p.clave));
    // Se ve al instante: con mala señal en carretera, esperar al servidor haría tocar dos veces.
    alMarcar(p.clave, subio);
    const r = await marcarAbordaje(horarioId, p.clave, subio).catch(() => ({ ok: false }));

    setGuardando((g) => new Set([...g].filter((x) => x !== p.clave)));
    if (!r.ok) {
      alMarcar(p.clave, !subio);
      setFallo(true);
    }
  };

  return (
    <>
      <Card className="gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-section font-semibold">{t("expectedPassengers")}</h2>
            <p aria-live="polite" className="text-body text-tinta-2">
              {t("aboard", { n: aBordo, total: pasajeros.length })}
            </p>
          </div>
          <Button type="button" variant="outline" onClick={() => alCambiarDialogo(true)}>
            <UserPlus aria-hidden />
            {t("addPassenger")}
          </Button>
        </div>

        {pasajeros.length >= MINIMO_PARA_BUSCAR && (
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-tinta-3" />
            <Input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder={t("searchPassenger")} aria-label={t("searchPassenger")} className="pl-10" />
          </div>
        )}

        {fallo && (
          <p role="alert" className="rounded-control bg-tinta px-3 py-2 text-sm text-background">
            {t("actionError")}
          </p>
        )}

        {visibles.length === 0 ? (
          <EmptyState icon={Users} title={t("noPassengersEnrolled")} className="border-0 py-8" readOnly />
        ) : (
          grupos.map((parada) => {
            const enParada = visibles.filter((p) => p.parada_abordaje_nombre === parada);

            return (
              <section key={parada} className="space-y-2">
                <h3 className="text-label flex items-center gap-1.5 font-semibold">
                  <MapPin aria-hidden className="size-4 text-marca-500" />
                  {parada}
                  <span className="text-tinta-3">
                    {enParada.filter((p) => p.presente).length}/{enParada.length}
                  </span>
                </h3>
                <ul className="space-y-2">
                  {enParada.map((p) => (
                    <li key={p.clave}>
                      <button
                        type="button"
                        aria-pressed={p.presente}
                        disabled={guardando.has(p.clave)}
                        onClick={() => alternar(p)}
                        className={cn(
                          "flex min-h-14 w-full items-center gap-3 rounded-control border px-4 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          p.presente ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea bg-card text-tinta",
                        )}
                      >
                        <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border", p.presente ? "border-marca-500 bg-marca-500 text-white" : "border-linea-fuerte")}>
                          {p.presente && <Check aria-hidden className="size-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{p.nombre}</span>
                          <span className="text-meta block">{t("getsOffAt", { parada: p.parada_destino_nombre })}</span>
                          {p.otra_abordaje && p.otra_destino && (
                            <span className="text-meta block">{t("otherStop", { sube: p.otra_abordaje, baja: p.otra_destino })}</span>
                          )}
                        </span>
                        {p.se_fue && !p.presente && <span className="text-meta shrink-0">{t("alreadyLeft")}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })
        )}
      </Card>

      <Dialog open={dialogoAbierto} onOpenChange={alCambiarDialogo}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("addPassenger")}</DialogTitle>
          </DialogHeader>
          <FormularioPuntual sinTarjeta conFecha hoy={hoy} horarios={horariosDisponibles} paradas={paradas} enviar={inscribirPasajeroAsistido} alTerminar={alRecargarPasajeros} />
        </DialogContent>
      </Dialog>
    </>
  );
}

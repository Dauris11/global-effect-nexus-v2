"use client";

import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AlertCircle, BellRing, CheckCircle2, LogOut, Moon, MoreHorizontal, RotateCcw, UserCheck } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import type { EstadoEspera, PasajeroEspera } from "@/lib/transporte-espera";
import { cambiarEnEspera, leerEspera } from "@/server/transporte/acciones-espera";

/**
 * El viaje de la noche esperando a todos: cada quien marca «Terminé», el contador sube y, cuando están
 * todos, se avisa al chofer. Quien ve que alguien se fue sin marcar lo saca de la lista desde ⋯. La misma
 * tarjeta sirve al chofer, que además marca «a bordo» cuando el viaje va en curso.
 */
export function TarjetaEspera({ inicial, chofer = false }: { inicial: EstadoEspera; chofer?: boolean }) {
  const t = useTranslations("transport.espera");
  const [estado, setEstado] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  // Mientras se espera, la lista cambia por otros: se relee cada 8 s (en curso solo le importa al chofer).
  useEffect(() => {
    if (estado.viaje === "terminado" || (estado.viaje === "en_curso" && !chofer)) return;
    const id = setInterval(async () => {
      const nuevo = await leerEspera(estado.horarioId);
      if (nuevo) setEstado(nuevo);
    }, 8000);
    return () => clearInterval(id);
  }, [estado.horarioId, estado.viaje, chofer]);

  const cambiar = (clave: string, cambio: Parameters<typeof cambiarEnEspera>[2]) =>
    iniciar(async () => {
      const r = await cambiarEnEspera(estado.horarioId, clave, cambio);
      if (r.ok) {
        setEstado(r.estado);
        setError(null);
      } else {
        setError(t(`error.${r.error}`));
      }
    });

  const yo = estado.pasajeros.find((p) => p.esYo);
  const pendiente = estado.viaje === "pendiente";
  const porcentaje = estado.total > 0 ? Math.round((estado.listos / estado.total) * 100) : 0;

  return (
    <Card>
      <CardContent className="space-y-4 pt-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-marca-50 text-marca-700">
            <Moon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-section font-semibold text-tinta">{t("titulo", { viaje: estado.nombre, hora: estado.horaSalida })}</h2>
            <p className="text-meta">{pendiente ? t("regla") : t(estado.viaje === "en_curso" ? "enCurso" : "terminado")}</p>
          </div>
        </div>

        {pendiente && (
          <div className="space-y-1.5" aria-live="polite">
            <div className="flex items-center justify-between text-label">
              <span className="font-semibold text-tinta">{t("contador", { listos: estado.listos, total: estado.total })}</span>
              <span className="tabular-nums text-tinta-2">{porcentaje}%</span>
            </div>
            <Progress value={porcentaje} aria-label={t("contador", { listos: estado.listos, total: estado.total })} />
          </div>
        )}

        {pendiente && estado.llamado && (
          <p role="status" className="flex items-start gap-2 rounded-control bg-marca-50 p-3 text-sm text-marca-700">
            <BellRing className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t(chofer ? "listosChofer" : "listosEstudiante")}
          </p>
        )}

        {pendiente && yo && !chofer && (
          yo.salio ? (
            <div className="space-y-2 rounded-control bg-marca-50 p-3 text-sm text-marca-700">
              <p className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t("teSacaron", { quien: yo.salioPor ?? "" })}
              </p>
              <Button type="button" size="sm" disabled={ocupado} onClick={() => cambiar(yo.clave, "volvio")}>
                <RotateCcw className="size-4" />
                {t("sigoAqui")}
              </Button>
            </div>
          ) : yo.listo ? (
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status="completado" label={t("estasListo")} />
              <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={() => cambiar(yo.clave, "no_listo")}>
                <RotateCcw className="size-4" />
                {t("deshacer")}
              </Button>
            </div>
          ) : (
            <Button type="button" size="lg" className="w-full" disabled={ocupado} onClick={() => cambiar(yo.clave, "listo")}>
              <CheckCircle2 className="size-5" />
              {t("termine")}
            </Button>
          )
        )}

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-control bg-tinta p-3 text-sm text-background">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}

        {estado.pasajeros.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("vacio")}</p>
        ) : (
          <ul className="divide-y divide-linea">
            {estado.pasajeros.map((p) => (
              <FilaPasajero
                key={p.clave}
                p={p}
                pendiente={pendiente}
                chofer={chofer && estado.viaje === "en_curso"}
                ocupado={ocupado}
                alCambiar={(cambio) => cambiar(p.clave, cambio)}
              />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function FilaPasajero({
  p,
  pendiente,
  chofer,
  ocupado,
  alCambiar,
}: {
  p: PasajeroEspera;
  pendiente: boolean;
  chofer: boolean;
  ocupado: boolean;
  alCambiar: (cambio: Parameters<typeof cambiarEnEspera>[2]) => void;
}) {
  const t = useTranslations("transport.espera");
  const menu = pendiente && (p.puedeSalio || p.puedeVolver || (p.puedeListo && p.listo && !p.esYo));

  return (
    <li className={p.salio ? "flex items-center gap-3 py-2.5 opacity-60" : "flex items-center gap-3 py-2.5"}>
      <div className="min-w-0 flex-1">
        <p className={p.salio ? "truncate text-sm text-tinta line-through" : "truncate text-sm text-tinta"}>
          {p.esYo ? t("tu", { nombre: p.nombre }) : p.nombre}
        </p>
        <p className="text-meta truncate">{p.salio ? t("seFue", { quien: p.salioPor ?? "" }) : p.parada}</p>
      </div>

      {chofer ? (
        p.abordo ? (
          <StatusBadge status="completado" label={t("aBordo")} />
        ) : (
          <Button type="button" size="sm" variant="outline" disabled={ocupado} onClick={() => alCambiar("abordo")}>
            <UserCheck className="size-4" />
            {t("marcarABordo")}
          </Button>
        )
      ) : !p.salio && (p.listo ? (
        <StatusBadge status="completado" label={t("listo")} />
      ) : p.puedeListo && !p.esYo && pendiente ? (
        <Button type="button" size="sm" variant="outline" disabled={ocupado} onClick={() => alCambiar("listo")}>
          <CheckCircle2 className="size-4" />
          {t("marcarListo")}
        </Button>
      ) : (
        <StatusBadge status="pendiente" label={t("falta")} />
      ))}

      {menu && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="icon" variant="ghost" aria-label={t("opciones", { nombre: p.nombre })}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {p.puedeListo && p.listo && !p.esYo && (
              <DropdownMenuItem onSelect={() => alCambiar("no_listo")}>
                <RotateCcw className="size-4" />
                {t("noListo")}
              </DropdownMenuItem>
            )}
            {p.puedeVolver && (
              <DropdownMenuItem onSelect={() => alCambiar("volvio")}>
                <RotateCcw className="size-4" />
                {t("volverALista")}
              </DropdownMenuItem>
            )}
            {p.puedeSalio && (
              <DropdownMenuItem onSelect={() => alCambiar("salio")}>
                <LogOut className="size-4" />
                {p.esYo ? t("yaNoVoy") : t("yaSeFue")}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

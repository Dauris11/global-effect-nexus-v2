"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Loader2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import type { EstadoCarta } from "@/lib/correos-patrocinador";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { cumpleElMes, type SituacionReunion } from "@/lib/servicio-mensual";
import { cn } from "@/lib/utils";
import { marcarServicio } from "@/server/bienestar/acciones";
import type { FilaServicio } from "@/server/bienestar/consultas";

import { Paginado } from "@/components/app/paginado";
/**
 * Planilla de servicio y reunión: una fila por estudiante, dos casillas.
 *
 * SE GUARDA AL MARCAR, sin botón. Es una lista de asistencia de decenas de
 * filas: obligar a pulsar "guardar" al final significa que un despiste pierde
 * media hora de trabajo, y un botón por fila llenaría la pantalla de botones.
 *
 * La casilla cambia en pantalla ANTES de que conteste el servidor y **vuelve a
 * su sitio si la escritura falla**, con el aviso al pie. Una casilla que se
 * queda marcada tras un error es peor que una que no se deja marcar: dice que
 * el dato está guardado cuando no lo está.
 *
 * Viaja SOLO la marca que cambió: mientras esta planilla está abierta, alguien
 * puede estar escaneando los pases de la reunión, y mandar también lo
 * que se ve aquí la borraría.
 */
export function PlanillaServicios({
  filas,
  mes,
  puedeEscribir,
}: {
  filas: readonly FilaServicio[];
  mes: string;
  puedeEscribir: boolean;
}) {
  const t = useTranslations("monthlyServices");

  /** Lo marcado en pantalla mientras el servidor confirma. */
  const [local, setLocal] = useState<
    Record<string, { servicio?: boolean; reunion?: boolean }>
  >({});
  const [guardando, setGuardando] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);
  const [, empezar] = useTransition();

  const estadoDe = (fila: FilaServicio) => ({ servicio: fila.hizo_servicio, reunion: fila.asistio_reunion, ...local[fila.estudiante_id] });

  function marcar(fila: FilaServicio, campo: "servicio" | "reunion") {
    if (!puedeEscribir) return;

    const previo = estadoDe(fila)[campo];
    const poner = (valor: boolean) => setLocal((estado) => ({ ...estado, [fila.estudiante_id]: { ...estado[fila.estudiante_id], [campo]: valor } }));

    setFallo(false);
    poner(!previo);
    setGuardando(fila.estudiante_id);

    empezar(async () => {
      const datos = new FormData();
      datos.set("estudiante", fila.estudiante_id);
      datos.set("mes", mes);
      datos.set(campo, previo ? "0" : "1");

      const resultado = await marcarServicio({ estado: "inicial" }, datos);

      setGuardando(null);

      if (resultado.estado !== "ok") {
        // Vuelve a como estaba: una casilla marcada que no se guardó miente.
        poner(previo);
        setFallo(true);
      }
    });
  }

  return (
    <div className="space-y-3">
      {fallo && (
        <p role="alert" className={cn(ALERTA_RIESGO.contenedor, "print:hidden")}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>{t("error")}</span>
        </p>
      )}

      {/* En el teléfono, una tarjeta por estudiante: las ocho columnas se encimaban. El papel usa siempre la tabla. */}
      <ul className="divide-y divide-linea rounded-card border border-linea bg-card md:hidden print:hidden">
        <Paginado como="item">{filas.map((fila) => {
          const marcas = estadoDe(fila);
          const ocupada = guardando === fila.estudiante_id;
          const requisitos = [
            [t("service"), <Casilla key="s" marcada={marcas.servicio} excusada={fila.servicio_excusado} ocupada={ocupada} activa={puedeEscribir} etiqueta={`${t("service")} · ${fila.nombre}`} alPulsar={() => marcar(fila, "servicio")} />],
            [t("meeting"), <Casilla key="r" marcada={marcas.reunion} excusada={fila.reunion_excusada} situacion={fila.reunion_situacion} ocupada={ocupada} activa={puedeEscribir} etiqueta={`${t("meeting")} · ${fila.nombre}`} alPulsar={() => marcar(fila, "reunion")} />],
            [t("letter"), <EstadoDeCarta key="c" estado={fila.correo} />],
          ] as const;

          return (
            <li key={fila.estudiante_id} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-tinta">{fila.nombre}</p>
                  <p className="text-meta">{[fila.programa, fila.grupo ? `${t("group")} ${fila.grupo}` : null].filter(Boolean).join(" · ") || "—"}</p>
                </div>
                <Cumplio cumplio={cumpleElMes({ ...fila, hizo_servicio: marcas.servicio, asistio_reunion: marcas.reunion })} />
              </div>
              {requisitos.map(([nombre, control]) => (
                <div key={nombre} className="flex min-h-11 items-center justify-between gap-3 text-sm text-tinta-2">
                  {nombre}
                  <span className="shrink-0">{control}</span>
                </div>
              ))}
            </li>
          );
        })}</Paginado>
      </ul>

      <div className="hidden overflow-x-auto md:block print:block">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="text-muted-foreground border-b text-left text-xs">
              <th className="w-10 py-2 font-medium">#</th>
              <th className="py-2 font-medium">{t("student")}</th>
              <th className="w-16 py-2 font-medium">{t("group")}</th>
              <th className="py-2 font-medium">{t("program")}</th>
              <th className="w-32 py-2 text-center font-medium">
                {t("service")}
              </th>
              <th className="w-32 py-2 text-center font-medium">
                {t("meeting")}
              </th>
              <th className="w-40 py-2 text-center font-medium">{t("letter")}</th>
              <th className="w-28 py-2 text-center font-medium">{t("fulfilled")}</th>
            </tr>
          </thead>

          <tbody className="divide-y">
            <Paginado>{filas.map((fila, indice) => {
              const marcas = estadoDe(fila);
              const ocupada = guardando === fila.estudiante_id;

              return (
                <tr key={fila.estudiante_id} className="hover:bg-muted/30">
                  <td className="text-muted-foreground py-2 text-xs">
                    {indice + 1}
                  </td>
                  <td className="py-2 font-medium">{fila.nombre}</td>
                  <td className="py-2 tabular-nums">{fila.grupo ?? "—"}</td>
                  <td className="text-muted-foreground py-2 text-xs">
                    {fila.programa ?? "—"}
                  </td>

                  <td className="py-2 text-center">
                    <Casilla
                      marcada={marcas.servicio}
                      excusada={fila.servicio_excusado}
                      ocupada={ocupada}
                      activa={puedeEscribir}
                      etiqueta={`${t("service")} · ${fila.nombre}`}
                      alPulsar={() => marcar(fila, "servicio")}
                    />
                  </td>

                  <td className="py-2 text-center">
                    <Casilla
                      marcada={marcas.reunion}
                      excusada={fila.reunion_excusada}
                      situacion={fila.reunion_situacion}
                      ocupada={ocupada}
                      activa={puedeEscribir}
                      etiqueta={`${t("meeting")} · ${fila.nombre}`}
                      alPulsar={() => marcar(fila, "reunion")}
                    />
                  </td>

                  {/* La carta no se marca: se deriva de lo que llegó al buzón. */}
                  <td className="py-2 text-center">
                    <EstadoDeCarta estado={fila.correo} />
                  </td>

                  <td className="py-2 text-center">
                    <Cumplio
                      cumplio={cumpleElMes({ ...fila, hizo_servicio: marcas.servicio, asistio_reunion: marcas.reunion })}
                    />
                  </td>
                </tr>
              );
            })}</Paginado>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Una celda de requisito: un badge (cumplido / pendiente) que ES el botón. Un clic lo marca o lo desmarca y
 * se guarda al instante. Es un `button` de verdad (foco y teclado), con `aria-pressed` y el nombre del
 * estudiante y del requisito en su etiqueta.
 */
function Casilla({
  marcada,
  excusada,
  situacion = "celebrada",
  ocupada,
  activa,
  etiqueta,
  alPulsar,
}: {
  marcada: boolean;
  excusada: boolean;
  /** Solo en la reunión: si aún no se celebra, o no la hay, no hay falta que mostrar. */
  situacion?: SituacionReunion;
  ocupada: boolean;
  activa: boolean;
  etiqueta: string;
  alPulsar: () => void;
}) {
  const t = useTranslations("monthlyServices");

  if (ocupada) {
    return <Loader2 aria-hidden className="mx-auto size-4 animate-spin text-tinta-2" />;
  }

  const estado = marcada ? "cumplio" : situacion === "sin_reunion" ? "no_aplica" : excusada ? "excusado" : situacion === "por_celebrar" ? "programada" : "pendiente";
  const nombre = { cumplio: t("yes"), excusado: t("excused"), pendiente: t("no"), programada: t("scheduled"), no_aplica: t("noMeeting") }[estado];

  return (
    <button
      type="button"
      onClick={alPulsar}
      disabled={!activa}
      aria-pressed={marcada}
      aria-label={etiqueta}
      className="inline-flex min-h-8 items-center rounded-full pointer-coarse:min-h-11 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
    >
      <StatusBadge status={estado} label={nombre} />
    </button>
  );
}

const ESTADO_DE_CARTA: Record<EstadoCarta, string> = {
  cumplio: "cumplio",
  en_revision: "en_revision",
  tardia: "pendiente",
  no_envio: "vencida",
  no_aplica: "inactivo",
};

/** Estado de la carta con su pastilla semántica (color + icono): no depende solo del color para entenderse. */
function EstadoDeCarta({ estado }: { estado: EstadoCarta }) {
  const t = useTranslations("monthlyServices");

  return <StatusBadge status={ESTADO_DE_CARTA[estado]} label={t(`letterStatus.${estado}`)} />;
}

/** Cumplió el mes: servicio, reunión y carta (si tiene patrocinador). */
function Cumplio({ cumplio }: { cumplio: boolean }) {
  const t = useTranslations("monthlyServices");

  return <StatusBadge status={cumplio ? "cumplio" : "vencida"} label={cumplio ? t("yes") : t("no")} />;
}

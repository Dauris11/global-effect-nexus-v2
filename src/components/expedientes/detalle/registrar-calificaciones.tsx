"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, Save, Search, TriangleAlert } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { CLASE_SELECT } from "@/components/universidades/formularios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { etiquetaPeriodo, leerEtiquetaPeriodo } from "@/lib/gradua";
import { compararPeriodos } from "@/lib/historial-academico";
import { LETRAS_SIN_PUNTUACION, RETIRADA } from "@/lib/indice-academico";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { registrarCalificaciones, type EstadoCalificaciones } from "@/server/universidades/calificaciones";
import type { EstadoMateria } from "@/server/universidades/consultas";

export type MateriaPorCalificar = {
  codigo: string;
  nombre: string;
  creditos: number;
  periodoSugerido: number | null;
  estado: EstadoMateria;
  letra?: string | null;
  periodo?: string | null;
  retiros?: number;
};

export type LetraDeUniversidad = { letra: string; puntos: number };

type FiltroMaterias = "por_dar" | "retomar" | "pendientes" | "todas";

const LETRAS_NO_NUMERICAS = new Set<string>([RETIRADA, ...LETRAS_SIN_PUNTUACION]);

const OTRO = "otro";
/** Marca de «lleva número»; el servidor guarda la nota como resultado. */
const CON_NUMERO = "N";

/**
 * Los períodos que se ofrecen de un toque: el de hoy, los cinco anteriores y los
 * que ya están en el récord del estudiante. Lo demás, con «Otro período».
 */
function opcionesDePeriodo(sugerido: { anio: number; ronda: number }, conocidos: readonly string[], rondas: number): string[] {
  const set = new Set(conocidos);
  let { anio, ronda } = sugerido;

  for (let i = 0; i < 6; i++) {
    set.add(etiquetaPeriodo(anio, ronda));
    ronda -= 1;
    if (ronda === 0) {
      ronda = rondas;
      anio -= 1;
    }
  }

  return [...set].filter((p) => leerEtiquetaPeriodo(p)).sort(compararPeriodos);
}

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Captura rápida de calificaciones por período: por defecto muestra tanto las
 * materias pendientes/cursando como las RETIRADAS y REPROBADAS para que puedan
 * volverse a cursar y recibir calificación al instante. Valida contra el pénsum
 * del estudiante y el reglamento de su universidad (todo o nada).
 */
export function RegistrarCalificaciones({
  estudianteId,
  materias,
  letras,
  letraMinima = "C",
  sobreCien = false,
  tienePensum = true,
  codigoInicial = "",
  periodoSugerido,
  rondas = 3,
  periodosConocidos = [],
  alTerminar,
}: {
  estudianteId: string;
  periodoSugerido: { anio: number; ronda: number };
  /** Períodos que tiene el año en su universidad. */
  rondas?: number;
  periodosConocidos?: readonly string[];
  materias: MateriaPorCalificar[];
  letras: LetraDeUniversidad[];
  letraMinima?: string;
  /** La universidad califica de 0 a 100: se pide el número y no una letra. */
  sobreCien?: boolean;
  tienePensum?: boolean;
  codigoInicial?: string;
  alTerminar?: () => void;
}) {
  const router = useRouter();
  const t = useTranslations("catalog.grades");
  const th = useTranslations("historialNotas");
  const opciones = useMemo(() => opcionesDePeriodo(periodoSugerido, periodosConocidos, rondas), [periodoSugerido, periodosConocidos, rondas]);
  const [elegido, setElegido] = useState(etiquetaPeriodo(periodoSugerido.anio, periodoSugerido.ronda));
  const [anio, setAnio] = useState(periodoSugerido.anio);
  const [ronda, setRonda] = useState(periodoSugerido.ronda);
  const elegirPeriodo = (valor: string) => {
    setElegido(valor);
    const p = leerEtiquetaPeriodo(valor);

    if (p) {
      setAnio(p.anio);
      setRonda(p.ronda);
    }
  };
  const [filtro, setFiltro] = useState<FiltroMaterias>("por_dar");
  const [buscar, setBuscar] = useState(codigoInicial);
  const [notas, setNotas] = useState<Record<string, { letra: string; nota: string }>>({});
  const [estado, enviar, enviando] = useActionState<EstadoCalificaciones, FormData>(async (previo, datos) => {
    const r = await registrarCalificaciones(previo, datos);

    if (r.estado === "ok") {
      setNotas({});
      router.refresh();
      alTerminar?.();
    }

    return r;
  }, { estado: "inicial" });

  const puntosMinimos = useMemo(() => {
    const encontrada = letras.find((l) => l.letra.toUpperCase() === letraMinima.toUpperCase());

    return encontrada?.puntos ?? 2;
  }, [letras, letraMinima]);

  const faltan = materias.filter((m) => m.estado !== "aprobada").length;
  const visibles = useMemo(() => {
    const q = sinAcentos(buscar).trim();

    return materias
      .filter((m) => {
        if (filtro === "retomar") return m.estado === "retirada" || m.estado === "reprobada";
        if (filtro === "pendientes") return m.estado === "pendiente" || m.estado === "cursando";
        if (filtro === "por_dar") return m.estado !== "aprobada";

        return true;
      })
      .filter((m) => !q || sinAcentos(`${m.codigo} ${m.nombre}`).includes(q))
      .sort((a, b) => {
        // Las retiradas y reprobadas primero al abrir por defecto si coinciden en período, o por período sugerido.
        const pa = a.estado === "retirada" || a.estado === "reprobada" ? 0 : 1;
        const pb = b.estado === "retirada" || b.estado === "reprobada" ? 0 : 1;

        return pa - pb || (a.periodoSugerido ?? 99) - (b.periodoSugerido ?? 99) || a.codigo.localeCompare(b.codigo);
      });
  }, [materias, filtro, buscar]);

  const puestas = Object.entries(notas).filter(([, v]) => v.letra);
  const faltaNumero = sobreCien && puestas.some(([, v]) => v.letra === CON_NUMERO && !v.nota.trim());
  const lista = puestas
    .map(([codigo, v]) => `${codigo};${v.letra};${LETRAS_NO_NUMERICAS.has(v.letra.toUpperCase()) ? "" : v.nota}`)
    .join("\n");

  const poner = (codigo: string, cambio: Partial<{ letra: string; nota: string }>) =>
    setNotas((n) => {
      const previo = n[codigo] ?? { letra: "", nota: "" };
      const siguiente = { ...previo, ...cambio };

      if (cambio.letra !== undefined && LETRAS_NO_NUMERICAS.has(cambio.letra.toUpperCase())) {
        siguiente.nota = "";
      }

      return { ...n, [codigo]: siguiente };
    });

  if (!tienePensum || letras.length === 0) {
    return (
      <div className="space-y-3 rounded-card border border-linea bg-card p-5">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-status-warning-fg" />
          <div className="space-y-1">
            <p className="font-semibold">{t("noPensumTitle")}</p>
            <p className="texto-meta">{t("noPensumHint")}</p>
          </div>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href={`/estudiantes/expedientes/${estudianteId}?editar=1`}>{t("goToEdit")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={enviar} className="space-y-5">
      <input type="hidden" name="estudiante" value={estudianteId} />
      <input type="hidden" name="periodo" value={`${anio}-${ronda}`} />
      <input type="hidden" name="lista" value={lista} />

      <section className="space-y-2">
        <h3 className="texto-titulo-tarjeta">{t("step1")}</h3>
        <div className="space-y-1.5">
          <Label htmlFor="cal-periodo">{th("register.period")}</Label>
          <select id="cal-periodo" value={elegido} onChange={(e) => elegirPeriodo(e.target.value)} className={CLASE_SELECT}>
            {opciones.map((p) => <option key={p} value={p}>{p}</option>)}
            <option value={OTRO}>{th("register.otherPeriod")}</option>
          </select>
        </div>
        {elegido === OTRO && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cal-anio">{t("year")}</Label>
              <Input id="cal-anio" type="number" inputMode="numeric" min={2000} max={periodoSugerido.anio + 1} value={anio} onChange={(e) => setAnio(Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cal-ronda">{t(rondas === 4 ? "termQuarter" : "term")}</Label>
              <select id="cal-ronda" value={ronda} onChange={(e) => setRonda(Number(e.target.value))} className={CLASE_SELECT}>
                {Array.from({ length: rondas }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{t(rondas === 4 ? "termOptionQuarter" : "termOption", { n })}</option>)}
              </select>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="texto-titulo-tarjeta">{t("step2")}</h3>
        <p className="texto-meta">{faltan > 0 ? t("missing", { count: faltan }) : t("nothingMissing")}</p>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tinta-3" />
            <Input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="pl-9" />
          </div>
          <select aria-label={t("filterLabel")} value={filtro} onChange={(e) => setFiltro(e.target.value as FiltroMaterias)} className={CLASE_SELECT}>
            <option value="por_dar">{t("filters.por_dar")}</option>
            <option value="retomar">{t("filters.retomar")}</option>
            <option value="pendientes">{t("filters.pendientes")}</option>
            <option value="todas">{t("filters.todas")}</option>
          </select>
        </div>

        {visibles.length === 0 ? (
          <p className="texto-meta">{t("noMatches")}</p>
        ) : (
          <ul className="max-h-[24rem] divide-y divide-linea overflow-y-auto rounded-control border border-linea">
            {visibles.map((m) => {
              const actual = notas[m.codigo];
              const esRetomar = m.estado === "retirada" || m.estado === "reprobada";
              const mostrarNota = Boolean(actual?.letra) && !LETRAS_NO_NUMERICAS.has(actual.letra.toUpperCase());

              return (
                <li key={m.codigo} className="flex flex-wrap items-center gap-3 p-3">
                  <div className="min-w-48 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{m.nombre}</p>
                      <StatusBadge status={m.estado} />
                    </div>
                    <p className="texto-meta flex flex-wrap items-center gap-x-2">
                      <span>{m.codigo} · {t("credits", { count: m.creditos })}</span>
                      {esRetomar && m.periodo && m.letra && (
                        <span>· {t("retakeHint", { period: m.periodo, letter: m.letra })}</span>
                      )}
                      {(m.retiros ?? 0) >= 2 && (
                        <span className="inline-flex items-center gap-1 font-medium text-status-warning-fg">
                          <TriangleAlert className="size-4" aria-hidden />
                          {t("withdrawalsLimit", { count: m.retiros ?? 0 })}
                        </span>
                      )}
                    </p>
                  </div>
                  <select
                    aria-label={t("gradeFor", { subject: m.nombre })}
                    value={actual?.letra ?? ""}
                    onChange={(e) => poner(m.codigo, { letra: e.target.value })}
                    className={`${CLASE_SELECT} w-52`}
                  >
                    <option value="">{t("noGrade")}</option>
                    {sobreCien && <option value={CON_NUMERO}>{t("scoreOption")}</option>}
                    {!sobreCien && letras.map((l) => (
                      <option key={l.letra} value={l.letra}>
                        {l.puntos < puntosMinimos
                          ? t("letterFailed", { letter: l.letra, points: l.puntos })
                          : t("letterOption", { letter: l.letra, points: l.puntos })}
                      </option>
                    ))}
                    <option value="R">{t("withdrawnOption")}</option>
                    <option value="P">{t("letterP")}</option>
                    <option value="NP">{t("letterNP")}</option>
                    <option value="I">{t("letterI")}</option>
                    <option value="IT">{t("letterIT")}</option>
                  </select>
                  {mostrarNota && (
                    <Input
                      aria-label={t("scoreFor", { subject: m.nombre })}
                      inputMode="decimal"
                      placeholder={t(sobreCien ? "scoreRequired" : "score")}
                      value={actual?.nota ?? ""}
                      onChange={(e) => poner(m.codigo, { nota: e.target.value })}
                      className="w-28"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {estado.estado === "ok" && (
        <p role="status" className="flex items-start gap-2 text-sm font-medium">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-marca-700" />
          {t("saved", { count: estado.guardadas ?? 0 })}
        </p>
      )}
      {estado.estado !== "inicial" && estado.estado !== "ok" && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>{t(`errors.${estado.estado}`)}</span>
        </p>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={enviando || puestas.length === 0 || faltaNumero} className="w-full sm:w-auto">
          {enviando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {puestas.length === 0 ? t("saveNone") : t("saveCount", { count: puestas.length })}
        </Button>
      </div>
    </form>
  );
}

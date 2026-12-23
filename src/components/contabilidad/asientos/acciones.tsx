"use client";

import {
  createContext,
  useActionState,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { CheckCheck, Loader2, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { AvisoError, AvisoOk } from "@/components/contabilidad/comun";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MOTIVO_MINIMO } from "@/lib/contabilidad/asientos";
import {
  procesarAsientos,
  revertirAsiento,
  type EstadoAccionAsiento,
} from "@/server/contabilidad/asientos/acciones";

const INICIAL: EstadoAccionAsiento = { estado: "inicial" };

function useError(estado: EstadoAccionAsiento): string | null {
  const t = useTranslations("contab.asientos.error");
  return estado.estado === "inicial" || estado.estado === "ok" ? null : t(estado.estado);
}

/**
 * Revertir con motivo, en un diálogo aparte para que no sea un clic al
 * pasar. El botón de confirmar espera al motivo mínimo; el servidor lo
 * vuelve a exigir.
 */
export function DialogoRevertir({
  id,
  numero,
  periodoCerrado,
  compacto = false,
}: {
  id: string;
  numero: string;
  periodoCerrado: boolean;
  /** Botón de icono para la fila de la lista; el nombre accesible sigue siendo «Revertir». */
  compacto?: boolean;
}) {
  const t = useTranslations("contab.asientos.revertir");
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [estado, enviar, enviando] = useActionState(revertirAsiento, INICIAL);
  const error = useError(estado);

  return (
    <Dialog open={abierto && estado.estado !== "ok"} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        {compacto ? (
          <Button variant="ghost" size="icon" aria-label={`${t("boton")} ${numero}`} title={t("boton")}>
            <Undo2 />
          </Button>
        ) : (
          <Button variant="outline">
            <Undo2 className="size-4" />
            {t("boton")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("titulo", { numero })}</DialogTitle>
        </DialogHeader>
        <form action={enviar} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          {periodoCerrado && <p className="texto-meta">{t("cerradoAviso")}</p>}
          <div className="space-y-1.5">
            <Label htmlFor="motivo" className="text-sm font-medium">
              {t("motivo")}
            </Label>
            <Textarea
              id="motivo"
              name="motivo"
              required
              minLength={MOTIVO_MINIMO}
              maxLength={500}
              rows={3}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </div>
          {error && <AvisoError>{error}</AvisoError>}
          <DialogFooter>
            <Button
              type="submit"
              variant="destructive"
              disabled={enviando || motivo.trim().length < MOTIVO_MINIMO}
            >
              {enviando ? <Loader2 className="size-4 animate-spin" /> : <Undo2 className="size-4" />}
              {t("confirmar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Procesar un asiento desde su ficha o panel lateral. */
export function BotonProcesar({ id }: { id: string }) {
  const t = useTranslations("contab.asientos.procesar");
  const [estado, enviar, enviando] = useActionState(procesarAsientos, INICIAL);
  const error = useError(estado);

  return (
    <form action={enviar} className="space-y-3">
      <input type="hidden" name="ids" value={id} />
      <Button type="submit" cargando={enviando}>
        {enviando ? <Loader2 className="size-4 animate-spin" /> : <CheckCheck className="size-4" />}
        {t("boton")}
      </Button>
      {error && <AvisoError>{error}</AvisoError>}
    </form>
  );
}

// ── Selección múltiple para procesar asientos ──────────────────────────

type ContextoSeleccion = {
  seleccionados: ReadonlySet<string>;
  pendientesIds: readonly string[];
  alternar: (id: string) => void;
  alternarTodos: () => void;
};

const ContextoSeleccionAsientos = createContext<ContextoSeleccion | null>(null);

/**
 * Envuelve la lista de asientos con selección múltiple controlada por contexto:
 * las casillas viven en la última columna de la tabla (y en tarjetas móviles)
 * y se envían juntas al pulsar «Procesar seleccionados».
 */
export function FormularioProcesar({
  pendientesIds,
  children,
}: {
  pendientesIds: string[];
  children: React.ReactNode;
}) {
  const t = useTranslations("contab.asientos.procesar");
  const [estado, enviar, enviando] = useActionState(procesarAsientos, INICIAL);
  const [seleccionadosRaw, setSeleccionadosRaw] = useState<Set<string>>(() => new Set());
  const error = useError(estado);

  // Filtrar en render contra los IDs pendientes visibles evita efectos y limpia
  // automáticamente cualquier asiento que ya pasó a procesado tras revalidar.
  const pendientesSet = new Set(pendientesIds);
  const seleccionados = new Set<string>();
  for (const id of seleccionadosRaw) {
    if (pendientesSet.has(id)) seleccionados.add(id);
  }

  const alternar = (id: string) => {
    setSeleccionadosRaw((prev) => {
      const siguiente = new Set<string>();
      for (const item of prev) {
        if (pendientesSet.has(item)) siguiente.add(item);
      }
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  };

  const alternarTodos = () => {
    setSeleccionadosRaw(() => {
      if (seleccionados.size === pendientesIds.length && pendientesIds.length > 0) {
        return new Set();
      }
      return new Set(pendientesIds);
    });
  };

  const totalSel = seleccionados.size;

  return (
    <ContextoSeleccionAsientos.Provider
      value={{ seleccionados, pendientesIds, alternar, alternarTodos }}
    >
      <form action={enviar} className="space-y-3">
        {[...seleccionados].map((id) => (
          <input key={id} type="hidden" name="ids" value={id} />
        ))}

        <div className="flex flex-wrap items-center justify-end gap-3">
          {estado.estado === "ok" && <AvisoOk>{estado.propios ? t("okMenosPropios", { n: estado.propios }) : t("ok")}</AvisoOk>}
          {totalSel > 0 && (
            <span className="text-xs font-medium text-tinta-2 tabular-nums">
              {t("conteoSeleccionados", { n: totalSel })}
            </span>
          )}
          <Button
            type="submit"
            variant={totalSel > 0 ? "default" : "secondary"}
            disabled={totalSel === 0 || enviando}
            cargando={enviando}
          >
            {enviando ? <Loader2 className="size-4 animate-spin" /> : <CheckCheck className="size-4" />}
            {totalSel > 0 ? `${t("seleccionados")} (${totalSel})` : t("seleccionados")}
          </Button>
        </div>

        {error && <AvisoError>{error}</AvisoError>}
        {children}
      </form>
    </ContextoSeleccionAsientos.Provider>
  );
}

/** Casilla de cabecera en la última columna para marcar/desmarcar todos los pendientes visibles. */
export function CasillaSeleccionTodos() {
  const ctx = useContext(ContextoSeleccionAsientos);
  const t = useTranslations("contab.asientos.procesar");
  const ref = useRef<HTMLInputElement>(null);

  const total = ctx?.pendientesIds.length ?? 0;
  const marcados = ctx?.seleccionados.size ?? 0;
  const todos = total > 0 && marcados === total;
  const parcial = marcados > 0 && marcados < total;

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = parcial;
    }
  }, [parcial]);

  if (!ctx || total === 0) return null;

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={todos}
      onChange={ctx.alternarTodos}
      aria-label={t("seleccionarTodos")}
      title={t("seleccionarTodos")}
      className="size-4 cursor-pointer accent-marca-500 align-middle"
    />
  );
}

/** Casilla en la última columna de cada fila pendiente para procesamiento múltiple. */
export function CasillaSeleccionAsiento({ id, numero }: { id: string; numero: string }) {
  const ctx = useContext(ContextoSeleccionAsientos);
  const t = useTranslations("contab.asientos.procesar");

  if (!ctx) return null;

  const marcado = ctx.seleccionados.has(id);

  return (
    <input
      type="checkbox"
      checked={marcado}
      onChange={() => ctx.alternar(id)}
      onClick={(e) => e.stopPropagation()}
      aria-label={t("seleccionarUno", { numero })}
      title={t("seleccionarUno", { numero })}
      className="size-4 cursor-pointer accent-marca-500 align-middle"
    />
  );
}

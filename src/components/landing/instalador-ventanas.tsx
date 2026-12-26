import Image from "next/image";

import { ArrowRight, FileDown, Folder, Hand, ShieldAlert, Trash2, X } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/**
 * Las ventanas que Windows y macOS enseñan al instalar, dibujadas en pequeño. Son un ensayo: el botón que late es el que hay
 * que pulsar de verdad, y aquí pasa al siguiente. Siempre claras, también en modo oscuro, como un recorte de pantalla.
 */
export type TextosVentana = Record<
  | "abrir" | "protegio" | "protegioDetalle" | "masInfo" | "editor" | "ejecutar" | "noEjecutar"
  | "aplicaciones" | "noAbierto" | "noAbiertoDetalle" | "listo" | "papelera" | "privacidad" | "bloqueada" | "igualmente" | "entrar",
  string
>;

type Props = { paso: number; t: TextosVentana; alPulsar: () => void };

const NOMBRE = "Portal GlobalEffect";
const MARCO = "w-full max-w-[420px] overflow-hidden rounded-control bg-white text-brand-950 shadow-elevada";

export function VentanaWindows({ paso, t, alPulsar }: Props) {
  if (paso === 0) return <Archivo nombre="Portal-GlobalEffect-Windows.exe" t={t} alPulsar={alPulsar} />;
  if (paso === 3) return <Dentro t={t} />;

  return (
    <div className="flex min-h-[250px] w-full max-w-[420px] flex-col rounded-[4px] bg-brand-900 p-6 text-white shadow-elevada ring-1 ring-white/25">
      <p className="text-xl font-semibold md:text-2xl">{t.protegio}</p>
      <p className="mt-3 text-sm text-white/85">{t.protegioDetalle}</p>
      {paso === 1 ? (
        <Pulsable alPulsar={alPulsar} className="mt-4 self-start rounded-[4px] py-1 text-sm font-semibold underline underline-offset-4">
          {t.masInfo}
        </Pulsable>
      ) : (
        <p className="mt-4 text-sm text-white/85">{t.editor}</p>
      )}
      <div className="mt-auto flex justify-end gap-3 pt-6">
        {paso === 2 && (
          <Pulsable alPulsar={alPulsar} className="border-2 border-white bg-white px-3 py-2 text-sm font-semibold text-brand-950">
            {t.ejecutar}
          </Pulsable>
        )}
        <span aria-hidden className="border-2 border-white/40 px-3 py-2 text-sm text-white/60">
          {t.noEjecutar}
        </span>
      </div>
    </div>
  );
}

export function VentanaMac({ paso, t, alPulsar }: Props) {
  if (paso === 0) {
    return (
      <div className={MARCO}>
        <Semaforo titulo={NOMBRE} />
        <button
          type="button"
          onClick={alPulsar}
          aria-label={`${NOMBRE} → ${t.aplicaciones}`}
          className="flex w-full items-center justify-center gap-5 px-4 py-10 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none focus-visible:ring-inset"
        >
          <span className="arrastra relative">
            <IconoApp lado={72} />
            <Hand aria-hidden className="absolute -right-2 -bottom-3 size-6 fill-white" />
          </span>
          <ArrowRight aria-hidden className="size-7 text-brand-950/65" />
          <span className="flex flex-col items-center gap-1 text-xs font-medium">
            <Folder aria-hidden className="size-[72px] fill-brand-300 stroke-brand-500 stroke-1" />
            {t.aplicaciones}
          </span>
        </button>
      </div>
    );
  }
  if (paso === 1) {
    return (
      <div className="flex w-full max-w-[270px] flex-col items-center gap-3 rounded-card bg-white p-5 text-center text-brand-950 shadow-elevada">
        <ShieldAlert aria-hidden className="size-11 text-mango-500" />
        <p className="font-bold">{t.noAbierto}</p>
        <p className="text-xs text-brand-950/65">{t.noAbiertoDetalle}</p>
        <Pulsable alPulsar={alPulsar} className="mt-1 w-full rounded-control bg-brand-500 py-2 text-sm font-semibold text-brand-950">
          {t.listo}
        </Pulsable>
        <span aria-hidden className="flex w-full items-center justify-center gap-1.5 rounded-control bg-brand-950/[0.07] py-2 text-sm text-brand-950/65 line-through">
          <Trash2 className="size-4" />
          {t.papelera}
        </span>
      </div>
    );
  }
  if (paso === 2) {
    return (
      <div className={MARCO}>
        <Semaforo titulo={t.privacidad} />
        <div className="space-y-3 p-5">
          <span aria-hidden className="block h-9 rounded-control bg-brand-950/[0.07]" />
          <span aria-hidden className="block h-9 rounded-control bg-brand-950/[0.07]" />
          <div className="flex items-center gap-3 rounded-control bg-brand-950/[0.07] p-3">
            <IconoApp lado={36} />
            <p className="min-w-0 flex-1 text-xs">{t.bloqueada}</p>
            <Pulsable alPulsar={alPulsar} className="shrink-0 rounded-[8px] bg-brand-500 px-3 py-2 text-xs font-semibold text-brand-950">
              {t.igualmente}
            </Pulsable>
          </div>
        </div>
      </div>
    );
  }
  return <Dentro t={t} mac />;
}

/** La descarga recién bajada, en la esquina del navegador. */
function Archivo({ nombre, t, alPulsar }: { nombre: string; t: TextosVentana; alPulsar: () => void }) {
  return (
    <div className={MARCO}>
      <div aria-hidden className="flex items-center gap-2 bg-brand-950/[0.07] px-4 py-3">
        <span className="h-6 flex-1 rounded-full bg-white" />
        <FileDown className="size-5 text-brand-500" />
      </div>
      <div className="flex items-center gap-3 p-5">
        <IconoApp lado={44} />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{nombre}</p>
        <Pulsable alPulsar={alPulsar} className="rounded-control bg-brand-500 px-4 py-2 text-sm font-semibold text-brand-950">
          {t.abrir}
        </Pulsable>
      </div>
    </div>
  );
}

function Dentro({ t, mac }: { t: TextosVentana; mac?: boolean }) {
  return (
    <div className={MARCO}>
      {mac ? (
        <Semaforo titulo={NOMBRE} />
      ) : (
        <div aria-hidden className="flex items-center gap-2 bg-brand-950/[0.07] px-4 py-2.5 text-xs font-medium">
          <IconoApp lado={18} />
          <span className="flex-1">{NOMBRE}</span>
          <X className="size-4" />
        </div>
      )}
      <div className="flex flex-col items-center gap-4 py-9">
        <IconoApp lado={80} />
        <p className="font-bold">{t.entrar}</p>
        <span aria-hidden className="h-2.5 w-44 rounded-full bg-brand-950/[0.07]" />
        <span aria-hidden className="h-2.5 w-44 rounded-full bg-brand-500" />
      </div>
    </div>
  );
}

function Semaforo({ titulo }: { titulo: string }) {
  return (
    <div aria-hidden className="relative flex items-center gap-1.5 bg-brand-950/[0.07] px-4 py-3 text-xs font-semibold">
      <i className="size-2.5 rounded-full bg-coral-500" />
      <i className="size-2.5 rounded-full bg-mango-500" />
      <i className="size-2.5 rounded-full bg-menta-500" />
      <span className="absolute inset-x-0 text-center">{titulo}</span>
    </div>
  );
}

const IconoApp = ({ lado }: { lado: number }) => (
  <Image src="/media/landing/icono-app.webp" alt="" width={lado} height={lado} className="shrink-0" />
);

/** Lo que hay que pulsar: late para que se vea sin leer. */
function Pulsable({ alPulsar, className, children }: { alPulsar: () => void; className: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={alPulsar} className={cn("instalador-late focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current", className)}>
      {children}
    </button>
  );
}

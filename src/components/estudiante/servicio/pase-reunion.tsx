import QRCode from "qrcode";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { Card } from "@/components/ui/card";
import { BLANCO, TINTA } from "@/lib/paleta";
import { textoDelPase, type EstadoReunion, type ReunionMensual } from "@/lib/servicio-mensual";

/**
 * La reunión que le toca al estudiante y su pase. El QR se dibuja en el servidor: sale en la primera carga, también con
 * mala señal. Lleva solo un código al azar, ni su nombre ni su cédula.
 */
export async function PaseReunion({ reunion, cuando, estado, etiquetaEstado, codigo }: { reunion: ReunionMensual; cuando: string; estado: EstadoReunion; etiquetaEstado: string; codigo: string | null }) {
  const t = await getTranslations("servicioMensual.pase");
  const nota = codigo ? "muestra" : ({ cumplio: "asististe", excusado: "excusado", pendiente: "faltaste" } as const)[estado as "cumplio"];
  const imagen = codigo ? await QRCode.toDataURL(textoDelPase(codigo), { width: 640, margin: 2, color: { dark: TINTA, light: BLANCO }, errorCorrectionLevel: "M" }) : null;

  return (
    <section aria-labelledby="pase-titulo">
      <Card className="grid items-center gap-6 p-5 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="pase-titulo" className="text-section font-semibold">
              {t("titulo")}
            </h2>
            <StatusBadge status={estado} label={etiquetaEstado} />
          </div>
          <p className="text-body font-medium">{cuando}</p>
          {reunion.descripcion && <p className="text-body whitespace-pre-line text-tinta-2">{reunion.descripcion}</p>}
          {nota && <p className="text-meta">{t(nota)}</p>}
        </div>
        {imagen && (
          // eslint-disable-next-line @next/next/no-img-element -- imagen generada aquí mismo
          <img src={imagen} alt={t("alt")} className="mx-auto w-64 rounded-control border border-linea" />
        )}
      </Card>
    </section>
  );
}

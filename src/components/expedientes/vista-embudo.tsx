import { NextIntlClientProvider } from "next-intl";

import { PasoEnLote } from "@/components/expedientes/paso-en-lote";
import { TableroReclutamiento } from "@/components/expedientes/tablero-reclutamiento";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { academiasParaSelector } from "@/server/academias/consultas";
import { tableroEmbudo } from "@/server/expedientes/embudo";

/**
 * El camino de reclutado a becado activo dentro de Expedientes (antes la pestaña «Reclutamiento», 20 dic 2026):
 * como tablero por etapas o, para quien puede mover, como paso en lote. Quien llama ya exigió `expedientes.leer`;
 * mover lo vuelven a exigir las acciones (`expedientes.escribir`).
 */
export async function VistaEmbudo({ enLote, puedeMover }: { enLote: boolean; puedeMover: boolean }) {
  const [tarjetas, mensajes, academias] = await Promise.all([
    tableroEmbudo(),
    mensajesCliente(["records", "appUi"]),
    enLote ? academiasParaSelector() : Promise.resolve([]),
  ]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      {enLote ? (
        <PasoEnLote tarjetas={tarjetas} academias={academias.filter((a) => a.estado !== "inactiva").map(({ id, nombre }) => ({ id, nombre }))} />
      ) : (
        <TableroReclutamiento tarjetas={tarjetas} puedeMover={puedeMover} />
      )}
    </NextIntlClientProvider>
  );
}

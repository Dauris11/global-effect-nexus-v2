import type { Metadata } from "next";
import { Wallet } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { FormularioCaja } from "@/components/contabilidad/cajas/formulario-caja";
import { ModalSolicitudesCaja } from "@/components/contabilidad/cajas/modal-solicitudes-caja";
import { TarjetaCaja } from "@/components/contabilidad/cajas/tarjeta-caja";
import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import {
  cuentasAuxiliaresDeActivo,
  cuentasConSaldo,
} from "@/server/contabilidad/bancos/consultas";
import { listarCajas } from "@/server/contabilidad/cajas/consultas";
import { listarSolicitudesFondoPendientes } from "@/server/contabilidad/pasaje/consultas";
import { listarUsuariosSolicitantes } from "@/server/contabilidad/proveedores/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contab.cajas" });
  return { title: t("titulo") };
}

export default async function PaginaCajas({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("contabilidad.leer");
  const puedeCrear = usuarioTienePermiso(usuario, "contabilidad.configurar");
  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");

  const [t, cajas, responsables, cuentasContables, cuentasBancoRaw, solicitudesFondo, mensajes] =
    await Promise.all([
      getTranslations({ locale, namespace: "contab.cajas" }),
      listarCajas(),
      listarUsuariosSolicitantes(),
      puedeCrear ? cuentasAuxiliaresDeActivo() : Promise.resolve([]),
      cuentasConSaldo(),
      listarSolicitudesFondoPendientes(),
      mensajesCliente(["contab", "common"]),
    ]);

  const cuentasBancarias = cuentasBancoRaw
    .filter((b) => b.estado === "activa")
    .map((b) => ({
      id: b.id,
      nombre: b.nombre,
      banco: b.banco,
      numero: b.numero,
      moneda: b.moneda,
    }));

  return (
    <div className="space-y-6 animate-entrada">
      <EncabezadoPagina
        titulo={t("titulo")}
        acciones={
          <div className="flex flex-wrap items-center gap-2.5">
            <NextIntlClientProvider messages={mensajes}>
              <ModalSolicitudesCaja
                solicitudes={solicitudesFondo}
                puedeGestionar={usuarioTienePermiso(usuario, "contabilidad.aprobar")}
              />
            </NextIntlClientProvider>
            {puedeCrear && (
              <FormularioCaja
                responsables={responsables}
                cuentasContables={cuentasContables}
                cuentasBancarias={cuentasBancarias}
                usuarioActualId={usuario.id}
              />
            )}
          </div>
        }
      />
      {cajas.length === 0 ? (
        <EstadoVacio icono={Wallet} titulo={t("vacio")} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cajas.map((caja) => (
            <TarjetaCaja
              key={caja.id}
              caja={caja}
              usuarios={responsables}
              cuentasBancarias={cuentasBancarias}
              usuarioActualId={usuario.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}

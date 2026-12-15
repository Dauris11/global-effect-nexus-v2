import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ChevronLeft,
  CreditCard,
  FilePlus,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  User,
} from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Dato, Monto } from "@/components/contabilidad/comun";
import { FormularioCuentaProveedor } from "@/components/contabilidad/proveedores/formularios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { formatearIdentificacion } from "@/lib/contabilidad/identificacion";
import { fechaDdMmYyyy } from "@/lib/fechas";
import { INSIGNIA_SEMAFORO } from "@/lib/paleta";
import { usuarioTienePermiso } from "@/lib/rbac";
import {
  cuentasDeProveedor,
  estadoDeCuenta,
  facturasDeProveedor,
  proveedorPorId,
} from "@/server/contabilidad/proveedores/consultas";

import { Paginado } from "@/components/app/paginado";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const p = await proveedorPorId(id);
  return { title: p ? p.nombre : "Proveedor" };
}

export default async function PaginaDetalleProveedor({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const usuario = await requerirPermiso("contabilidad.leer");

  const [t, tc, proveedor, cuentas, facturas, estado] = await Promise.all([
    getTranslations({ locale, namespace: "contab.proveedor" }),
    getTranslations({ locale, namespace: "contab" }),
    proveedorPorId(id),
    cuentasDeProveedor(id),
    facturasDeProveedor(id),
    estadoDeCuenta(id),
  ]);

  if (!proveedor) notFound();

  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");
  const puedeConfigurar = usuarioTienePermiso(usuario, "contabilidad.configurar");

  return (
    <div className="space-y-8 animate-entrada">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-3 mb-2 text-tinta-2">
          <Link href="/contabilidad/proveedores">
            <ChevronLeft className="size-4" />
            {t("volver")}
          </Link>
        </Button>
        <EncabezadoPagina
          antetitulo={tc(`tipoProveedor.${proveedor.tipo}` as never)}
          titulo={proveedor.nombre}
          acciones={
            <div className="flex flex-wrap items-center gap-2">
              {puedeRegistrar && (
                <>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/contabilidad/proveedores/${id}/editar`}>
                      <Pencil className="size-4" />
                      {t("editar")}
                    </Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link href={`/contabilidad/facturas/nueva?proveedor=${id}`}>
                      <FilePlus className="size-4" />
                      {t("nuevaFactura")}
                    </Link>
                  </Button>
                </>
              )}
            </div>
          }
        />
      </div>

      {/* Datos generales */}
      <section className="rounded-tarjeta border border-linea bg-background p-6">
        <h2 className="texto-titulo-seccion mb-4">{t("datos")}</h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Dato etiqueta="RNC / Cédula">
            <span className="font-mono">{formatearIdentificacion(proveedor.identificacion)}</span>
          </Dato>
          {proveedor.nombre_comercial && (
            <Dato etiqueta={tc("proveedorForm.nombreComercial")}>{proveedor.nombre_comercial}</Dato>
          )}
          <Dato etiqueta={tc("proveedorForm.proposito")}>
            {tc(`propositoProveedor.${proveedor.proposito}` as never)}
          </Dato>
          <Dato etiqueta="Estado">
            <Badge
              className={proveedor.estado === "activo" ? undefined : INSIGNIA_SEMAFORO.alerta}
              variant={proveedor.estado === "activo" ? "neutra" : undefined}
            >
              {tc(`estadoProveedor.${proveedor.estado}` as never)}
            </Badge>
          </Dato>
          <Dato etiqueta="Condiciones de pago">
            {proveedor.condiciones_pago_dias} días
          </Dato>
          {proveedor.actividad_economica && (
            <Dato etiqueta={tc("proveedorForm.actividadEconomica")}>
              {proveedor.actividad_economica}
            </Dato>
          )}
          {proveedor.administracion_local && (
            <Dato etiqueta={tc("proveedorForm.administracionLocal")}>
              {proveedor.administracion_local}
            </Dato>
          )}
          {proveedor.contacto && (
            <Dato etiqueta="Persona de contacto">
              <span className="flex items-center gap-1.5">
                <User className="size-4 text-tinta-2 shrink-0" />
                {proveedor.contacto}
              </span>
            </Dato>
          )}
          {proveedor.telefono && (
            <Dato etiqueta="Teléfono">
              <span className="flex items-center gap-1.5">
                <Phone className="size-4 text-tinta-2 shrink-0" />
                <a href={`tel:${proveedor.telefono}`} className="hover:underline">{proveedor.telefono}</a>
              </span>
            </Dato>
          )}
          {proveedor.email && (
            <Dato etiqueta="Correo electrónico">
              <span className="flex items-center gap-1.5">
                <Mail className="size-4 text-tinta-2 shrink-0" />
                <a href={`mailto:${proveedor.email}`} className="hover:underline">{proveedor.email}</a>
              </span>
            </Dato>
          )}
          {proveedor.direccion && (
            <Dato etiqueta="Dirección">
              <span className="flex items-start gap-1.5">
                <MapPin className="size-4 text-tinta-2 shrink-0 mt-0.5" />
                {proveedor.direccion}
              </span>
            </Dato>
          )}
        </dl>
      </section>

      {/* Facturas */}
      <section className="rounded-tarjeta border border-linea bg-background p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="texto-titulo-seccion flex items-center gap-2">
            <FileText className="size-5 text-tinta-2" />
            {t("facturas")}
          </h2>
          {puedeRegistrar && (
            <Button asChild size="sm" variant="outline">
              <Link href={`/contabilidad/facturas/nueva?proveedor=${id}`}>
                <FilePlus className="size-4" />
                {t("nuevaFactura")}
              </Link>
            </Button>
          )}
        </div>

        {facturas.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("facturasVacio")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-linea text-xs text-tinta-2 uppercase">
                <tr>
                  <th className="pb-2 pr-3">{t("colNumeroNcf")}</th>
                  <th className="pb-2 pr-3">{t("concepto")}</th>
                  <th className="pb-2 pr-3">{t("colEmision")}</th>
                  <th className="pb-2 pr-3">{t("colVencimiento")}</th>
                  <th className="pb-2 pr-3 text-right">{t("colNeto")}</th>
                  <th className="pb-2 pr-3 text-right">{t("saldo")}</th>
                  <th className="pb-2 text-center">{t("colEstado")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                <Paginado>{facturas.map((f) => (
                  <tr key={f.id} className="hover:bg-superficie/60 transition-colors">
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <Link
                        href={`/contabilidad/facturas/${f.id}`}
                        className="font-medium text-marca-700 hover:underline block"
                      >
                        FP-{String(f.numero).padStart(6, "0")}
                      </Link>
                      {f.ncf && <span className="font-mono text-xs text-tinta-2">{f.ncf}</span>}
                    </td>
                    <td className="py-2.5 pr-3 max-w-64 truncate text-tinta" title={f.concepto}>
                      {f.concepto}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-xs tabular-nums text-tinta-2">{fechaDdMmYyyy(f.fecha_emision)}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-xs tabular-nums text-tinta-2">{fechaDdMmYyyy(f.fecha_vencimiento)}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-right font-medium">
                      <Monto valor={f.neto} moneda={f.moneda} />
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-right font-semibold">
                      {f.saldo !== null ? (
                        <Monto
                          valor={f.saldo}
                          moneda={f.moneda}
                          className={Number(f.saldo) > 0 ? "text-marca-700" : "text-tinta-2"}
                        />
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2.5 text-center">
                      <Badge
                        className={
                          f.estado === "aprobada"
                            ? INSIGNIA_SEMAFORO.dentro
                            : f.estado === "anulada"
                            ? INSIGNIA_SEMAFORO.alerta
                            : undefined
                        }
                        variant={f.estado === "borrador" ? "neutra" : undefined}
                      >
                        {tc(`estadoFactura.${f.estado}` as never)}
                      </Badge>
                    </td>
                  </tr>
                ))}</Paginado>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Cuentas bancarias (debajo de Facturas) */}
      <section className="rounded-tarjeta border border-linea bg-background p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="texto-titulo-seccion flex items-center gap-2">
            <CreditCard className="size-5 text-tinta-2" />
            {t("cuentas")}
          </h2>
        </div>

        {cuentas.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("cuentasVacio")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-linea text-xs text-tinta-2 uppercase">
                <tr>
                  <th className="pb-2 pr-3">{t("banco")}</th>
                  <th className="pb-2 pr-3">{t("tipoCuenta")}</th>
                  <th className="pb-2 pr-3">{t("moneda")}</th>
                  <th className="pb-2 pr-3">{t("numero")}</th>
                  <th className="pb-2 pr-3">{t("rncCedula")}</th>
                  <th className="pb-2 pr-3">{t("colRegistrada")}</th>
                  <th className="pb-2 text-center">{t("colEstado")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                <Paginado>{cuentas.map((c) => (
                  <tr
                    key={c.id}
                    className={`transition-colors hover:bg-superficie/60 ${c.activa ? "" : "opacity-75"}`}
                  >
                    <td className="py-2.5 pr-3 font-semibold text-tinta">{c.banco}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-tinta-2">
                      {tc(`tipoCuenta.${c.tipo}` as never)}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-xs text-tinta-2">
                      {c.moneda}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-xs tabular-nums text-tinta">
                      {c.numero}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-xs tabular-nums text-tinta-2">
                      {c.identificacion ? formatearIdentificacion(c.identificacion) : "—"}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-xs text-tinta-2">
                      {t("cuentaAlta", { nombre: c.creado_por, fecha: fechaDdMmYyyy(c.creado_en) })}
                    </td>
                    <td className="py-2.5 text-center whitespace-nowrap">
                      <Badge
                        className={c.activa ? undefined : INSIGNIA_SEMAFORO.alerta}
                        variant={c.activa ? "neutra" : undefined}
                      >
                        {c.activa
                          ? t("cuentaActiva")
                          : t("cuentaReemplazada", { fecha: fechaDdMmYyyy(c.reemplazada_en) })}
                      </Badge>
                    </td>
                  </tr>
                ))}</Paginado>
              </tbody>
            </table>
          </div>
        )}

        {puedeConfigurar && (
          <div className="mt-4 border-t border-linea pt-4">
            <h3 className="text-sm font-semibold text-tinta mb-3">{t("nuevaCuenta")}</h3>
            <FormularioCuentaProveedor
              proveedorId={id}
              identificacionProveedor={proveedor.identificacion}
            />
          </div>
        )}
      </section>

      {/* Estado de cuenta */}
      <section className="rounded-tarjeta border border-linea bg-background p-6 space-y-4">
        <h2 className="texto-titulo-seccion">{t("estadoCuenta")}</h2>
        {estado.length === 0 ? (
          <p className="text-sm text-tinta-2">{t("estadoCuentaVacio")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-linea text-xs text-tinta-2 uppercase">
                <tr>
                  <th className="pb-2">{t("fecha")}</th>
                  <th className="pb-2">{t("documento")}</th>
                  <th className="pb-2 text-right">{t("cargo")}</th>
                  <th className="pb-2 text-right">{t("abono")}</th>
                  <th className="pb-2 text-right">{t("saldo")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                <Paginado>{estado.map((m, idx) => (
                  <tr key={idx} className="hover:bg-superficie/60 transition-colors">
                    <td className="py-2 text-tinta-2 font-mono text-xs tabular-nums whitespace-nowrap">{fechaDdMmYyyy(m.fecha)}</td>
                    <td className="py-2 font-medium">{m.documento}</td>
                    <td className="py-2 text-right text-tinta">
                      {m.cargo ? <Monto valor={m.cargo} moneda={m.moneda} /> : "—"}
                    </td>
                    <td className="py-2 text-right text-marca-700 font-medium">
                      {m.abono ? <Monto valor={m.abono} moneda={m.moneda} /> : "—"}
                    </td>
                    <td className="py-2 text-right font-semibold">
                      <Monto valor={m.saldo} moneda={m.moneda} />
                    </td>
                  </tr>
                ))}</Paginado>
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

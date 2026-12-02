import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { VistaNomina } from "@/components/contabilidad/nomina/vista-nomina";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarNominas, listarEmpleados } from "@/server/contabilidad/nomina/consultas";
import { listarTerceros } from "@/server/contabilidad/terceros/consultas";
import { listarCentrosCosto } from "@/server/contabilidad/centros-costo/consultas";
import { consultar } from "@/lib/db";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("contab.nomina");
  return { title: `${t("titulo")} | Portal GlobalEffect` };
}

export default async function PaginaNomina() {
  const usuario = await requerirPermiso("contabilidad.leer");
  const t = await getTranslations("contab.nomina");
  const puedeVerConfig = usuarioTienePermiso(usuario, "contabilidad.nomina");

  const [nominas, empleados, terceros, centrosCosto, cuentasBanco] = await Promise.all([
    listarNominas(),
    listarEmpleados(),
    listarTerceros({ filtro: "todos" }),
    listarCentrosCosto(),
    consultar<{ id: string; codigo: string; nombre: string }>(
      `SELECT id, codigo, nombre
         FROM contabilidad.cuenta_contable
        WHERE admite_movimiento = true
          AND activa = true
          AND (
            (codigo LIKE '1.1.1.%' AND codigo NOT IN ('1.1.1.1', '1.1.1.2'))
            OR id IN (
              SELECT cuenta_contable_id
                FROM contabilidad.cuenta_bancaria
               WHERE estado = 'activa'
            )
          )
        ORDER BY contabilidad.clave_codigo(codigo)`,
    ),
  ]);

  const tercerosFormateados = terceros.map((t) => ({
    id: t.id,
    nombre: t.nombreRazonSocial,
    identificacion: t.identificacion,
  }));

  const centrosFormateados = centrosCosto.map((c) => ({
    id: c.id,
    codigo: c.codigo,
    nombre: c.nombre,
  }));

  return (
    <div className="space-y-6 animate-entrada">
      <EncabezadoPagina
        titulo={t("titulo")}
        acciones={
          puedeVerConfig ? (
            <Button asChild variant="outline" size="md">
              <Link href="/contabilidad/nomina/configuracion">
                <Settings className="size-4" />
                {t("config.titulo")}
              </Link>
            </Button>
          ) : undefined
        }
      />

      <VistaNomina
        nominas={nominas}
        empleados={empleados}
        terceros={tercerosFormateados}
        centrosCosto={centrosFormateados}
        cuentasBanco={cuentasBanco}
      />
    </div>
  );
}

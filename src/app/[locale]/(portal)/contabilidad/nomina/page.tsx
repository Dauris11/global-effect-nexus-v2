import type { Metadata } from "next";
import { FileText, History, Settings } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { VistaNomina } from "@/components/contabilidad/nomina/vista-nomina";
import { Button } from "@/components/ui/button";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { formatearFechaDdMmYyyy } from "@/lib/contabilidad/nomina-empleados";
import { consultar } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarProgramasNomina } from "@/server/contabilidad/nomina/configuracion/consultas";
import {
  listarEmpleados,
  listarNominas,
  listarTiposNominaDisponibles,
  listarUsuariosVinculables,
  obtenerNomina,
} from "@/server/contabilidad/nomina/consultas";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("contab.nomina");
  return { title: `${t("titulo")} | Portal GlobalEffect` };
}

export default async function PaginaNomina() {
  const usuario = await requerirPermiso("contabilidad.leer");
  const t = await getTranslations("contab.nomina");
  const puedeVerConfig = usuarioTienePermiso(usuario, "contabilidad.nomina");
  const hoyIso = claveDia();
  const [anioStr, mesStr] = hoyIso.split("-");
  const anioActual = Number(anioStr);
  const mesActual = Number(mesStr);
  const fechaHoyDdMmYyyy = formatearFechaDdMmYyyy(hoyIso);

  const [nominas, tiposNomina, empleados, programas, usuarios, bancos, cajas, mensajes] =
    await Promise.all([
      listarNominas(),
      listarTiposNominaDisponibles(),
      listarEmpleados(),
      listarProgramasNomina(),
      listarUsuariosVinculables(),
      consultar<{
        id: string;
        nombre: string;
        moneda: string;
        cuentaContableId: string;
        cuentaCodigo: string;
        cuentaNombre: string;
      }>(
        `SELECT cb.id,
                cb.nombre,
                cb.moneda,
                cc.id AS "cuentaContableId",
                cc.codigo AS "cuentaCodigo",
                cc.nombre AS "cuentaNombre"
           FROM contabilidad.cuenta_bancaria cb
           JOIN contabilidad.cuenta_contable cc ON cc.id = cb.cuenta_contable_id
          WHERE cb.estado = 'activa'
            AND cc.activa = true
          ORDER BY cb.nombre ASC`,
      ),
      consultar<{
        id: string;
        codigo: string;
        nombre: string;
        moneda: string;
        cuentaContableId: string;
        cuentaCodigo: string;
        cuentaNombre: string;
      }>(
        `SELECT cj.id,
                cj.codigo,
                cj.nombre,
                cj.moneda,
                cc.id AS "cuentaContableId",
                cc.codigo AS "cuentaCodigo",
                cc.nombre AS "cuentaNombre"
           FROM contabilidad.caja cj
           JOIN contabilidad.cuenta_contable cc ON cc.id = cj.cuenta_contable_id
          WHERE cj.estado = 'activa'
            AND cj.tipo <> 'caja_chica'
            AND cc.activa = true
          ORDER BY cj.nombre ASC`,
      ),
      mensajesCliente(["contab", "estados", "common", "appUi"]),
    ]);

  const cuentasBanco = [
    ...bancos.map((b) => ({
      id: b.cuentaContableId,
      codigo: b.cuentaCodigo,
      nombre: `${b.nombre} (${b.moneda})`,
    })),
    ...cajas.map((c) => ({
      id: c.cuentaContableId,
      codigo: c.cuentaCodigo,
      nombre: `${c.nombre} (${c.moneda})`,
    })),
  ];

  // Las nóminas ya pagadas viven en Histórico (`/contabilidad/nomina/historico`).
  const nominasActivas = nominas.filter((n) => n.estado !== "pagada" && n.estado !== "anulada");

  const nominaInicial =
    puedeVerConfig && nominasActivas.length > 0 ? await obtenerNomina(nominasActivas[0].id) : null;

  return (
    <PageContainer className="animate-entrada space-y-6">
      <PageHeader
        title={t("titulo")}
        secondaryActions={
          puedeVerConfig ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="md">
                <Link href="/contabilidad/nomina/formularios">
                  <FileText className="size-4" />
                  {t("formularios.titulo")}
                </Link>
              </Button>
              <Button asChild variant="outline" size="md">
                <Link href="/contabilidad/nomina/historico">
                  <History className="size-4" />
                  {t("historico.titulo")}
                </Link>
              </Button>
              <Button asChild variant="outline" size="md">
                <Link href="/contabilidad/nomina/configuracion">
                  <Settings className="size-4" />
                  {t("config.titulo")}
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      />

      <NextIntlClientProvider messages={mensajes}>
        <VistaNomina
          nominas={nominasActivas}
          nominaInicial={nominaInicial}
          tiposNomina={tiposNomina}
          empleados={empleados}
          programas={programas}
          usuarios={usuarios}
          bancos={bancos}
          cajas={cajas}
          cuentasBanco={cuentasBanco}
          puedeGestionarNomina={puedeVerConfig}
          fechaHoyIso={hoyIso}
          fechaHoyDdMmYyyy={fechaHoyDdMmYyyy}
          anioActual={anioActual}
          mesActual={mesActual}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}

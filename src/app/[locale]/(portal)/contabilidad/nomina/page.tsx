import type { Metadata } from "next";
import { Settings } from "lucide-react";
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

  const [nominas, tiposNomina, empleados, programas, usuarios, cuentasBanco, mensajes] =
    await Promise.all([
      listarNominas(),
      listarTiposNominaDisponibles(),
      listarEmpleados(),
      listarProgramasNomina(),
      listarUsuariosVinculables(),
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
      mensajesCliente(["contab", "estados", "common", "appUi"]),
    ]);

  const nominaInicial =
    puedeVerConfig && nominas.length > 0 ? await obtenerNomina(nominas[0].id) : null;

  return (
    <PageContainer className="animate-entrada space-y-6">
      <PageHeader
        title={t("titulo")}
        secondaryActions={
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

      <NextIntlClientProvider messages={mensajes}>
        <VistaNomina
          nominas={nominas}
          nominaInicial={nominaInicial}
          tiposNomina={tiposNomina}
          empleados={empleados}
          programas={programas}
          usuarios={usuarios}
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

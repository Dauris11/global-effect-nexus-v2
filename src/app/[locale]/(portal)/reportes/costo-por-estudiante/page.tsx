import type { Metadata } from "next";
import { Download, PackagePlus } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { usuarioTienePermiso } from "@/lib/rbac";
import { costoPorCarrera } from "@/server/costos/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "costs" });

  return { title: t("title") };
}

/**
 * Reporte comparativo del costo de un becado por carrera y universidad: la
 * cifra para la Junta y para captar donantes. Entra quien tenga
 * `expedientes.costos.leer` (owner, contabilidad y admin).
 */
export default async function PaginaCostoEstudiantes({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  const usuario = await requerirPermiso("expedientes.costos.leer");
  // Registrar es una acción del expediente (pestaña Costos), no de un reporte (ronda 4). El atajo se queda solo
  // para quien registra y NO abre expedientes (Contabilidad): es su único camino y Contabilidad no se toca.
  const puedeRegistrar =
    usuarioTienePermiso(usuario, "contabilidad.registrar") && !usuarioTienePermiso(usuario, "expedientes.leer");

  const [t, filas] = await Promise.all([getTranslations({ locale, namespace: "costs" }), costoPorCarrera()]);

  const totalInvertido = filas.reduce((s, f) => s + f.total_invertido, 0);
  const conCosto = filas.reduce((s, f) => s + f.con_costo, 0);
  const graduados = filas.reduce((s, f) => s + f.graduados, 0);
  const dop = (n: number | null) => (n === null ? "—" : formatearMonto(n, "DOP"));

  // El reporte como documento (dic 2026): resumen y detalle por carrera en tablas, sin la gráfica de barras.
  // «Exportar estudiantes» se queda aparte porque trae el costo becado por becado, que la página no muestra.
  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte
        titulo={t("title")}
        primaryAction={
          puedeRegistrar ? (
            <Button asChild>
              <Link href="/reportes/costo-por-estudiante/registro">
                <PackagePlus className="size-4" />
                {t("register.link")}
              </Link>
            </Button>
          ) : undefined
        }
        secondaryActions={
          <Button asChild variant="outline" size="sm">
            <a href="/api/costos/exportar?vista=estudiantes" download>
              <Download className="size-4" />
              {t("exportStudents")}
            </a>
          </Button>
        }
      />

      <CifrasReporte
        cifras={[
          { etiqueta: t("kpi.total"), valor: formatearMonto(totalInvertido, "DOP") },
          { etiqueta: t("kpi.withCost"), valor: conCosto },
          { etiqueta: t("kpi.graduates"), valor: graduados },
        ]}
      />

      <TablaReporte
        titulo={t("table.title")}
        vacio={t("empty")}
        columnas={[
          { etiqueta: t("table.university") },
          { etiqueta: t("table.career") },
          { etiqueta: t("table.students"), numero: true },
          { etiqueta: t("table.total"), numero: true },
          { etiqueta: t("table.averageStudent"), numero: true },
          { etiqueta: t("table.averageTerm"), numero: true },
          { etiqueta: t("table.averageGraduate"), numero: true },
        ]}
        filas={filas.map((f) => [
          f.universidad,
          f.carrera,
          t("table.studentsOf", { con: f.con_costo, total: f.becados }),
          dop(f.total_invertido),
          dop(f.promedio_por_becado),
          dop(f.promedio_por_cuatrimestre),
          dop(f.promedio_por_graduado),
        ])}
        // En el archivo, los montos como número (Excel los suma); en pantalla, con su «RD$».
        exportar={filas.map((f) => [f.universidad, f.carrera, t("table.studentsOf", { con: f.con_costo, total: f.becados }), f.total_invertido, f.promedio_por_becado, f.promedio_por_cuatrimestre, f.promedio_por_graduado])}
      />
    </PageContainer>
  );
}

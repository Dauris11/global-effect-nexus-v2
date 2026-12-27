import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import {
  obtenerBalanceGeneral,
  obtenerEstadoActividades,
  obtenerEstadoFlujoEfectivo,
  obtenerEstadoCambiosPatrimonio,
  obtenerMayorAnalitico,
  obtenerFlujoCajaProyectado,
  obtenerPanelGraficoContable,
  listarSnapshotsFinancieros,
} from "@/server/contabilidad/reportes/consultas";
import { VistaReportes } from "@/components/contabilidad/reportes/vista-reportes";

export const metadata = {
  title: "Estados Financieros y Reportes — Contabilidad | Portal GlobalEffect",
};

export default async function PaginaReportesContables() {
  const usuario = await requerirPermiso("contabilidad.leer");
  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");

  const [
    balanceInicial,
    actividadesInicial,
    flujoInicial,
    patrimonioInicial,
    mayorInicial,
    proyeccionInicial,
    snapshotsInicial,
    panelGraficos,
  ] = await Promise.all([
    obtenerBalanceGeneral(),
    obtenerEstadoActividades(),
    obtenerEstadoFlujoEfectivo(),
    obtenerEstadoCambiosPatrimonio(),
    obtenerMayorAnalitico({}),
    obtenerFlujoCajaProyectado({ mesesProyeccion: 6 }),
    listarSnapshotsFinancieros(),
    obtenerPanelGraficoContable(),
  ]);

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 animate-entrada">
      <VistaReportes
        balanceInicial={balanceInicial}
        actividadesInicial={actividadesInicial}
        flujoInicial={flujoInicial}
        patrimonioInicial={patrimonioInicial}
        mayorInicial={mayorInicial}
        proyeccionInicial={proyeccionInicial}
        snapshotsInicial={snapshotsInicial}
        panelGraficos={panelGraficos}
        puedeRegistrar={puedeRegistrar}
      />
    </div>
  );
}

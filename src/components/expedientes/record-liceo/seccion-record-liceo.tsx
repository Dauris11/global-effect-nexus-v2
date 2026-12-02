import { SeccionLiceoDesplegable } from "@/components/expedientes/record-liceo/seccion-liceo-desplegable";
import { parametros } from "@/server/parametros/consultas";
import { recordLiceoDe } from "@/server/record-liceo/consultas";

/**
 * Récord de notas de secundaria dentro del segundo desplegable de la pestaña
 * académica del expediente. Carga en servidor los datos del récord de secundaria
 * y el mínimo parametrizado, y delega el filtrado y acciones rápidas al cliente.
 */
export async function SeccionRecordLiceo({ estudianteId, puedeEditar }: { estudianteId: string; puedeEditar: boolean }) {
  const [datos, valores] = await Promise.all([recordLiceoDe(estudianteId), parametros()]);
  const minimo = Number(valores["becas.promedio_liceo_minimo"]) || 89;

  return <SeccionLiceoDesplegable estudianteId={estudianteId} datos={datos} minimo={minimo} puedeEditar={puedeEditar} />;
}

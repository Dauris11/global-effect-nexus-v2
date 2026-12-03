import { requerirPermiso } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { completitud } from "@/lib/reclutamiento";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import {
  cargarCandidatos,
  visitaDelReclutador,
  type ContextoReclutador,
  type FilaCandidato,
} from "@/server/habitudes/reclutamiento-nucleo";

export type CandidatoReclutamiento = Omit<FilaCandidato, "foto_ruta" | "reclutador_foto_ruta"> & {
  foto: string | null;
  reclutador_foto: string | null;
  llenos: number;
  total: number;
};

export type LiceoParaReclutar = { id: string; nombre: string; asignadoAMi: boolean };

export type VisitaParaReclutar = { id: string; liceo_id: string; liceo_nombre: string; fecha: string };

/** Quién mira y qué puede: `expedientes.postular` para entrar; `habitudes.supervisar` lo hace director. */
async function contexto(): Promise<ContextoReclutador> {
  const usuario = await requerirPermiso("expedientes.postular");

  return { usuarioId: usuario.id, nombre: usuario.nombre, esDirector: usuarioTienePermiso(usuario, "habitudes.supervisar") };
}

function conFotos(f: FilaCandidato): CandidatoReclutamiento {
  const { foto_ruta, reclutador_foto_ruta, ...resto } = f;
  const { llenos, total } = completitud(f.ficha);

  return { ...resto, foto: urlDeAvatar(foto_ruta), reclutador_foto: urlDeAvatar(reclutador_foto_ruta), llenos, total };
}

export async function datosReclutamientoHabitudes(): Promise<{ esDirector: boolean; candidatos: CandidatoReclutamiento[] }> {
  const ctx = await contexto();
  const filas = await cargarCandidatos(ctx);

  return { esDirector: ctx.esDirector, candidatos: filas.map(conFotos) };
}

/** Una ficha, con la MISMA regla de visibilidad que la lista: adivinar la URL no da acceso. */
export async function candidatoReclutamiento(id: string): Promise<{ esDirector: boolean; usuarioId: string; candidato: CandidatoReclutamiento | null }> {
  const ctx = await contexto();
  const [fila] = await cargarCandidatos(ctx, id);

  return { esDirector: ctx.esDirector, usuarioId: ctx.usuarioId, candidato: fila ? conFotos(fila) : null };
}

/** Liceos activos, primero los asignados a quien recluta. */
export async function liceosParaReclutar(): Promise<LiceoParaReclutar[]> {
  const ctx = await contexto();

  return consultar<LiceoParaReclutar>(
    `SELECT l.id::text AS id, l.nombre,
            EXISTS (SELECT 1 FROM public.habitudes_liceo_profesor lp
                     WHERE lp.liceo_id = l.id AND lp.profesor_id = $1 AND lp.activo = true) AS "asignadoAMi"
       FROM public.habitudes_liceo l
      WHERE l.activo = true
      ORDER BY "asignadoAMi" DESC, l.nombre ASC`,
    [ctx.usuarioId],
  );
}

/** Para precargar el formulario desde una visita. Si la visita no es suya, `null` y se ignora. */
export async function visitaParaReclutar(visitaId: string | undefined): Promise<VisitaParaReclutar | null> {
  if (!visitaId) return null;

  return visitaDelReclutador(await contexto(), visitaId);
}

/** Quién mira, para la clave del borrador y para saber si decide. */
export async function contextoReclutamiento(): Promise<{ usuarioId: string; esDirector: boolean }> {
  const { usuarioId, esDirector } = await contexto();

  return { usuarioId, esDirector };
}

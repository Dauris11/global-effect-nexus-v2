import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { entrevistasDelEstudiante, type EntrevistaGuardada } from "@/server/ia/entrevista-nucleo";
import { usuarioTienePermiso } from "@/lib/rbac";
import { alcanceReclutamiento, puedeVerReclutamiento } from "@/lib/profesores-habitudes";
import { completitud, type NivelEntrevista } from "@/lib/reclutamiento";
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

/** Para mirar: también entra quien solo lee. `esDirector` aquí es «ve todas»; lo que se puede tocar lo dice `soloLectura`. */
async function contextoLectura(): Promise<ContextoReclutador & { soloLectura: boolean }> {
  const usuario = await requerirUsuario();

  if (!puedeVerReclutamiento(usuario)) await requerirPermiso("expedientes.postular");
  const { veTodo, soloLectura } = alcanceReclutamiento(usuario);

  return { usuarioId: usuario.id, nombre: usuario.nombre, esDirector: veTodo, soloLectura };
}

function conFotos(f: FilaCandidato): CandidatoReclutamiento {
  const { foto_ruta, reclutador_foto_ruta, ...resto } = f;
  const { llenos, total } = completitud(f.ficha);

  return { ...resto, foto: urlDeAvatar(foto_ruta), reclutador_foto: urlDeAvatar(reclutador_foto_ruta), llenos, total };
}

export async function datosReclutamientoHabitudes(): Promise<{ esDirector: boolean; soloLectura: boolean; candidatos: CandidatoReclutamiento[] }> {
  const ctx = await contextoLectura();
  const filas = await cargarCandidatos(ctx);

  return { esDirector: ctx.esDirector, soloLectura: ctx.soloLectura, candidatos: filas.map(conFotos) };
}

/** Una ficha, con la MISMA regla de visibilidad que la lista: adivinar la URL no da acceso. */
export async function candidatoReclutamiento(id: string): Promise<{ soloLectura: boolean; usuarioId: string; candidato: CandidatoReclutamiento | null }> {
  const ctx = await contextoLectura();
  const [fila] = await cargarCandidatos(ctx, id);

  return { soloLectura: ctx.soloLectura, usuarioId: ctx.usuarioId, candidato: fila ? conFotos(fila) : null };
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

/** La visita de la que sale una tanda de precalificaciones. Si no es suya, `null` y se ignora. */
export async function visitaParaReclutar(visitaId: string | undefined): Promise<VisitaParaReclutar | null> {
  if (!visitaId) return null;

  return visitaDelReclutador(await contexto(), visitaId);
}

export type NivelDeReclutado = { nivel: NivelEntrevista; motivo: string; ingreso: string | null; por: string | null; fecha: string };

const SQL_NIVEL = `SELECT o.nivel, o.nivel_motivo AS motivo, o.ingreso_padres AS ingreso, u.nombre AS por, to_char(o.nivel_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS fecha
       FROM perfil_socioeconomico o LEFT JOIN usuario u ON u.id = o.nivel_por
      WHERE o.estudiante_id = $1 AND o.nivel IS NOT NULL`;

/** El nivel, aparte de la ficha: así ninguna lista lo arrastra. Lo ve quien ve la ficha de reclutamiento. */
export async function nivelDelReclutado(id: string): Promise<NivelDeReclutado | null> {
  return (await candidatoReclutamiento(id)).candidato ? consultarUna<NivelDeReclutado>(SQL_NIVEL, [id]) : null;
}

/** El mismo dato para Administración, que decide el primer filtro desde el expediente. */
export async function nivelEnExpediente(id: string): Promise<NivelDeReclutado | null> {
  await requerirPermiso("expedientes.escribir");

  return consultarUna<NivelDeReclutado>(SQL_NIVEL, [id]);
}

/** Quién mira, para la clave del borrador y para saber si decide. */
export async function contextoReclutamiento(): Promise<{ usuarioId: string; esDirector: boolean }> {
  const { usuarioId, esDirector } = await contexto();

  return { usuarioId, esDirector };
}

export type EtapaDelCamino = { estado: string; fecha: string; por: string | null; motivo: string | null };

/**
 * El camino del reclutado (reclutado → primer filtro → Academia de Liderazgo → becado activo) y sus entrevistas con
 * Elly, para la ficha de Habitudes. Pasa por la misma visibilidad que la ficha: el profesor, solo los suyos.
 * Nada académico ni de costos (regla 13): solo cuándo pasó cada etapa, quién la decidió y el motivo.
 */
export async function seguimientoDelReclutado(id: string): Promise<{ etapas: EtapaDelCamino[]; entrevistas: EntrevistaGuardada[] } | null> {
  const ctx = await contextoLectura();
  const [c] = await cargarCandidatos(ctx, id);

  if (!c) return null;

  const [etapas, entrevistas] = await Promise.all([
    consultar<EtapaDelCamino>(
      `SELECT ee.estado_nuevo::text AS estado,
              to_char(coalesce(ee.fecha_efectiva, (ee.creado_en AT TIME ZONE 'America/Santo_Domingo')::date), 'YYYY-MM-DD') AS fecha,
              u.nombre AS por, ee.motivo
         FROM estudiante_etapa ee
         LEFT JOIN usuario u ON u.id = ee.usuario_id
        WHERE ee.estudiante_id = $1
        ORDER BY ee.creado_en ASC`,
      [id],
    ),
    entrevistasDelEstudiante(id),
  ]);

  return { etapas, entrevistas };
}

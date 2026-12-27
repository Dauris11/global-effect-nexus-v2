import { unstable_cache } from "next/cache";

import { consultar, consultarUna } from "@/lib/db";
import { FONDO_ORIGINAL, type AnuncioPortada, type FondoPortada, type TipoMedio } from "@/lib/landing";
import { diaEnRD } from "@/lib/fechas";
import type { ReunionMensual } from "@/lib/servicio-mensual";
import { masDias, proximaReunion } from "@/server/bienestar/reunion-mensual";
import { urlDePortada } from "@/lib/supabase/almacen";

/** Etiqueta de la caché pública: las acciones de `/configuracion/anuncios` la vacían al guardar. */
export const TAG_LANDING = "landing";

/** La misma ficha de la portada, más lo que solo importa en el panel. */
export type AnuncioAdmin = AnuncioPortada & { activo: boolean };

type Fila = {
  id: string;
  titulo: string;
  texto: string | null;
  medio_ruta: string | null;
  medio_tipo: TipoMedio | null;
  mostrar_texto: boolean;
  cta_texto: string | null;
  cta_enlace: string | null;
  activo: boolean;
};

const COLUMNAS = "id, titulo, texto, medio_ruta, medio_tipo, mostrar_texto, cta_texto, cta_enlace, activo";

function aAnuncio(f: Fila): AnuncioAdmin {
  const url = urlDePortada(f.medio_ruta);

  return {
    id: f.id,
    titulo: f.titulo,
    texto: f.texto,
    medio: url && f.medio_tipo ? { url, tipo: f.medio_tipo } : null,
    mostrarTexto: f.mostrar_texto,
    boton: f.cta_texto,
    enlace: f.cta_enlace,
    activo: f.activo,
  };
}

/** Todos, activos y ocultos. Sin caché: quien edita tiene que ver su cambio al momento. */
export async function anunciosParaAdmin(): Promise<AnuncioAdmin[]> {
  const filas = await consultar<Fila>(`SELECT ${COLUMNAS} FROM landing_slide ORDER BY activo DESC, orden, created_at`);

  return filas.map(aAnuncio);
}

export async function fondoDePortada(): Promise<FondoPortada> {
  const fila = await consultarUna<{ tipo: "video" | "foto"; video_ruta: string | null; foto_ruta: string | null }>(
    "SELECT tipo, video_ruta, foto_ruta FROM landing_fondo",
  );

  return fila ? { tipo: fila.tipo, video: urlDePortada(fila.video_ruta), foto: urlDePortada(fila.foto_ruta) } : FONDO_ORIGINAL;
}

const leerPortada = unstable_cache(
  async () => {
    const [fondo, filas] = await Promise.all([
      fondoDePortada(),
      consultar<Fila>(`SELECT ${COLUMNAS} FROM landing_slide WHERE activo ORDER BY orden, created_at`),
    ]);

    return { fondo, anuncios: filas.map(aAnuncio) as AnuncioPortada[] };
  },
  ["portada"],
  { tags: [TAG_LANDING], revalidate: 300 },
);

/** El día entra en la clave: la reunión de ayer desaparece a medianoche sin que nadie toque nada. */
const leerReunion = unstable_cache((hoy: string) => proximaReunion(hoy), ["portada-reunion"], { tags: [TAG_LANDING], revalidate: 300 });

/** La próxima reunión mensual. La que alguien configuró sale enseguida; la fecha automática, solo desde 31 días antes. */
export async function reunionDePortada(): Promise<ReunionMensual | null> {
  try {
    const hoy = diaEnRD();
    const r = await leerReunion(hoy);

    return r && (r.flyer || r.hora || r.lugar || r.fecha <= masDias(hoy, 31)) ? r : null;
  } catch (error) {
    console.error("[landing] no se pudo leer la reunión mensual", error);

    return null;
  }
}

/** Lo que ve cualquiera. Si la base falla, la portada sale como la original: es la puerta del portal. */
export async function portada(): Promise<{ fondo: FondoPortada; anuncios: AnuncioPortada[] }> {
  try {
    return await leerPortada();
  } catch (error) {
    console.error("[landing] no se pudo leer la portada", error);

    return { fondo: FONDO_ORIGINAL, anuncios: [] };
  }
}

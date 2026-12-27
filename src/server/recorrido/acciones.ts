"use server";

import { requerirUsuario } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { clavesDe, pasosDe } from "@/lib/recorrido";

import { esCuentaPropia, estadoRecorrido, recorridoListo, rutasOcultasDe, type PasoListo } from "./consultas";

/** A la tercera vez que alguien dice «Ahora no», se le deja en paz: el recorrido sigue en Ayuda. */
const VECES_QUE_INSISTE = 3;

/** `pendiente`: lo que le falta ver (el aviso). `completo`: todo, para repetirlo desde Ayuda. */
export async function cargarRecorrido(modo: "pendiente" | "completo", idioma: string): Promise<PasoListo[]> {
  const usuario = await requerirUsuario();
  const vistas = modo === "pendiente" ? new Set((await estadoRecorrido(usuario.id)).vistas) : undefined;

  return recorridoListo(usuario, idioma === "en" ? "en" : "es", vistas);
}

/**
 * Suma lo visto a la cuenta. La unión se hace en SQL porque dos «Siguiente» seguidos llegan casi a la vez, y solo toca
 * la clave `recorrido`: el resto de `metadata` no es nuestro. Del navegador solo se aceptan claves de esta persona.
 */
export async function guardarAvanceRecorrido(claves: string[]): Promise<void> {
  const usuario = await requerirUsuario();

  if (!esCuentaPropia(usuario) || !Array.isArray(claves)) return;
  const [estado, ocultas] = await Promise.all([estadoRecorrido(usuario.id), rutasOcultasDe(usuario)]);
  const suyas = clavesDe(pasosDe(usuario, { ocultas }));
  const nuevas = suyas.filter((c) => claves.includes(c));

  if (nuevas.length === 0) return;
  const vistas = new Set([...(estado.vistas ?? []), ...nuevas]);

  await anotar(usuario.id, nuevas, { fin: Boolean(estado.fin) || suyas.every((c) => vistas.has(c)), veces: 0 });
}

/** `cuenta`: pulsó «Ahora no». Dejarlo a medias también espera a mañana, pero no gasta una de las tres. */
export async function aplazarRecorrido(cuenta: boolean): Promise<void> {
  const usuario = await requerirUsuario();

  if (!esCuentaPropia(usuario)) return;
  const [estado, ocultas] = await Promise.all([estadoRecorrido(usuario.id), rutasOcultasDe(usuario)]);
  const veces = (estado.veces ?? 0) + (cuenta ? 1 : 0);

  if (veces >= VECES_QUE_INSISTE) await anotar(usuario.id, clavesDe(pasosDe(usuario, { ocultas })), { fin: true, veces: 0 });
  else await anotar(usuario.id, [], { aplazado: claveDia(), veces });
}

async function anotar(usuarioId: string, claves: string[], resto: { fin?: boolean; aplazado?: string; veces: number }) {
  await consultar(
    `UPDATE usuario
        SET metadata = jsonb_set(
              COALESCE(metadata, '{}'::jsonb), '{recorrido}',
              COALESCE(metadata -> 'recorrido', '{}'::jsonb) || $3::jsonb || jsonb_build_object('vistas', (
                SELECT COALESCE(jsonb_agg(v ORDER BY v), '[]'::jsonb)
                  FROM (SELECT jsonb_array_elements_text(COALESCE(metadata -> 'recorrido' -> 'vistas', '[]'::jsonb)) AS v
                        UNION SELECT unnest($2::text[])) AS todas)))
      WHERE id = $1`,
    [usuarioId, claves, JSON.stringify(resto)],
  );
}

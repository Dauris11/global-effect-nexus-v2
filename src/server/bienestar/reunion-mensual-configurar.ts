import { consultarUna } from "@/lib/db";
import { fechaCorta, mesLargo } from "@/lib/fechas";
import { horaCorta } from "@/lib/parametros";
import type { FechasDelMes } from "@/lib/servicio-mensual";

export type CambiosReunion = {
  mes: string;
  sinReunion: boolean;
  fecha: string | null;
  hora: string | null;
  lugar: string | null;
  descripcion: string | null;
  limite: string | null;
  /** `undefined`: el flyer se queda como está. */
  flyerRuta?: string | null;
  flyerAlt: string | null;
};

/** Guarda la configuración de un mes. Cada mes es suyo: ninguno hereda de otro. Devuelve el flyer que quedó huérfano. */
export async function guardarReunionEnBase(c: CambiosReunion, autorId: string): Promise<{ flyerViejo: string | null }> {
  const antes = await consultarUna<{ flyer_ruta: string | null }>(`SELECT flyer_ruta FROM servicio_mensual_fecha WHERE mes = $1`, [c.mes]);
  const flyer = c.flyerRuta === undefined ? (antes?.flyer_ruta ?? null) : c.flyerRuta;

  await consultarUna(
    `INSERT INTO servicio_mensual_fecha (mes, sin_reunion, reunion_fecha, reunion_hora, reunion_lugar, reunion_descripcion, servicio_limite, flyer_ruta, flyer_alt, actualizado_por, actualizado_en)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
     ON CONFLICT (mes) DO UPDATE
        SET sin_reunion = EXCLUDED.sin_reunion, reunion_fecha = EXCLUDED.reunion_fecha, reunion_hora = EXCLUDED.reunion_hora, reunion_lugar = EXCLUDED.reunion_lugar,
            reunion_descripcion = EXCLUDED.reunion_descripcion, servicio_limite = EXCLUDED.servicio_limite, flyer_ruta = EXCLUDED.flyer_ruta, flyer_alt = EXCLUDED.flyer_alt,
            actualizado_por = EXCLUDED.actualizado_por, actualizado_en = now()`,
    [c.mes, c.sinReunion, c.fecha, c.hora, c.lugar, c.descripcion, c.limite, flyer, flyer ? c.flyerAlt : null, autorId],
  );

  return { flyerViejo: antes?.flyer_ruta && antes.flyer_ruta !== flyer ? antes.flyer_ruta : null };
}

/**
 * Qué avisar a TODAS las cuentas tras guardar, o `null` si no es noticia: no cambió cuándo ni dónde, o ya pasó. Cambiar
 * el flyer o la descripción no molesta a nadie.
 */
export function avisoDeCambio(antes: FechasDelMes | null, ahora: FechasDelMes, hoy: string): { clave: string; valores: (idioma: "es" | "en") => Record<string, string> } | null {
  const vigente = (f: FechasDelMes | null) => (f?.reunion_fecha && f.reunion_fecha >= hoy ? f : null);
  const [previa, nueva] = [vigente(antes), vigente(ahora)];

  if (!nueva) return previa && !ahora.reunion_fecha ? { clave: "reunionMensualCancelada", valores: (i) => ({ mes: mesLargo(ahora.mes, i) }) } : null;
  const datos = (f: FechasDelMes | null) => [f?.reunion_fecha, f?.reunion_hora, f?.reunion_lugar].join("|");

  if (datos(previa) === datos(nueva)) return null;

  return {
    clave: previa && previa.reunion_fecha !== nueva.reunion_fecha ? "reunionMensualMovida" : "reunionMensual",
    valores: (i) => ({ mes: mesLargo(ahora.mes, i), cuando: [fechaCorta(nueva.reunion_fecha, i), nueva.reunion_hora && horaCorta(nueva.reunion_hora, i), nueva.reunion_lugar].filter(Boolean).join(" · ") }),
  };
}

import { consultar, enTransaccion } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { DIAS_GRABACION } from "@/lib/reuniones";
import { borrarGrabacion } from "@/lib/supabase/almacen";

import { cerrarAsistencia } from "./sala";

/**
 * Las grabaciones duran un mes (decisión de la Fundación, 22 dic 2026). Las corre el cron diario; mientras tanto, lo
 * vencido ya no se ve ni se abre (`grabacionesDeReunion`). La
 * transcripción y la minuta se quedan.
 */
export async function purgarGrabacionesViejas(): Promise<number> {
  const viejas = await consultar<{ id: string; reunion_id: string; partes: number }>(
    `SELECT id, reunion_id, partes FROM reunion_grabacion
      WHERE borrada_en IS NULL AND iniciada_en < now() - make_interval(days => $1) ORDER BY iniciada_en LIMIT 200`,
    [DIAS_GRABACION],
  );
  let borradas = 0;

  for (const g of viejas) {
    // La fila se marca solo si el archivo se fue: si falla, mañana se reintenta.
    if (!(await borrarGrabacion(Array.from({ length: g.partes + 1 }, (_, n) => `${g.reunion_id}/${g.id}/${n}`)))) continue;
    await consultar("UPDATE reunion_grabacion SET borrada_en = now(), terminada_en = coalesce(terminada_en, now()) WHERE id = $1", [g.id]);
    borradas += 1;
  }

  return borradas;
}

/**
 * Una clase que nadie terminó (el docente cerró la pestaña) seguiría «en curso» y su asistencia no llegaría a la clase.
 */
export async function cerrarClasesOlvidadas(): Promise<void> {
  const olvidadas = await consultar<{ id: string }>(`SELECT id FROM reunion WHERE tipo = 'clase' AND estado = 'en_curso' AND fecha < ${SQL_HOY_RD} LIMIT 200`);

  for (const { id } of olvidadas) {
    await enTransaccion(async (cliente) => {
      await cliente.query("UPDATE reunion SET estado = 'realizada', notas_desde = NULL, actualizado_en = now() WHERE id = $1", [id]);
      await cerrarAsistencia(cliente, id);
    }).catch((error) => console.error("[clase] no se pudo cerrar", id, error));
  }
}

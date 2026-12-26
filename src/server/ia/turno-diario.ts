import { usuarioTienePermiso } from "@/lib/rbac";
import { consultar, consultarUna } from "@/lib/db";
import { diaEnRD } from "@/lib/fechas";
import type { UsuarioSesion } from "@/lib/auth";
import type { PrioridadItem } from "@/lib/prioridades/types";
import { sinRequisito, type Requisito } from "@/server/bienestar/recordar-requisitos";
import { configDelAgente } from "@/server/ia/agente";
import { registrarAccion } from "@/server/ia/cadena";
import { buscarHerramienta, puedeUsarHerramienta } from "@/server/ia/herramientas";
import { itemsDePrioridad } from "@/server/prioridades/motor";
import { usuarioSesionDe } from "@/server/prioridades/suplantar";
import { guardarRecordatorios } from "@/server/push/recordatorios";

/**
 * El turno de la mañana de Elly: sin que nadie le escriba, mira los pendientes de cada persona del equipo, deja
 * PREPARADO lo que tiene arreglo y avisa. Va por reglas y no por modelo: cuesta cero, da siempre lo mismo y se prueba.
 *
 * Aquí no hay sesión de nadie, así que nunca ejecuta: solo guarda propuestas en `ai_accion` (con `turno` en los
 * argumentos) y corren al aprobarlas, con la sesión y los permisos de quien aprueba. Notas, solicitudes y dinero no se
 * proponen: son decisiones, no trámites.
 */

/** Tareas por persona y día: una lista de veinte tarjetas no la aprueba nadie. */
const MAXIMO_TAREAS = 6;
/** Varias tareas atrasadas no pueden caer todas el mismo día. */
const TAREAS_POR_DIA = 2;
const PERSONAS_A_LA_VEZ = 3;

const sumar = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const esLaborable = (dia: string) => ![0, 6].includes(new Date(`${dia}T12:00:00Z`).getUTCDay());

/** El enésimo día laborable después de `dia` (1 = el siguiente). */
export function laborableTras(dia: string, n: number): string {
  let d = dia;
  for (let faltan = n; faltan > 0; ) {
    d = sumar(d, 1);
    if (esLaborable(d)) faltan--;
  }
  return d;
}

/** Una propuesta del turno solo vale mientras lo que vio siga igual: si alguien ya movió o cerró la tarea, se cae. */
export const SQL_VIGENTE = `
  a.estado = 'propuesta' AND a.argumentos ? 'turno'
  AND CASE a.herramienta
        WHEN 'reprogramar_tarea' THEN a.argumentos->>'nueva_fecha' > $1::text
             AND EXISTS (SELECT 1 FROM tarea t WHERE t.id::text = a.argumentos->>'tarea_id'
                            AND t.estado NOT IN ('completada', 'cancelada')
                            AND t.fecha_limite::date::text = a.argumentos->>'fecha_vista')
        WHEN 'recordar_requisito_mes' THEN a.argumentos->>'mes' = to_char($1::date - interval '1 month', 'YYYY-MM')
        ELSE true END`;

type Persona = { usuario: UsuarioSesion; agente: string; puedeProponer: boolean; items: PrioridadItem[] };

async function leerPersona(id: string): Promise<Persona | null> {
  const usuario = await usuarioSesionDe(id, { soloActivo: true });
  if (!usuario) return null;

  const [config, items] = await Promise.all([configDelAgente(usuario.rol), itemsDePrioridad(usuario, { sinCache: true })]);
  if (!config.activo) return null;

  return {
    usuario,
    agente: config.clave,
    puedeProponer: config.permiteAcciones && usuarioTienePermiso(usuario, "ia.acciones"),
    items: items.filter((i) => !i.esperandoA),
  };
}

/** Ya la espera alguien, o una persona dijo que no hace poco: insistir cada mañana sería peor que no proponer. */
async function yaPropuesta(herramienta: string, filtro: Record<string, string>, diasRechazo: number): Promise<boolean> {
  return Boolean(
    await consultarUna(
      `SELECT 1 FROM ai_accion
        WHERE herramienta = $1 AND argumentos @> $2::jsonb AND argumentos ? 'turno'
          AND (estado = 'propuesta' OR (estado = 'rechazada' AND aprobador_id IS NOT NULL AND created_at > now() - make_interval(days => $3)))
        LIMIT 1`,
      [herramienta, JSON.stringify(filtro), diasRechazo],
    ),
  );
}

async function proponer({ usuario, agente, items }: Persona, hoy: string): Promise<void> {
  const puede = (h: string) => puedeUsarHerramienta(usuario, buscarHerramienta(h)!, "acciones");
  const guardar = (herramienta: string, argumentos: Record<string, unknown>) =>
    registrarAccion({ usuarioId: usuario.id, agente, herramienta, argumentos: { ...argumentos, turno: hoy }, estado: "propuesta" });

  if (puede("reprogramar_tarea")) {
    const abiertas = await consultarUna<{ n: number }>(
      `SELECT count(*)::int AS n FROM ai_accion WHERE usuario_id = $1 AND herramienta = 'reprogramar_tarea' AND estado = 'propuesta' AND argumentos ? 'turno'`,
      [usuario.id],
    );
    let puestas = abiertas?.n ?? 0;

    for (const item of items.filter((i) => i.tipo === "tarea_vencida" && i.venceEn).sort((a, b) => b.score - a.score)) {
      if (puestas >= MAXIMO_TAREAS) break;
      const tarea_id = item.id.split(":")[1];
      if (await yaPropuesta("reprogramar_tarea", { tarea_id }, 14)) continue;
      await guardar("reprogramar_tarea", { tarea_id, nueva_fecha: laborableTras(hoy, 1 + Math.floor(puestas / TAREAS_POR_DIA)), fecha_vista: diaEnRD(item.venceEn) });
      puestas++;
    }
  }

  if (puede("recordar_requisito_mes")) {
    for (const item of items) {
      const que: Requisito | null = item.tipo === "servicio_mensual_incumplido" ? "servicio" : item.tipo === "reunion_mensual_pendiente" ? "reunion" : null;
      const mes = item.id.split(":")[1];
      if (!que || (await yaPropuesta("recordar_requisito_mes", { que, mes }, 60)) || (await sinRequisito(que, mes)).length === 0) continue;
      await guardar("recordar_requisito_mes", { que, mes });
    }
  }
}

/** Un solo aviso por persona y día, a la campana y al teléfono; el tipo «recordatorio» no manda correo. */
async function avisar({ usuario, items }: Persona, hoy: string): Promise<number> {
  const listas = (await consultarUna<{ n: number }>(`SELECT count(*)::int AS n FROM ai_accion a WHERE a.usuario_id = $2 AND ${SQL_VIGENTE}`, [hoy, usuario.id]))?.n ?? 0;
  const vencidos = items.filter((i) => i.severidad === "vencido").length;
  const paraHoy = items.filter((i) => i.severidad === "hoy").length;

  if (listas + vencidos + paraHoy === 0) return 0;

  const en = usuario.idioma === "en";
  const partes = [
    vencidos > 0 && (en ? `${vencidos} overdue` : `${vencidos} ${vencidos === 1 ? "vencido" : "vencidos"}`),
    paraHoy > 0 && (en ? `${paraHoy} for today` : `${paraHoy} para hoy`),
  ].filter(Boolean).join(en ? " and " : " y ");
  const mensaje = [
    partes && (en ? `You have ${partes}.` : `Tienes ${partes}.`),
    listas > 0 && (en ? `I left ${listas} ready for you to approve.` : `Te dejé ${listas} ${listas === 1 ? "lista" : "listas"} para aprobar.`),
  ].filter(Boolean).join(" ");

  return guardarRecordatorios([
    { clave: `elly:turno:${hoy}:${usuario.id}`, usuario_id: usuario.id, titulo: en ? "Elly looked at your day" : "Elly revisó tu día", mensaje, tipo: "recordatorio", enlace: "/inicio" },
  ]);
}

/** `soloA` limita a unas personas (pruebas). Correrlo dos veces el mismo día no repite nada. */
export async function turnoDeElly({ hoy = diaEnRD(), soloA }: { hoy?: string; soloA?: string[] } = {}): Promise<{ personas: number; avisos: number }> {
  if (!esLaborable(hoy)) return { personas: 0, avisos: 0 };

  // Lo que ya no vale se cierra sin aprobador: así se distingue de un «no» de una persona.
  await consultar(
    `UPDATE ai_accion a SET estado = 'rechazada', resultado = '{"texto":"Caducada"}'::jsonb
      WHERE a.estado = 'propuesta' AND a.argumentos ? 'turno' AND ($2::uuid[] IS NULL OR a.usuario_id = ANY($2::uuid[]))
        AND NOT (${SQL_VIGENTE})`,
    [hoy, soloA ?? null],
  );

  // Dirección al final: una tarea ajena solo se le propone si su responsable no puede moverla.
  const ids = await consultar<{ id: string }>(
    `SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE u.activo AND r.nombre <> 'estudiante' AND ($1::uuid[] IS NULL OR u.id = ANY($1::uuid[]))
      ORDER BY (r.nombre IN ('owner', 'developer')), u.created_at`,
    [soloA ?? null],
  );
  let avisos = 0;

  for (let i = 0; i < ids.length; i += PERSONAS_A_LA_VEZ) {
    const fallo = (error: unknown) => (console.error("[elly] turno", error), null);
    const personas = await Promise.all(ids.slice(i, i + PERSONAS_A_LA_VEZ).map(({ id }) => leerPersona(id).catch(fallo)));

    // Se escribe de una en una: la cadena de `ai_accion` ya va en fila y así nadie propone lo mismo a la vez.
    for (const p of personas) {
      if (!p) continue;
      if (p.puedeProponer) await proponer(p, hoy).catch(fallo);
      avisos += (await avisar(p, hoy).catch(fallo)) ?? 0;
    }
  }

  return { personas: ids.length, avisos };
}

import type { UsuarioSesion } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { diaEnRD } from "@/lib/fechas";
import type { PrioridadItem } from "@/lib/prioridades/types";
import { usuarioTienePermiso } from "@/lib/rbac";
import { configDelAgente } from "@/server/ia/agente";
import { registrarAccion } from "@/server/ia/cadena";
import { buscarHerramienta, puedeUsarHerramienta } from "@/server/ia/herramientas";
import {
  esLaborable, prepararExpedientes, prepararNotas, prepararProyectos, prepararRequisitos, prepararSolicitudes, prepararTareas, type Preparada,
} from "@/server/ia/preparar";
import { prepararCartas, prepararRenovaciones, prepararViajes } from "@/server/ia/preparar-comunidad";
import { SQL_VIGENTE, propuestasDeElly } from "@/server/ia/propuestas";
import { reporteSemanal, tareasDeElly } from "@/server/ia/trabajo-solo";
import { itemsDePrioridad } from "@/server/prioridades/motor";
import { usuarioSesionDe } from "@/server/prioridades/suplantar";
import { guardarRecordatorios } from "@/server/push/recordatorios";

/**
 * El turno de la mañana de Elly: sin que nadie le escriba, mira los pendientes de cada persona del equipo, hace lo que
 * puede hacer sola (`trabajo-solo.ts`), deja PREPARADO lo demás (`preparar.ts`) y avisa. Va por reglas y no por modelo:
 * cuesta cero, da siempre lo mismo y se prueba.
 *
 * Aquí no hay sesión de nadie, así que lo que necesita permiso no se ejecuta: se guarda en `ai_accion` (con `turno` en
 * los argumentos) y corre al aprobarlo, con la sesión y los permisos de quien aprueba.
 */
const PERSONAS_A_LA_VEZ = 3;

type Persona = { usuario: UsuarioSesion; agente: string; puedeProponer: boolean; items: PrioridadItem[] };

async function leerPersona(id: string): Promise<Persona | null> {
  const usuario = await usuarioSesionDe(id, { soloActivo: true });
  if (!usuario) return null;

  const [config, items] = await Promise.all([configDelAgente(usuario.rol), itemsDePrioridad(usuario, { sinCache: true })]);
  if (!config.activo) return null;

  return { usuario, agente: config.clave, puedeProponer: config.permiteAcciones && usuarioTienePermiso(usuario, "ia.acciones"), items: items.filter((i) => !i.esperandoA) };
}

/**
 * Ya la espera alguien, o una persona dijo que no hace poco: insistir cada mañana sería peor que no proponer. Se mira en
 * todas las personas: lo mismo no se le propone a dos. Pedir una fecha y moverla son la misma cosa.
 */
async function yaPropuesta(p: Preparada): Promise<boolean> {
  const fechas = ["pedir_fecha_tarea", "reprogramar_tarea"];
  const herramientas = fechas.includes(p.herramienta) ? fechas : [p.herramienta];

  return Boolean(
    await consultarUna(
      `SELECT 1 FROM ai_accion
        WHERE herramienta = ANY($1::text[]) AND argumentos @> $2::jsonb AND argumentos ? 'turno'
          AND (estado = 'propuesta'
               OR (herramienta = $4 AND aprobador_id IS NOT NULL AND created_at > now() - make_interval(days => $3)
                   AND (estado = 'rechazada' OR ($4 IN ('pedir_fecha_tarea', 'escribir_patrocinador') AND estado = 'ejecutada'))))
        LIMIT 1`,
      [herramientas, JSON.stringify(p.clave), p.descanso, p.herramienta],
    ),
  );
}

async function proponer({ usuario, agente, items }: Persona, hoy: string): Promise<void> {
  const coordina = usuarioTienePermiso(usuario, "operaciones.escribir");
  const fallo = (error: unknown) => (console.error("[elly] preparar", error), [] as Preparada[]);
  // Cada una por su lado: si una consulta falla, las demás propuestas salen igual.
  const grupos = await Promise.all([
    prepararTareas(items, hoy, coordina).catch(fallo),
    prepararProyectos(items, hoy).catch(fallo),
    prepararRequisitos(items).catch(fallo),
    prepararSolicitudes(items).catch(fallo),
    prepararExpedientes(items).catch(fallo),
    prepararNotas(items).catch(fallo),
    prepararCartas(items).catch(fallo),
    prepararRenovaciones(items, hoy).catch(fallo),
    prepararViajes(usuario.id, usuarioTienePermiso(usuario, "transporte.gestionar")).catch(fallo),
  ]);

  for (const p of grupos.flat()) {
    if (!puedeUsarHerramienta(usuario, buscarHerramienta(p.herramienta)!, "acciones")) continue;
    if (p.herramienta === "invitar_estudiante" && !usuarioTienePermiso(usuario, "expedientes.escribir")) continue;
    if (p.herramienta === "poner_notas_finales") await cerrarNotasViejas(p.argumentos);
    if (await yaPropuesta(p)) continue;
    await registrarAccion({ usuarioId: usuario.id, agente, herramienta: p.herramienta, argumentos: { ...p.argumentos, turno: hoy }, estado: "propuesta" });
  }
}

/** Si cambió una calificación, la propuesta anterior enseña notas que ya no son. */
const cerrarNotasViejas = (a: Record<string, string>) =>
  consultar(
    `UPDATE ai_accion SET estado = 'rechazada', resultado = '{"texto":"Caducada"}'::jsonb
      WHERE estado = 'propuesta' AND herramienta = 'poner_notas_finales' AND argumentos @> $1::jsonb AND argumentos->>'huella' <> $2`,
    [JSON.stringify({ clase_id: a.clase_id, periodo_id: a.periodo_id }), a.huella],
  );

/**
 * Una propuesta abierta frena que se le proponga lo mismo a otra persona. Si quien la tenía ya no está o ya no puede
 * aprobarla, se cierra (sin aprobador, como toda caducidad) para que le llegue a alguien que sí.
 */
async function soltarSinDueno(soloA?: string[]): Promise<void> {
  const abiertas = await consultar<{ id: string; usuario_id: string; herramienta: string }>(
    `SELECT id, usuario_id, herramienta FROM ai_accion
      WHERE estado = 'propuesta' AND argumentos ? 'turno' AND ($1::uuid[] IS NULL OR usuario_id = ANY($1::uuid[]))`,
    [soloA ?? null],
  );
  const sueltas: string[] = [];

  for (const dueno of new Set(abiertas.map((a) => a.usuario_id))) {
    const usuario = await usuarioSesionDe(dueno, { soloActivo: true });

    for (const a of abiertas.filter((x) => x.usuario_id === dueno)) {
      const herramienta = buscarHerramienta(a.herramienta);
      if (!usuario || !herramienta || !puedeUsarHerramienta(usuario, herramienta, "acciones")) sueltas.push(a.id);
    }
  }
  if (sueltas.length === 0) return;
  await consultar(`UPDATE ai_accion SET estado = 'rechazada', resultado = '{"texto":"Caducada"}'::jsonb WHERE id = ANY($1::uuid[]) AND estado = 'propuesta'`, [sueltas]);
}

/** Un solo aviso por persona y día, a la campana y al teléfono; el tipo «recordatorio» no manda correo. */
async function avisar({ usuario, items }: Persona, hoy: string, nuevas: number): Promise<number> {
  const en = usuario.idioma === "en";
  const listas = (await propuestasDeElly(usuario, en ? "en" : "es")).length;
  const vencidos = items.filter((i) => i.severidad === "vencido").length;
  const paraHoy = items.filter((i) => i.severidad === "hoy").length;

  if (listas + vencidos + paraHoy + nuevas === 0) return 0;

  const partes = [
    vencidos > 0 && (en ? `${vencidos} overdue` : `${vencidos} ${vencidos === 1 ? "vencido" : "vencidos"}`),
    paraHoy > 0 && (en ? `${paraHoy} for today` : `${paraHoy} para hoy`),
  ].filter(Boolean).join(en ? " and " : " y ");
  const mensaje = [
    partes && (en ? `You have ${partes}.` : `Tienes ${partes}.`),
    nuevas > 0 && (en ? `I created ${nuevas} ${nuevas === 1 ? "task" : "tasks"} for you.` : `Te creé ${nuevas} ${nuevas === 1 ? "tarea" : "tareas"}.`),
    listas > 0 && (en ? `I left ${listas} ready for you to approve.` : `Te dejé ${listas} ${listas === 1 ? "lista" : "listas"} para aprobar.`),
  ].filter(Boolean).join(" ");

  return guardarRecordatorios([
    { clave: `elly:turno:${hoy}:${usuario.id}`, usuario_id: usuario.id, titulo: en ? "Elly looked at your day" : "Elly revisó tu día", mensaje, tipo: "recordatorio", enlace: "/inicio" },
  ]);
}

/** `soloA` limita a unas personas (pruebas). Correrlo dos veces el mismo día no repite nada. */
export async function turnoDeElly({ hoy = diaEnRD(), soloA }: { hoy?: string; soloA?: string[] } = {}): Promise<{ personas: number; avisos: number }> {
  if (!esLaborable(hoy)) return { personas: 0, avisos: 0 };
  const fallo = (error: unknown) => (console.error("[elly] turno", error), null);

  // Lo que ya no vale se cierra sin aprobador: así se distingue de un «no» de una persona.
  await consultar(
    `UPDATE ai_accion a SET estado = 'rechazada', resultado = '{"texto":"Caducada"}'::jsonb
      WHERE a.estado = 'propuesta' AND a.argumentos ? 'turno' AND ($2::uuid[] IS NULL OR a.usuario_id = ANY($2::uuid[]))
        AND NOT (${SQL_VIGENTE})`,
    [hoy, soloA ?? null],
  );
  await soltarSinDueno(soloA).catch(fallo);
  // Primero sus tareas: así ya cuentan en la lista de cada persona.
  const nuevas = (await tareasDeElly(hoy, soloA).catch(fallo)) ?? new Map<string, number>();

  // Dirección al final: una tarea ajena solo se le propone si su responsable no la está moviendo ya.
  const ids = await consultar<{ id: string }>(
    `SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE u.activo AND r.nombre <> 'estudiante' AND ($1::uuid[] IS NULL OR u.id = ANY($1::uuid[]))
      ORDER BY (r.nombre IN ('owner', 'developer')), u.created_at`,
    [soloA ?? null],
  );
  let avisos = 0;

  for (let i = 0; i < ids.length; i += PERSONAS_A_LA_VEZ) {
    const personas = await Promise.all(ids.slice(i, i + PERSONAS_A_LA_VEZ).map(({ id }) => leerPersona(id).catch(fallo)));

    // Se escribe de una en una: la cadena de `ai_accion` ya va en fila y así nadie propone lo mismo a la vez.
    for (const p of personas) {
      if (!p) continue;
      if (p.puedeProponer) await proponer(p, hoy).catch(fallo);
      avisos += (await avisar(p, hoy, nuevas.get(p.usuario.id) ?? 0).catch(fallo)) ?? 0;
    }
  }
  await reporteSemanal(hoy, soloA).catch(fallo);

  return { personas: ids.length, avisos };
}

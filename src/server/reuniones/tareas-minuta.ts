import { registrar } from "@/lib/auditoria";
import type { UsuarioSesion } from "@/lib/auth";
import { consultar, enTransaccion } from "@/lib/db";
import { claveDia, diaEnRD, fechaCorta } from "@/lib/fechas";
import { agenteDeRol } from "@/lib/ia-agentes";
import { fechaDeMinuta, personaDeLinea, tareasDeMinuta } from "@/lib/minuta-tareas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { registrarAccion } from "@/server/ia/cadena";
import { insertarTarea } from "@/server/operaciones/insertar-tarea";
import { usuarioSesionDe } from "@/server/prioridades/suplantar";
import { guardarRecordatorios } from "@/server/push/recordatorios";

/**
 * De la minuta guardada a tareas con responsable y fecha. La tarea lleva en `metadata` la reunión y la línea de donde
 * salió: así guardar la minuta dos veces o aprobar en dos sitios no la crea dos veces. A propósito NO lleva la marca
 * `elly`, que es la de las tareas que ella misma cierra cada mañana (`trabajo-solo.ts`).
 */
const HERRAMIENTA = "crear_tarea_reunion";

export type PersonaReunion = { id: string; nombre: string };
export type TareaMinuta = {
  clave: string;
  que: string;
  personaId: string | null;
  fecha: string | null;
  /** Ya existe como tarea. */
  creada: { estado: string; persona: string | null; fecha: string | null } | null;
  /** Espera la aprobación de coordinación. */
  pedida: boolean;
};
export type EntradaTarea = { clave: string; personaId: string; fecha: string | null };

/** A quién se le puede encargar algo: el equipo que estuvo convocado. A un estudiante, no. */
export async function personasDeReunion(reunionId: string): Promise<PersonaReunion[]> {
  return consultar<PersonaReunion>(
    `SELECT u.id, u.nombre FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE u.activo AND r.nombre <> 'estudiante'
        AND (u.id IN (SELECT usuario_id FROM reunion_participante WHERE reunion_id = $1) OR u.id = (SELECT organizador_usuario_id FROM reunion WHERE id = $1))
      ORDER BY u.nombre`,
    [reunionId],
  );
}

async function minutaDe(reunionId: string) {
  const [r] = await consultar<{ minuta: string | null; huella: string | null }>("SELECT conclusiones_o_minuta AS minuta, md5(conclusiones_o_minuta) AS huella FROM reunion WHERE id = $1 AND estado <> 'cancelada'", [reunionId]);

  return { lineas: tareasDeMinuta(r?.minuta ?? null), huella: r?.huella ?? "" };
}

export async function tareasDeLaMinuta(reunionId: string, usuarioId: string): Promise<{ tareas: TareaMinuta[]; personas: PersonaReunion[] }> {
  const { lineas, huella } = await minutaDe(reunionId);
  if (lineas.length === 0) return { tareas: [], personas: [] };

  const [personas, creadas, pedidas] = await Promise.all([
    personasDeReunion(reunionId),
    consultar<{ clave: string; estado: string; persona: string | null; fecha: string | null }>(
      `SELECT t.metadata->>'linea' AS clave, t.estado, t.fecha_limite::text AS fecha,
              (SELECT string_agg(u.nombre, ', ' ORDER BY u.nombre) FROM tarea_asignado ta JOIN usuario u ON u.id = ta.usuario_id WHERE ta.tarea_id = t.id) AS persona
         FROM tarea t WHERE t.metadata->>'reunion' = $1`,
      [reunionId],
    ),
    consultar<{ clave: string }>(
      `SELECT argumentos->>'linea' AS clave FROM ai_accion
        WHERE herramienta = '${HERRAMIENTA}' AND estado = 'propuesta' AND usuario_id <> $2 AND argumentos ? 'pedida_por'
          AND argumentos->>'reunion_id' = $1 AND argumentos->>'huella' = $3`,
      [reunionId, usuarioId, huella],
    ),
  ]);
  const hoy = claveDia();

  return {
    personas,
    tareas: lineas.map((l) => ({
      clave: l.clave,
      que: l.que,
      personaId: personaDeLinea(l.quien, personas)?.id ?? null,
      // Una fecha que ya pasó no sirve de límite: se deja en blanco para que alguien la ponga.
      fecha: l.fecha && l.fecha >= hoy ? l.fecha : null,
      creada: creadas.find((c) => c.clave === l.clave) ?? null,
      pedida: pedidas.some((p) => p.clave === l.clave),
    })),
  };
}

/** Crea las que falten y devuelve sus ids. Quién puede hacerlo lo mira quien llama. */
export async function crearTareasDeMinuta(usuario: { id: string; realId?: string }, reunionId: string, entradas: readonly EntradaTarea[]): Promise<string[]> {
  const personas = await personasDeReunion(reunionId);
  const creadas = await enTransaccion(async (cliente) => {
    // La reunión bloqueada pone en fila dos aprobaciones a la vez: la segunda ya ve la tarea de la primera.
    const { rows } = await cliente.query<{ folio: string; titulo: string; fecha: string; minuta: string | null }>(
      "SELECT folio::text AS folio, titulo, fecha::text AS fecha, conclusiones_o_minuta AS minuta FROM reunion WHERE id = $1 AND estado <> 'cancelada' FOR UPDATE",
      [reunionId],
    );
    const reunion = rows[0];
    if (!reunion) return [];
    const lineas = tareasDeMinuta(reunion.minuta);
    const hechas: { id: string; titulo: string }[] = [];

    for (const e of entradas) {
      const linea = lineas.find((l) => l.clave === e.clave);
      if (!linea || !personas.some((p) => p.id === e.personaId)) continue;
      const ya = await cliente.query("SELECT 1 FROM tarea WHERE metadata->>'reunion' = $1 AND metadata->>'linea' = $2", [reunionId, linea.clave]);
      if (ya.rows.length > 0) continue;

      // Solo su línea y de qué reunión sale: el resto de la minuta puede tratar de otras personas.
      const origen = `Reunión #${reunion.folio} · ${reunion.titulo} · ${fechaCorta(reunion.fecha, "es")}`;
      const titulo = linea.que.length > 160 ? `${linea.que.slice(0, 159).trimEnd()}…` : linea.que;
      const id = await insertarTarea(cliente, {
        titulo, descripcion: linea.que.length > 160 ? `${linea.que}\n\n${origen}` : origen, limite: fechaDeMinuta(e.fecha ?? "") ?? "",
        asignados: [e.personaId], asignadoPor: usuario.realId ?? usuario.id, metadata: { reunion: reunionId, linea: linea.clave },
      });
      hechas.push({ id, titulo });
    }

    return hechas;
  });

  for (const { id, titulo } of creadas) await registrar({ usuarioId: usuario.id, accion: "tarea.creada", entidad: "tarea", entidadId: id, datos: { titulo, reunion: reunionId } });

  return creadas.map((c) => c.id);
}

/** Deja propuestas en Inicio de `para`. Lo que ya espera, o alguien ya decidió, no se repite. Devuelve cuántas nuevas. */
async function proponer(para: UsuarioSesion, reunionId: string, entradas: readonly EntradaTarea[], pedidaPor?: string): Promise<number> {
  const { lineas, huella } = await minutaDe(reunionId);
  let nuevas = 0;

  // Con la minuta cambiada, lo propuesto antes ya no vale (sin aprobador: no fue un «no» de nadie).
  await consultar(
    `UPDATE ai_accion SET estado = 'rechazada', resultado = '{"texto":"Caducada"}'::jsonb
      WHERE herramienta = '${HERRAMIENTA}' AND estado = 'propuesta' AND argumentos->>'reunion_id' = $1 AND argumentos->>'huella' <> $2`,
    [reunionId, huella],
  );
  const vistas = await consultar<{ clave: string }>(
    `SELECT argumentos->>'linea' AS clave FROM ai_accion
      WHERE herramienta = '${HERRAMIENTA}' AND argumentos->>'reunion_id' = $1 AND usuario_id = $2 AND (estado = 'propuesta' OR (aprobador_id IS NOT NULL AND NOT $3::boolean))
     UNION ALL SELECT metadata->>'linea' FROM tarea WHERE metadata->>'reunion' = $1`,
    [reunionId, para.id, Boolean(pedidaPor)],
  );

  for (const e of entradas) {
    const linea = lineas.find((l) => l.clave === e.clave);
    if (!linea || vistas.some((v) => v.clave === e.clave)) continue;
    await registrarAccion({
      usuarioId: para.id, agente: agenteDeRol(para.rol), herramienta: HERRAMIENTA, estado: "propuesta",
      argumentos: { reunion_id: reunionId, linea: linea.clave, que: linea.que, persona_id: e.personaId, limite: e.fecha ?? "", huella, turno: diaEnRD(), ...(pedidaPor ? { pedida_por: pedidaPor } : {}) },
    });
    nuevas++;
  }

  return nuevas;
}

const puedeCrear = (u: UsuarioSesion) => usuarioTienePermiso(u, "operaciones.escribir");

/** Al guardar la minuta: lo que ya trae responsable queda listo en Inicio de quien la guardó, si puede crear tareas. */
export async function prepararTareasDeMinuta(usuario: UsuarioSesion, reunionId: string): Promise<number> {
  const { tareas } = await tareasDeLaMinuta(reunionId, usuario.id);
  if (puedeCrear(usuario) && usuarioTienePermiso(usuario, "ia.acciones")) {
    await proponer(usuario, reunionId, tareas.flatMap((t) => (t.personaId ? [{ clave: t.clave, personaId: t.personaId, fecha: t.fecha }] : [])));
  }

  return tareas.filter((t) => !t.creada).length;
}

/** Quien dirige sin poder crear tareas se las pide a la primera persona de administración que sí puede. */
async function pedirACoordinacion(usuario: UsuarioSesion, reunionId: string, entradas: readonly EntradaTarea[]): Promise<number | null> {
  const candidatos = await consultar<{ id: string }>(
    "SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo AND u.id <> $1 AND r.nombre IN ('admin', 'owner') ORDER BY (r.nombre = 'admin') DESC, u.created_at LIMIT 10",
    [usuario.id],
  );
  for (const { id } of candidatos) {
    const quien = await usuarioSesionDe(id, { soloActivo: true });
    if (!quien || !puedeCrear(quien) || !usuarioTienePermiso(quien, "ia.acciones")) continue;
    const n = await proponer(quien, reunionId, entradas, usuario.nombre);
    const en = quien.idioma === "en";

    if (n > 0) {
      await guardarRecordatorios([{
        clave: `elly:minuta:${reunionId}:${diaEnRD()}:${quien.id}`, usuario_id: quien.id, tipo: "recordatorio", enlace: "/inicio",
        titulo: en ? "Meeting tasks to approve" : "Tareas de una reunión por aprobar", mensaje: `${usuario.nombre} · ${n}`,
      }]);
    }
    return n;
  }

  return null;
}

/** El botón del acta: las crea, o las pide si la persona no puede. `null` = no hay a quién pedírselas. */
export async function resolverTareasDeMinuta(usuario: UsuarioSesion, reunionId: string, entradas: readonly EntradaTarea[]): Promise<number | null> {
  if (puedeCrear(usuario)) return (await crearTareasDeMinuta(usuario, reunionId, entradas)).length;
  const personas = await personasDeReunion(reunionId);

  return pedirACoordinacion(usuario, reunionId, entradas.filter((e) => personas.some((p) => p.id === e.personaId)));
}

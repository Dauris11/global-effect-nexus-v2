import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { FAMILIA_FIJA, GENEROS } from "@/lib/expedientes";
import { claveDia } from "@/lib/fechas";
import { ESTADOS_EDITABLES, faltantes, fichaDeFormData, INGRESOS_PADRES, type FichaReclutado } from "@/lib/reclutamiento";
import { cambioDesde, cedulaRepetida } from "@/server/expedientes/duplicado";
import { tomarAprobada, traspasarAlExpediente } from "@/server/habitudes/precalificacion";

/**
 * Lecturas y escrituras del reclutamiento de Habitudes sin Next (sin sesión, sin caché ni
 * avisos): `reclutamiento.ts` y `reclutamiento-acciones.ts` validan la sesión y llaman aquí, y
 * la prueba contra la base (`scripts/probar-reclutamiento-visita-bd.ts`) llama aquí directo.
 */

export type ContextoReclutador = { usuarioId: string; nombre: string; esDirector: boolean };

export type EstadoReclutamiento = {
  estado: "inicial" | "ok" | "no_permitido" | "no_encontrado" | "invalido" | "motivo_requerido" | "sin_precalificacion" | "cedula_repetida" | "cambio" | "error";
  id?: string;
  /** Obligatorios que faltan: la pantalla salta al paso del primero. */
  faltan?: string[];
};

export type FilaCandidato = {
  id: string;
  nombre: string;
  estado: string;
  creado: string;
  liceo_id: string | null;
  liceo_nombre: string | null;
  grado: string | null;
  seccion: string | null;
  foto_ruta: string | null;
  reclutado_por: string | null;
  reclutado_por_nombre: string | null;
  reclutador_foto_ruta: string | null;
  filtro_por_nombre: string | null;
  filtro_en: string | null;
  validado_por_nombre: string | null;
  validado_en: string | null;
  /** Motivo de la última decisión (p. ej. por qué se devolvió). */
  motivo_decision: string | null;
  /** Solo en `no_calificado` (0206): por qué no pasó la entrevista y la nota del reclutador. */
  descalificacion_motivo: "indice_academico" | "condicion_vida" | null;
  descalificacion_nota: string | null;
  visita_id: string | null;
  visita_fecha: string | null;
  /** Del récord del liceo ya confirmado: el antecedente con el que llegó a la entrevista. */
  promedio_liceo: number | null;
  ficha: FichaReclutado;
};

// `activo` también (dic 2026): el profesor sigue a su reclutado hasta que es becado, no lo pierde de vista al llegar.
// `entrevistado` y `no_calificado` (0206): la entrevista es la primera fase y el profesor ve también a quien no calificó.
const ESTADOS_EMBUDO = ["entrevistado", "reclutado", "postulado", "academia_liderazgo", "activo", "retirado", "no_calificado"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const esUuid = (v: string) => UUID.test(v);

const texto = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

/**
 * El profesor ve SOLO a quien él reclutó (la Fundación lo pidió así: cada uno responde por sus
 * fichas), por su cuenta y nunca por el nombre escrito: dos profesores pueden llamarse igual. Una ficha vieja sin
 * `reclutado_por` la ve el director (`habitudes.supervisar`, ve todas) hasta que Administración le ponga su profesor.
 * Quien la use pone `estudiante e` y, en `$2` y `$3`, si dirige y su id.
 */
export const SQL_CANDIDATO_VISIBLE = `($2::boolean = true
            OR e.reclutado_por = $3::uuid)`;

export async function cargarCandidatos(ctx: ContextoReclutador, id?: string): Promise<FilaCandidato[]> {
  if (id && !esUuid(id)) return [];

  const filas = await consultar<Omit<FilaCandidato, "ficha"> & Record<string, unknown>>(
    `SELECT e.id, e.nombre, e.estado::text AS estado,
            to_char(e.created_at AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS creado,
            coalesce(e.liceo_id, le.liceo_id)::text AS liceo_id,
            coalesce(l.nombre, nullif(e.centro_educativo, '')) AS liceo_nombre,
            le.grado, le.seccion,
            e.updated_at::text AS version,
            e.foto_url AS foto_ruta,
            e.reclutado_por::text AS reclutado_por,
            coalesce(ur.nombre, e.facilitador_habitudes) AS reclutado_por_nombre,
            ur.foto_url AS reclutador_foto_ruta,
            uf.nombre AS filtro_por_nombre,
            to_char(e.filtro_habitudes_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS filtro_en,
            ua.nombre AS validado_por_nombre,
            to_char(e.validado_admin_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS validado_en,
            (SELECT et.motivo FROM public.estudiante_etapa et
              WHERE et.estudiante_id = e.id AND et.estado_nuevo = e.estado
              ORDER BY et.creado_en DESC LIMIT 1) AS motivo_decision,
            e.descalificacion_motivo,
            e.descalificacion_nota,
            -- Al profesor le importa el índice con el que lo presentó; el que cierra 6.º después no lo cambia.
            COALESCE(e.promedio_ingreso, e.promedio_secundaria)::float8 AS promedio_liceo,
            e.visita_reclutamiento_id::text AS visita_id,
            to_char(vi.fecha_visita, 'YYYY-MM-DD') AS visita_fecha,
            -- Ficha: mismas claves que el FormData del formulario guiado.
            e.cedula, e.email::text AS email, e.telefono, e.fecha_nacimiento::text AS fecha_nacimiento,
            e.lugar_nacimiento, e.nacionalidad, e.genero::text AS genero, e.sexo_documento, e.religion,
            e.programa, e.notas_adicionales, e.breve_historia_habitudes,
            o.historia_de_vida, o.situacion_familiar, o.situacion_economica, o.ingreso_padres, o.motivo_beca, o.metas_academicas,
            v.con_quien_vive, v.por_que_vive_con_esa_persona, v.hermanos_cantidad, v.casa_propia, v.tipo_casa,
            v.bano_dentro, v.habitaciones, v.camas, v.quienes_duermen_cama, v.direccion, v.municipio, v.sector,
            v.comunidad, v.ciudad_residencia, v.pais_residencia,
            s.enfermedades, s.alergias, s.contacto_emergencia_nombre, s.contacto_emergencia_telefono
       FROM public.estudiante e
       LEFT JOIN public.habitudes_liceo_estudiante le ON le.estudiante_id = e.id AND le.activo = true
       LEFT JOIN public.habitudes_liceo l ON l.id = coalesce(e.liceo_id, le.liceo_id)
       LEFT JOIN public.perfil_socioeconomico o ON o.estudiante_id = e.id
       LEFT JOIN public.perfil_vivienda v ON v.estudiante_id = e.id
       LEFT JOIN public.perfil_salud s ON s.estudiante_id = e.id
       LEFT JOIN public.usuario ur ON ur.id = e.reclutado_por
       LEFT JOIN public.usuario uf ON uf.id = e.filtro_habitudes_por
       LEFT JOIN public.usuario ua ON ua.id = e.validado_admin_por
       LEFT JOIN public.habitudes_visita_evidencia vi ON vi.id = e.visita_reclutamiento_id
      WHERE e.estado::text = ANY($1::text[])
        AND ${SQL_CANDIDATO_VISIBLE}
        -- De los activos y los retirados, solo los que llegaron por el reclutamiento de Habitudes: el director no ve a todos los becados.
        AND (e.estado::text NOT IN ('activo', 'retirado') OR e.reclutado_por IS NOT NULL OR e.visita_reclutamiento_id IS NOT NULL)
        AND ($4::uuid IS NULL OR e.id = $4::uuid)
      ORDER BY CASE e.estado::text WHEN 'entrevistado' THEN 0 WHEN 'reclutado' THEN 1 WHEN 'postulado' THEN 2 WHEN 'academia_liderazgo' THEN 3 WHEN 'activo' THEN 4 ELSE 5 END,
               e.created_at DESC`,
    [ESTADOS_EMBUDO, ctx.esDirector, ctx.usuarioId, id ?? null],
  );

  if (filas.length === 0) return [];

  const familiares = await consultar<{ estudiante_id: string; parentesco: string; nombre: string | null; edad: number | null; telefono: string | null; profesion: string | null }>(
    `SELECT estudiante_id::text AS estudiante_id, parentesco::text AS parentesco, nombre, edad, telefono, profesion
       FROM public.familiar
      WHERE estudiante_id = ANY($1::uuid[]) AND parentesco = ANY($2::parentesco[])`,
    [filas.map((f) => f.id), FAMILIA_FIJA],
  );
  const familiaPorId = new Map<string, FichaReclutado>();

  for (const f of familiares) {
    const ficha = familiaPorId.get(f.estudiante_id) ?? {};

    ficha[`${f.parentesco}_nombre`] = texto(f.nombre);
    ficha[`${f.parentesco}_edad`] = texto(f.edad);
    ficha[`${f.parentesco}_telefono`] = texto(f.telefono);
    ficha[`${f.parentesco}_profesion`] = texto(f.profesion);
    familiaPorId.set(f.estudiante_id, ficha);
  }

  return filas.map((f) => {
    const ficha: FichaReclutado = {
      liceo_id: texto(f.liceo_id),
      grado: texto(f.grado),
      seccion: texto(f.seccion),
      nombre: f.nombre,
      // Viaja con la ficha y con su borrador: al guardar se sabe si otra persona la cambió entre medias.
      version: texto(f.version),
      ...familiaPorId.get(f.id),
    };

    for (const clave of [
      "cedula", "email", "telefono", "fecha_nacimiento", "lugar_nacimiento", "nacionalidad", "genero", "sexo_documento",
      "religion", "programa", "notas_adicionales", "breve_historia_habitudes", "historia_de_vida", "situacion_familiar",
      "situacion_economica", "ingreso_padres", "motivo_beca", "metas_academicas", "con_quien_vive", "por_que_vive_con_esa_persona",
      "hermanos_cantidad", "casa_propia", "tipo_casa", "bano_dentro", "habitaciones", "camas", "quienes_duermen_cama",
      "direccion", "municipio", "sector", "comunidad", "ciudad_residencia", "pais_residencia", "enfermedades", "alergias",
      "contacto_emergencia_nombre", "contacto_emergencia_telefono",
    ]) {
      ficha[clave] = texto(f[clave]);
    }

    return {
      id: f.id,
      nombre: f.nombre,
      estado: f.estado,
      creado: f.creado,
      liceo_id: f.liceo_id,
      liceo_nombre: f.liceo_nombre,
      grado: f.grado,
      seccion: f.seccion,
      foto_ruta: f.foto_ruta,
      reclutado_por: f.reclutado_por,
      reclutado_por_nombre: f.reclutado_por_nombre,
      reclutador_foto_ruta: f.reclutador_foto_ruta,
      filtro_por_nombre: f.filtro_por_nombre,
      filtro_en: f.filtro_en,
      validado_por_nombre: f.validado_por_nombre,
      validado_en: f.validado_en,
      motivo_decision: f.motivo_decision,
      descalificacion_motivo: f.descalificacion_motivo,
      descalificacion_nota: f.descalificacion_nota,
      visita_id: f.visita_id,
      visita_fecha: f.visita_fecha,
      promedio_liceo: f.promedio_liceo,
      ficha,
    };
  });
}

/** Una visita desde la que se puede reclutar: del propio profesor, o cualquiera para el director. */
export async function visitaDelReclutador(
  ctx: ContextoReclutador,
  visitaId: string,
): Promise<{ id: string; liceo_id: string; liceo_nombre: string; fecha: string } | null> {
  if (!esUuid(visitaId)) return null;

  return consultarUna(
    `SELECT v.id::text AS id, v.liceo_id::text AS liceo_id, l.nombre AS liceo_nombre,
            to_char(v.fecha_visita, 'YYYY-MM-DD') AS fecha
       FROM public.habitudes_visita_evidencia v
       JOIN public.habitudes_liceo l ON l.id = v.liceo_id
      WHERE v.id = $1 AND ($2::boolean = true OR v.facilitador_id = $3::uuid)`,
    [visitaId, ctx.esDirector, ctx.usuarioId],
  );
}

const txt = (d: FormData, k: string, max = 2000): string | null => {
  const v = String(d.get(k) ?? "").trim();

  return v === "" ? null : v.slice(0, max);
};

const num = (d: FormData, k: string): number | null => {
  const v = String(d.get(k) ?? "").trim();

  if (v === "") return null;
  const n = Number(v);

  // Acotado: el formulario guiado no pasa por la validación nativa del navegador y un número
  // de veinte cifras haría fallar toda la ficha con «integer out of range».
  return Number.isFinite(n) ? Math.min(999, Math.max(0, Math.trunc(n))) : null;
};

/**
 * Crea o actualiza la ficha del reclutado. Valida igual que el formulario guiado
 * (`faltantes`), porque el cliente se puede saltar. Devuelve `esNuevo` y el nombre para que la
 * acción avise al director solo la primera vez.
 *
 * Una ficha NUEVA sale siempre de una precalificación aprobada (0246), que manda en el liceo y en quién reclutó, y deja
 * su récord en el expediente. Las que ya existían se siguen editando igual.
 */
export async function guardarReclutadoEnBase(
  ctx: ContextoReclutador,
  datos: FormData,
): Promise<EstadoReclutamiento & { esNuevo?: boolean; nombre?: string }> {
  const id = String(datos.get("id") ?? "").trim();
  const esNuevo = !id;
  const nombre = String(datos.get("nombre") ?? "").trim().slice(0, 160);
  let liceoId = String(datos.get("liceo_id") ?? "").trim();
  const precalificacionId = String(datos.get("precalificacion_id") ?? "").trim();
  const genero = txt(datos, "genero", 30);

  if (id && !esUuid(id)) return { estado: "no_encontrado" };

  const faltan = faltantes(fichaDeFormData(datos), esNuevo);

  if (faltan.length > 0) return { estado: "invalido", faltan };
  if (genero && !(GENEROS as readonly string[]).includes(genero)) return { estado: "invalido", faltan: ["genero"] };

  if (!esNuevo && !esUuid(liceoId)) return { estado: "invalido", faltan: ["liceo_id"] };
  const ingreso = txt(datos, "ingreso_padres", 20);

  if (ingreso && !(INGRESOS_PADRES as readonly string[]).includes(ingreso)) return { estado: "invalido", faltan: ["ingreso_padres"] };

  const fechaRaw = txt(datos, "fecha_nacimiento", 20);
  const fechaNac = fechaRaw && /^\d{4}-\d{2}-\d{2}$/.test(fechaRaw) ? fechaRaw : null;
  const historia = txt(datos, "breve_historia_habitudes", 2000) ?? txt(datos, "historia_de_vida", 2000);
  let estudianteId = id;

  const r = await enTransaccion(async (c) => {
    const previa = esNuevo ? await tomarAprobada(c, ctx, precalificacionId) : null;

    if (esNuevo && !previa) return "sin_precalificacion" as const;
    if (previa) liceoId = previa.liceo_id;
    // Si entrevista el director, la ficha sigue siendo del profesor que la trajo: si no, dejaría de verla.
    const reclutador = previa ? { id: previa.profesor_id, nombre: previa.profesor } : { id: ctx.usuarioId, nombre: ctx.nombre };
    const liceo = (
      await c.query<{ id: string; nombre: string; director_nombre: string | null; municipio: string | null; sector: string | null }>(
        `SELECT id, nombre, director_nombre, municipio, sector FROM public.habitudes_liceo WHERE id = $1 AND activo = true`,
        [liceoId],
      )
    ).rows[0];

    if (!liceo) return "no_encontrado" as const;

    const comunes = [
      nombre, txt(datos, "cedula", 40), txt(datos, "email", 160), txt(datos, "telefono", 40), fechaNac,
      txt(datos, "lugar_nacimiento", 120), txt(datos, "nacionalidad", 80), genero, txt(datos, "sexo_documento", 30),
      txt(datos, "religion", 80), txt(datos, "programa", 160), liceo.nombre, txt(datos, "notas_adicionales", 2000),
      liceo.id, liceo.nombre, liceo.director_nombre, reclutador.nombre, historia, reclutador.id, previa?.visita_id ?? null,
    ];

    if (esNuevo) {
      if (await cedulaRepetida(c, txt(datos, "cedula", 40))) return "cedula_repetida" as const;
      const ins = await c.query<{ id: string }>(
        `INSERT INTO public.estudiante (
           nombre, cedula, email, telefono, fecha_nacimiento, lugar_nacimiento,
           nacionalidad, genero, sexo_documento, religion, programa,
           donde_estudia, notas_adicionales,
           liceo_id, centro_educativo, director_centro,
           facilitador_habitudes, breve_historia_habitudes, reclutado_por, visita_reclutamiento_id, estado
         ) VALUES (
           $1, $2, $3, $4, $5::date, $6, COALESCE($7, 'Dominicana'), $8::genero, $9, $10, $11,
           $12, $13, $14, $15, $16, $17, $18, $19, $20, 'entrevistado'::estado_estudiante
         )
         RETURNING id`,
        comunes,
      );

      estudianteId = ins.rows[0].id;
      await c.query(
        `INSERT INTO public.estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, usuario_id, motivo, fecha_efectiva)
         VALUES ($1, NULL, 'entrevistado'::estado_estudiante, $2, $3, $4::date)`,
        // La ficha nace en la entrevista (0206): queda «entrevistado» hasta que el reclutador decida.
        [estudianteId, ctx.usuarioId, `Entrevistado en ${liceo.nombre}`, claveDia()],
      );
    } else {
      const actual = (
        await c.query<{ estado: string; reclutado_por: string | null; version: string }>(
          `SELECT estado::text AS estado, reclutado_por::text AS reclutado_por, updated_at::text AS version
             FROM public.estudiante WHERE id = $1 FOR UPDATE`,
          [estudianteId],
        )
      ).rows[0];

      if (!actual) return "no_encontrado" as const;
      if (!ESTADOS_EDITABLES.includes(actual.estado)) return "no_permitido" as const;
      // Misma regla que la lista: el profesor solo toca las fichas que él reclutó.
      if (!ctx.esDirector && actual.reclutado_por !== ctx.usuarioId) return "no_permitido" as const;
      if (cambioDesde(datos, actual.version)) return "cambio" as const;
      if (await cedulaRepetida(c, txt(datos, "cedula", 40), estudianteId)) return "cedula_repetida" as const;

      await c.query(
        `UPDATE public.estudiante
            SET nombre = $2, cedula = $3, email = $4, telefono = $5, fecha_nacimiento = $6::date,
                lugar_nacimiento = $7, nacionalidad = COALESCE($8, nacionalidad, 'Dominicana'),
                genero = $9::genero, sexo_documento = $10, religion = $11, programa = $12,
                donde_estudia = $13, notas_adicionales = $14, liceo_id = $15, centro_educativo = $16,
                director_centro = coalesce($17, director_centro),
                facilitador_habitudes = coalesce(facilitador_habitudes, $18),
                breve_historia_habitudes = coalesce($19, breve_historia_habitudes),
                reclutado_por = coalesce(reclutado_por, $20),
                visita_reclutamiento_id = coalesce(visita_reclutamiento_id, $21)
          WHERE id = $1`,
        [estudianteId, ...comunes],
      );
    }

    // Enlaza al estudiante al catálogo de alumnos del liceo en Habitudes.
    const grado = txt(datos, "grado", 40) ?? "5to Secundaria";
    const seccion = txt(datos, "seccion", 20) ?? "A";
    const yaLiceo = await c.query<{ id: string }>(
      `SELECT id FROM public.habitudes_liceo_estudiante WHERE estudiante_id = $1 AND activo = true LIMIT 1`,
      [estudianteId],
    );

    if (yaLiceo.rows[0]) {
      await c.query(`UPDATE public.habitudes_liceo_estudiante SET liceo_id = $2, grado = $3, seccion = $4 WHERE id = $1`, [
        yaLiceo.rows[0].id, liceo.id, grado, seccion,
      ]);
    } else {
      await c.query(
        `INSERT INTO public.habitudes_liceo_estudiante (liceo_id, estudiante_id, grado, seccion, activo, registrado_por)
         VALUES ($1, $2, $3, $4, true, $5)`,
        [liceo.id, estudianteId, grado, seccion, ctx.usuarioId],
      );
    }

    // Tres perfiles del expediente: salud, vivienda y socioeconómico.
    await c.query(
      `INSERT INTO public.perfil_salud (estudiante_id, enfermedades, alergias, contacto_emergencia_nombre, contacto_emergencia_telefono)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (estudiante_id) DO UPDATE SET
         enfermedades = EXCLUDED.enfermedades, alergias = EXCLUDED.alergias,
         contacto_emergencia_nombre = EXCLUDED.contacto_emergencia_nombre,
         contacto_emergencia_telefono = EXCLUDED.contacto_emergencia_telefono`,
      [
        estudianteId, txt(datos, "enfermedades", 1000), txt(datos, "alergias", 1000),
        txt(datos, "contacto_emergencia_nombre", 160), txt(datos, "contacto_emergencia_telefono", 40),
      ],
    );

    await c.query(
      `INSERT INTO public.perfil_vivienda (
         estudiante_id, con_quien_vive, por_que_vive_con_esa_persona, hermanos_cantidad, casa_propia, tipo_casa,
         bano_dentro, habitaciones, camas, quienes_duermen_cama, direccion, municipio, sector, comunidad,
         ciudad_residencia, pais_residencia
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       ON CONFLICT (estudiante_id) DO UPDATE SET
         con_quien_vive = EXCLUDED.con_quien_vive,
         por_que_vive_con_esa_persona = EXCLUDED.por_que_vive_con_esa_persona,
         hermanos_cantidad = EXCLUDED.hermanos_cantidad,
         casa_propia = EXCLUDED.casa_propia,
         tipo_casa = EXCLUDED.tipo_casa,
         bano_dentro = EXCLUDED.bano_dentro,
         habitaciones = EXCLUDED.habitaciones,
         camas = EXCLUDED.camas,
         quienes_duermen_cama = EXCLUDED.quienes_duermen_cama,
         direccion = EXCLUDED.direccion,
         municipio = coalesce(EXCLUDED.municipio, perfil_vivienda.municipio),
         sector = coalesce(EXCLUDED.sector, perfil_vivienda.sector),
         comunidad = EXCLUDED.comunidad,
         ciudad_residencia = EXCLUDED.ciudad_residencia,
         pais_residencia = coalesce(EXCLUDED.pais_residencia, perfil_vivienda.pais_residencia)`,
      [
        estudianteId, txt(datos, "con_quien_vive", 200), txt(datos, "por_que_vive_con_esa_persona", 500),
        num(datos, "hermanos_cantidad") ?? 0, txt(datos, "casa_propia", 30), txt(datos, "tipo_casa", 100),
        txt(datos, "bano_dentro", 20), num(datos, "habitaciones") ?? 0, num(datos, "camas") ?? 0,
        txt(datos, "quienes_duermen_cama", 300), txt(datos, "direccion", 300),
        txt(datos, "municipio", 120) ?? liceo.municipio ?? "Concepción de La Vega",
        txt(datos, "sector", 120) ?? liceo.sector, txt(datos, "comunidad", 120), txt(datos, "ciudad_residencia", 120),
        txt(datos, "pais_residencia", 80) ?? "República Dominicana",
      ],
    );

    await c.query(
      `INSERT INTO public.perfil_socioeconomico (estudiante_id, historia_de_vida, situacion_familiar, situacion_economica, motivo_beca, metas_academicas, ingreso_padres)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (estudiante_id) DO UPDATE SET
         historia_de_vida = EXCLUDED.historia_de_vida, situacion_familiar = EXCLUDED.situacion_familiar,
         situacion_economica = EXCLUDED.situacion_economica, motivo_beca = EXCLUDED.motivo_beca,
         metas_academicas = EXCLUDED.metas_academicas, ingreso_padres = EXCLUDED.ingreso_padres`,
      [
        estudianteId, txt(datos, "historia_de_vida", 4000), txt(datos, "situacion_familiar", 2000),
        txt(datos, "situacion_economica", 2000), txt(datos, "motivo_beca", 1000), txt(datos, "metas_academicas", 1000), ingreso,
      ],
    );

    // Solo los cinco bloques fijos: un «hermano» u «otro» cargado desde el expediente no se toca.
    await c.query(`DELETE FROM public.familiar WHERE estudiante_id = $1 AND parentesco = ANY($2::parentesco[])`, [
      estudianteId, FAMILIA_FIJA,
    ]);

    for (const parentesco of FAMILIA_FIJA) {
      const nomFam = txt(datos, `${parentesco}_nombre`, 160);

      if (!nomFam) continue;
      await c.query(
        `INSERT INTO public.familiar (estudiante_id, parentesco, nombre, edad, telefono, profesion)
         VALUES ($1, $2::parentesco, $3, $4, $5, $6)`,
        [
          estudianteId, parentesco, nomFam, num(datos, `${parentesco}_edad`),
          txt(datos, `${parentesco}_telefono`, 40), txt(datos, `${parentesco}_profesion`, 120),
        ],
      );
    }

    if (previa) await traspasarAlExpediente(c, previa, estudianteId, ctx.usuarioId);

    return "ok" as const;
  });

  if (r !== "ok") return { estado: r };

  return { estado: "ok", id: estudianteId, esNuevo, nombre };
}

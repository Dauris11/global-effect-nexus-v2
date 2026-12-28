"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import { enlaceSeguro } from "@/lib/enlaces-llamada";
import { textoPlano } from "@/lib/markdown";
import { subirAvatar } from "@/lib/supabase/almacen";
import { esModoEntrega, formatosDeGrupos, MAXIMO_DESCRIPCION_TAREA, MAXIMO_MB_ENTREGA } from "@/lib/tareas-entrega";
import { propuestaDeInscripcion } from "@/server/profesor/consultas";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";
import { archivoDePlantilla, revisarAdjunto, subirArchivoDeTarea, type Adjunto } from "@/server/profesor/adjunto-tarea";
import { apruebaBajoElMinimo, avisarCambioDeNota, cambiaNotaAjena, leerNota } from "@/server/global360/nota-cerrada";
import { leerArchivo } from "@/server/subidas/leer";

/**
 * Gestión de las clases de Global Effect 360: tareas, revisión de entregas y
 * nota final. Desde la 0047 360 ocupa el lugar de los cursos técnicos.
 *
 * QUIÉN PUEDE. Dos puertas, y las dos valen:
 *
 *   · `academico.escribir` —`admin` y `owner`— sobre cualquier clase.
 *   · el rol `docente` sobre SUS clases, comprobado en el propio WHERE con
 *     `materia_360.docente_id`.
 *
 * No basta con mirar el rol: un docente con el id de una clase ajena no debe
 * poder tocarla, así que la condición va dentro de la escritura y no en un `if`
 * previo.
 *
 * El catálogo —crear una materia, retirarla— vive en `/academico/global-effect-360/prematricula`
 * con `academico.escribir`. Un docente trabaja en su clase; no toca el programa.
 */

export type EstadoAcademico = {
  estado:
    | "inicial"
    | "ok"
    | "no_permitido"
    | "no_encontrado"
    | "nombre_vacio"
    | "nota_invalida"
    | "decision_invalida"
    /** Es una nota cerrada por otra persona: falta decir por qué se cambia. */
    | "motivo_requerido"
    | "nota_baja"
    | "invalido"
    | "formato_no_admitido"
    | "zip_ejecutable"
    | "muy_grande"
    | "subida"
    | "error";
  /** El examen recién creado: el panel lleva al docente a armar sus preguntas. */
  examenId?: string;
};

/**
 * El archivo de la tarea recién creada: el que se adjuntó (subido DESPUÉS de comprobar que la clase es suya)
 * o el de la plantilla. Si la subida falla, la tarea se borra: publicada sin su enunciado sería peor que
 * pedir que se repita.
 */
async function ponerArchivo(asignacionId: string, adjunto: Adjunto, rutaPlantilla: string | null): Promise<boolean> {
  const ruta = adjunto ? await subirArchivoDeTarea(asignacionId, adjunto) : rutaPlantilla;
  if (adjunto && !ruta) {
    await consultar(`DELETE FROM asignacion WHERE id = $1`, [asignacionId]);
    return false;
  }
  if (ruta) await consultar(`UPDATE asignacion SET archivo_url = $2 WHERE id = $1`, [asignacionId, ruta]);
  // Ya está en su sitio: la copia del bucket temporal sobra. Si algo falló antes, se queda para reintentar.
  await adjunto?.soltar();
  return true;
}

const TIPOS_PORTADA = ["image/jpeg", "image/png", "image/webp"];
const MAXIMO_PORTADA = 2 * 1024 * 1024;

/** Sube y guarda la imagen de portada de una clase (Global Effect 360 o materia). */
export async function guardarPortadaClase(
  datos: FormData,
): Promise<EstadoAcademico> {
  const usuario = await requerirUsuario();
  const origen = String(datos.get("origen") ?? "").trim();
  const claseId = String(datos.get("clase_id") ?? "").trim();
  // Subida directa (`CampoArchivo`) o `File` de los de antes: `leerArchivo` acepta los dos.
  const leido = await leerArchivo(datos, "portada", usuario.id);
  const archivo = leido.archivo;

  if (leido.invalido) return { estado: "error" };
  if ((origen !== "g360" && origen !== "universidad") || !claseId || !archivo) {
    return { estado: "invalido" };
  }
  if (!TIPOS_PORTADA.includes(archivo.type) || archivo.size > MAXIMO_PORTADA) {
    return { estado: "invalido" };
  }

  const esAdminAcademico = usuarioTienePermiso(usuario, "academico.escribir");
  const puedeDocente =
    usuarioTienePermiso(usuario, "docencia.impartir");
  // El docente solo lleva clases de 360; las materias de la carrera, quien administra lo académico.
  if (!esAdminAcademico && (!puedeDocente || origen === "universidad")) {
    return { estado: "no_permitido" };
  }

  const tabla = origen === "g360" ? "materia_360" : "materia";
  const campoDocente = origen === "g360" ? "docente_id" : "NULL::uuid";

  const clase = await consultarUna<{ id: string }>(
    `SELECT id
       FROM ${tabla}
      WHERE id = $1
        AND ($2::boolean OR ${campoDocente} = $3)`,
    [claseId, esAdminAcademico, usuario.id],
  );
  if (!clase) return { estado: "no_encontrado" };

  const extension =
    archivo.type === "image/png"
      ? "png"
      : archivo.type === "image/webp"
        ? "webp"
        : "jpg";
  const subida = await subirAvatar(`clases/${origen}-${clase.id}.${extension}`, archivo);
  if (!subida.ok) return { estado: "error" };

  const ruta = `${subida.ruta}?v=${Date.now()}`;
  await consultarUna(
    `UPDATE ${tabla}
        SET portada_url = $2
      WHERE id = $1
    RETURNING id`,
    [clase.id, ruta],
  );

  await registrar({
    usuarioId: usuario.id,
    accion: `${tabla}.portada_actualizada`,
    entidad: tabla,
    entidadId: clase.id,
  });

  revalidatePath("/[locale]", "layout");

  await leido.soltar();
  return { estado: "ok" };
}

/**
 * Guarda (o quita, con el campo vacío) el enlace fijo de la clase en línea: Meet, Zoom,
 * Teams u otra plataforma. Misma puerta que la portada: `academico.escribir` sobre
 * cualquier clase, o el docente sobre la suya, comprobado dentro del UPDATE.
 */
export async function guardarEnlaceClase(datos: FormData): Promise<EstadoAcademico> {
  const usuario = await requerirUsuario();
  const origen = String(datos.get("origen") ?? "").trim();
  const claseId = String(datos.get("clase_id") ?? "").trim();
  const crudo = String(datos.get("enlace") ?? "").trim();
  const enlace = crudo ? enlaceSeguro(crudo) : null;

  if ((origen !== "g360" && origen !== "universidad") || !claseId) return { estado: "invalido" };
  if (crudo && !enlace) return { estado: "invalido" };

  const esAdminAcademico = usuarioTienePermiso(usuario, "academico.escribir");
  const puedeDocente = usuarioTienePermiso(usuario, "docencia.impartir");
  if (!esAdminAcademico && (!puedeDocente || origen === "universidad")) return { estado: "no_permitido" };

  const tabla = origen === "g360" ? "materia_360" : "materia";
  const campoDocente = origen === "g360" ? "docente_id" : "NULL::uuid";

  const fila = await consultarUna<{ id: string }>(
    `UPDATE ${tabla}
        SET enlace_virtual = $4
      WHERE id = $1
        AND ($2::boolean OR ${campoDocente} = $3)
    RETURNING id`,
    [claseId, esAdminAcademico, usuario.id, enlace],
  );
  if (!fila) return { estado: "no_encontrado" };

  await registrar({
    usuarioId: usuario.id,
    accion: `${tabla}.enlace_virtual_${enlace ? "actualizado" : "quitado"}`,
    entidad: tabla,
    entidadId: fila.id,
  });

  revalidatePath("/[locale]/portal/profesor/clases", "layout");
  revalidatePath("/[locale]/portal/estudiante/clases", "layout");
  return { estado: "ok" };
}

/** Publica una tarea o un examen en una clase de 360. */
export async function publicarTarea(
  _previo: EstadoAcademico,
  datos: FormData,
): Promise<EstadoAcademico> {
  const usuario = await requerirUsuario();

  const puedeTodo = usuarioTienePermiso(usuario, "academico.escribir");

  if (!puedeTodo && !usuarioTienePermiso(usuario, "docencia.impartir")) {
    return { estado: "no_permitido" };
  }

  const materiaId = String(datos.get("materia") ?? "");
  const titulo = String(datos.get("titulo") ?? "").trim().slice(0, 160);
  const descripcion = String(datos.get("descripcion") ?? "").trim().slice(0, MAXIMO_DESCRIPCION_TAREA);
  const tipo = String(datos.get("tipo") ?? "tarea");
  const vence = String(datos.get("vence") ?? "").trim();
  if (vence && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(vence)) {
    return { estado: "invalido" };
  }
  const limiteMb = Math.max(1, Math.min(MAXIMO_MB_ENTREGA, Number(datos.get("limite_mb") || MAXIMO_MB_ENTREGA)));
  const modoEntrega = String(datos.get("modo_entrega") ?? "ambos");
  // El docente marca grupos («PDF», «Imagen», «ZIP»): la extensión exacta la pone `formatosDeGrupos`, y solo de
  // lo que la entrega sabe guardar (`FORMATOS_ENTREGA` de moodle/acciones).
  const formatosPermitidos = formatosDeGrupos(datos.getAll("formato").map(String));
  const puntajeMaximo = Math.max(1, Math.min(1000, Number(datos.get("puntaje_maximo") || 100)));
  // Una casilla desmarcada no envía nada: los formularios mandan un oculto «false» y la casilla
  // añade «true». Sin ninguno de los dos (otro llamador), se permiten, como en la base.
  const valoresTardias = datos.getAll("permite_entregas_tardias");
  const permiteTardias = valoresTardias.length === 0 || valoresTardias.includes("true");
  const instrucciones = String(datos.get("instrucciones_entrega") ?? "").trim().slice(0, 2000);
  const archivoUrl = String(datos.get("archivo_url") ?? "").trim().slice(0, 500);
  const periodoId = String(datos.get("periodo") ?? "");
  const peso = Number(datos.get("peso") || 1);
  const adjunto = await revisarAdjunto(datos, usuario.id);
  if (adjunto && "error" in adjunto) return { estado: adjunto.error };
  // Publicada desde una plantilla propia: trae su archivo si no se adjuntó otro.
  const rutaPlantilla = adjunto ? null : await archivoDePlantilla(datos, usuario.id);

  if (!titulo) return { estado: "nombre_vacio" };
  if (!esModoEntrega(modoEntrega)) return { estado: "invalido" };
  if (
    tipo !== "tarea" &&
    tipo !== "examen" &&
    tipo !== "material" &&
    tipo !== "anuncio"
  ) {
    return { estado: "invalido" };
  }
  if (archivoUrl && !/^https?:\/\/\S+$/i.test(archivoUrl)) {
    return { estado: "invalido" };
  }

  if (!esUuid(materiaId)) return { estado: "invalido" };
  // Sin período la clase aún no tiene estudiantes: el mensaje de «no_encontrado» lo dice.
  if (!esUuid(periodoId)) return { estado: "no_encontrado" };
  // NUMERIC(5,2) admite hasta 999.99; 100 sobra para un peso relativo.
  if (!Number.isFinite(peso) || peso <= 0 || peso > 100) return { estado: "invalido" };

  let examenId: string | undefined;
  try {
    /*
     * El INSERT lleva la comprobación de que la clase es de este docente en un
     * SELECT: si no es suya, no hay fila que seleccionar y no se escribe nada.
     * Con el permiso general, la condición se anula.
     */
    const creada = await consultarUna<{ id: string; materia: string }>(
      `INSERT INTO asignacion (
         titulo, descripcion, tipo, materia_360_id, fecha_vencimiento, creada_por_id,
         limite_mb, formatos_permitidos, puntaje_maximo, permite_entregas_tardias, instrucciones_entrega,
         periodo_id, peso, archivo_url, modo_entrega
       )
       SELECT $1, NULLIF($2, ''), $3::tipo_asignacion, m.id,
              -- datetime-local no trae zona: la hora es la de La Vega, no UTC.
              NULLIF($4, '')::timestamp AT TIME ZONE 'America/Santo_Domingo', $5,
              $8, $9, $10, $11, NULLIF($12, ''),
              $13, $14, NULLIF($15, ''), $16
         FROM materia_360 m
        WHERE m.id = $6
          AND ($7::uuid IS NULL OR m.docente_id = $7)
          -- Una tarea en un período donde nadie cursa no la vería nadie.
          AND EXISTS (SELECT 1 FROM inscripcion_360 i
                       WHERE i.materia_id = m.id
                         AND i.periodo_id = $13
                         AND i.estado <> 'retirada')
       RETURNING id, (SELECT nombre FROM materia_360 WHERE id = $6) AS materia`,
      [titulo, descripcion, tipo, vence, usuario.id, materiaId,
       puedeTodo ? null : usuario.id, limiteMb, formatosPermitidos, puntajeMaximo, permiteTardias, instrucciones, periodoId, peso, archivoUrl, modoEntrega],
    );

    if (!creada) return { estado: "no_encontrado" };
    if (!(await ponerArchivo(creada.id, adjunto, rutaPlantilla))) return { estado: "subida" };
    if (tipo === "examen") examenId = creada.id;

    // Avisa en la campana a todos los estudiantes inscritos en esa clase y período
    // que tengan cuenta activa vinculada. Un examen avisa después, cuando el docente lo deja listo con sus
    // preguntas (`server/examenes`): avisar ahora llevaría a un examen vacío.
    if (tipo !== "examen") await consultar(
      `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
       SELECT DISTINCT u.id, $3, $4, 'tarea', '/portal/estudiante/tareas'
         FROM inscripcion_360 i
         JOIN estudiante e ON e.id = i.estudiante_id
         JOIN usuario u ON u.id = e.usuario_id
        WHERE i.materia_id = $1
          AND i.periodo_id = $2
          AND i.estado IN ('prematriculada', 'cursando')
          AND u.activo
          AND u.id <> $5`,
      [
        materiaId,
        periodoId,
        `${creada.materia} · ${titulo}`,
        textoPlano(descripcion).slice(0, 280) || tipo,
        usuario.id,
      ],
    );

    await registrar({
      usuarioId: usuario.id,
      accion: "tarea.publicada",
      entidad: "asignacion",
      entidadId: creada.id,
      datos: { titulo, materia_360_id: materiaId, periodo_id: periodoId, peso },
    });
  } catch (error) {
    console.error("[academico] no se pudo publicar la tarea", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok", examenId };
}

/**
 * Revisa una entrega: nota y comentario.
 *
 * Deja `revisada_por_id` y `revisada_en` (migración 0028). En un sistema donde
 * la nota decide la beca, quién la puso y cuándo tiene que quedar anotado.
 */
export async function revisarEntrega(
  _previo: EstadoAcademico,
  datos: FormData,
): Promise<EstadoAcademico> {
  const usuario = await requerirUsuario();

  const puedeTodo = usuarioTienePermiso(usuario, "academico.escribir");
  const puedeCalificar = usuarioTienePermiso(usuario, "calificaciones.registrar");

  if (
    !puedeTodo &&
    !puedeCalificar &&
    !usuarioTienePermiso(usuario, "docencia.impartir")
  ) {
    return { estado: "no_permitido" };
  }

  const id = String(datos.get("id") ?? "");
  const nota = String(datos.get("nota") ?? "").trim();
  const comentario = String(datos.get("comentario") ?? "").trim().slice(0, 900);

  if (!esUuid(id)) return { estado: "no_encontrado" };

  const valor = nota === "" ? null : Number(nota);

  if (valor !== null && (!Number.isFinite(valor) || valor < 0)) {
    return { estado: "nota_invalida" };
  }

  try {
    /*
     * La entrega tiene que ser de una clase de este docente (las dos vías, en
     * el WHERE) y la nota cabe en la escala de ESA tarea: `puntaje_maximo` va
     * de 1 a 1000, así que el tope ya no es 100. Se lee en la misma consulta
     * para no tener una ventana entre comprobar y escribir; el SELECT final
     * distingue "no es tuya" de "nota fuera de escala".
     */
    const revisada = await consultarUna<{
      id: string;
      maximo: number;
      escrita: boolean;
      estudiante_usuario_id: string | null;
      titulo: string;
      materia: string;
    }>(
      `WITH objetivo AS (
         SELECT d.id,
                coalesce(a.puntaje_maximo, 100) AS maximo,
                est.usuario_id AS estudiante_usuario_id,
                a.titulo,
                coalesce(mu.nombre, m3.nombre, 'Asignatura') AS materia
           FROM entrega_estudiante d
           JOIN asignacion a ON a.id = d.asignacion_id
           JOIN estudiante est ON est.id = d.estudiante_id
           LEFT JOIN materia     mu ON mu.id = a.materia_id
           LEFT JOIN materia_360 m3 ON m3.id = a.materia_360_id
          WHERE d.id = $1
            AND ($5::uuid IS NULL
                 OR m3.docente_id          = $5)
            -- Un examen con preguntas se califica en su pantalla (server/examenes): una nota puesta aquí
            -- contradiría la del intento y la próxima recalificación la borraría sin avisar.
            AND NOT EXISTS (SELECT 1 FROM examen_pregunta q WHERE q.asignacion_id = a.id)
       ), escrita AS (
         UPDATE entrega_estudiante d
            SET estado = CASE WHEN $2::numeric IS NULL THEN d.estado ELSE 'calificado' END,
                calificacion = $2::numeric,
                comentario_profesor = NULLIF($3, ''),
                revisada_por_id = $4,
                revisada_en = now()
           FROM objetivo o
          WHERE d.id = o.id
            AND ($2::numeric IS NULL OR $2::numeric <= o.maximo)
        RETURNING d.id
       )
       SELECT o.id, o.maximo::float8 AS maximo,
              o.estudiante_usuario_id,
              o.titulo,
              o.materia,
              EXISTS (SELECT 1 FROM escrita) AS escrita
         FROM objetivo o`,
      [id, valor, comentario, usuario.id, puedeTodo ? null : usuario.id],
    );

    if (!revisada) return { estado: "no_encontrado" };
    if (!revisada.escrita) return { estado: "nota_invalida" };

    // Avisa al estudiante cuando el docente registra nota o comentario en su entrega.
    if (
      revisada.estudiante_usuario_id &&
      revisada.estudiante_usuario_id !== usuario.id &&
      (valor !== null || Boolean(comentario))
    ) {
      const resumenNota = valor !== null ? `${valor}/${revisada.maximo}` : "";
      const mensajeAviso = [resumenNota, comentario].filter(Boolean).join(" — ");
      await consultar(
        `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
         SELECT u.id, $2, $3, 'tarea', '/portal/estudiante/tareas'
           FROM usuario u
          WHERE u.id = $1 AND u.activo`,
        [
          revisada.estudiante_usuario_id,
          `${revisada.materia} · ${revisada.titulo}`,
          mensajeAviso,
        ],
      );
    }

    await registrar({
      usuarioId: usuario.id,
      accion: "entrega.revisada",
      entidad: "entrega_estudiante",
      entidadId: revisada.id,
      // La nota sí, el comentario no: es una devolución a una persona, no un
      // dato de auditoría, y duplicarlo multiplica de dónde se puede filtrar.
      datos: { nota: valor },
    });
  } catch (error) {
    console.error("[academico] no se pudo revisar la entrega", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

/**
 * Nota final de un estudiante en una clase de 360.
 *
 * Es lo que cierra la materia: con la nota, la inscripción pasa a `aprobada` o
 * `reprobada`, y `aprobada` es lo que cuenta como "materia dada" en el avance
 * del programa. Borrar la nota la devuelve a `cursando`.
 *
 * Pide `calificaciones.registrar` —`docente` y `owner`— o
 * `docencia.impartir`, y no `academico.escribir`: coordinación monta el
 * programa pero no pone notas, y eso está así en `rbac.ts` a propósito. Quien
 * da una clase por permiso (un profesor de Habitudes) la cierra igual que un
 * docente: sin esto podía poner tareas y revisarlas pero nunca la nota final.
 * Fuera de `academico.escribir`, siempre solo en sus clases. Quien no es el docente de la clase cambia una nota
 * ya cerrada solo con un motivo, y el docente recibe un aviso.
 */
export async function calificarInscripcion360(
  _previo: EstadoAcademico,
  datos: FormData,
): Promise<EstadoAcademico> {
  const usuario = await requerirUsuario();

  // Quien administra lo académico también cierra notas (sin filtro de docente, más abajo); antes la puerta
  // lo rechazaba antes de llegar a ese filtro.
  if (
    !usuarioTienePermiso(usuario, "calificaciones.registrar") &&
    !usuarioTienePermiso(usuario, "docencia.impartir") &&
    !usuarioTienePermiso(usuario, "academico.escribir")
  ) {
    return { estado: "no_permitido" };
  }

  const id = String(datos.get("id") ?? "");
  const nota = String(datos.get("nota") ?? "").trim();
  const decision = String(datos.get("decision") ?? "");

  if (!esUuid(id)) return { estado: "no_encontrado" };

  const valor = nota === "" ? null : Number(nota);

  if (valor !== null && (!Number.isFinite(valor) || valor < 0 || valor > 100)) {
    return { estado: "nota_invalida" };
  }

  // Sin nota no hay decisión; con nota hace falta que alguien la tome. El
  // umbral solo SUGIERE en la pantalla: aprobar o reprobar es del profesor.
  if (valor !== null && decision !== "aprobada" && decision !== "reprobada") {
    return { estado: "decision_invalida" };
  }

  const estado = valor === null ? "cursando" : decision;

  try {
    const propuesta = await propuestaDeInscripcion(id);

    // Una inscripción retirada no se califica: el estudiante no terminó la clase.
    const motivo = String(datos.get("motivo") ?? "").trim().slice(0, 500);
    const hecho = await enTransaccion(async (cliente) => {
      const previa = await leerNota(cliente, { id });
      const nuevo = { estado, nota: valor };
      const ajena = cambiaNotaAjena(previa, nuevo, usuario.id);

      if (ajena && usuarioTienePermiso(usuario, "academico.escribir")) {
        if (!motivo) return "motivo_requerido" as const;
        if (await apruebaBajoElMinimo(cliente, nuevo)) return "nota_baja" as const;
      }

      const { rows } = await cliente.query<{ id: string; materia: string; estudiante_usuario_id: string | null }>(
        `UPDATE inscripcion_360 i
            SET nota = $2::numeric, estado = $3,
                decidida_por = CASE WHEN $2::numeric IS NULL THEN NULL ELSE $5::uuid END,
                decidida_en  = CASE WHEN $2::numeric IS NULL THEN NULL ELSE now() END
           FROM materia_360 m, estudiante e
          WHERE i.id = $1
            AND m.id = i.materia_id
            AND e.id = i.estudiante_id
            AND i.estado <> 'retirada'
            AND ($4::uuid IS NULL OR m.docente_id = $4)
        RETURNING i.id, m.nombre AS materia, e.usuario_id AS estudiante_usuario_id`,
        // Sin filtro solo quien administra lo académico. Antes dependía de tener
        // `docencia.impartir`: quitárselo a una persona la dejaba calificando
        // cualquier clase en vez de ninguna.
        [id, valor, estado, usuarioTienePermiso(usuario, "academico.escribir") ? null : usuario.id, usuario.id],
      );

      return { calificada: rows[0], previa: ajena ? previa : null };
    });

    if (typeof hecho === "string") return { estado: hecho };
    const { calificada, previa } = hecho;

    if (!calificada) return { estado: "no_encontrado" };

    // Avisa al estudiante cuando se cierra su nota final de Global Effect 360.
    if (
      valor !== null &&
      calificada.estudiante_usuario_id &&
      calificada.estudiante_usuario_id !== usuario.id
    ) {
      await consultar(
        `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
         SELECT u.id, $2, $3, 'calificacion', '/portal/estudiante/calificaciones'
           FROM usuario u
          WHERE u.id = $1 AND u.activo`,
        [
          calificada.estudiante_usuario_id,
          calificada.materia,
          `${valor}/100 · ${estado}`,
        ],
      );
    }

    await registrar({
      usuarioId: usuario.id,
      accion: "inscripcion_360.calificada",
      entidad: "inscripcion_360",
      entidadId: calificada.id,
      // Si la nota no es la propuesta, queda constancia de que se anuló.
      datos:
        valor !== null && (propuesta === null || Math.abs(valor - propuesta) > 0.005)
          ? { nota: valor, estado, propuesta, ...(previa && { motivo }) }
          : { nota: valor, estado, ...(previa && { motivo }) },
    });
    if (previa) await avisarCambioDeNota(previa, motivo, usuario.id);
  } catch (error) {
    console.error("[academico] no se pudo calificar la inscripción de 360", error);
    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

/**
 * Elimina una asignación (tarea, examen, material o anuncio) de una clase de
 * Global Effect 360.
 *
 * Respeta el mismo alcance que `publicarTarea`: `academico.escribir` puede
 * borrar sobre cualquier clase, y quien tiene `docencia.impartir` solo sobre
 * las clases donde `materia_360.docente_id = usuario.id`.
 */
export async function borrarAsignacion360(
  id: string,
): Promise<EstadoAcademico> {
  const usuario = await requerirUsuario();
  const puedeTodo = usuarioTienePermiso(usuario, "academico.escribir");

  if (!puedeTodo && !usuarioTienePermiso(usuario, "docencia.impartir")) {
    return { estado: "no_permitido" };
  }

  if (!esUuid(id)) return { estado: "invalido" };

  try {
    const borrada = await consultarUna<{
      id: string;
      titulo: string;
      materia_360_id: string | null;
    }>(
      `DELETE FROM asignacion a
        USING materia_360 m
        WHERE a.id = $1
          AND m.id = a.materia_360_id
          AND ($2::uuid IS NULL OR m.docente_id = $2)
        RETURNING a.id, a.titulo, a.materia_360_id`,
      [id, puedeTodo ? null : usuario.id],
    );

    if (!borrada) return { estado: "no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: "tarea.borrada",
      entidad: "asignacion",
      entidadId: borrada.id,
      datos: {
        titulo: borrada.titulo,
        materia_360_id: borrada.materia_360_id,
      },
    });
  } catch (error) {
    console.error("[academico] no se pudo borrar la asignación de 360", error);
    return { estado: "error" };
  }

  refrescar();
  return { estado: "ok" };
}



function refrescar() {
  programarDespachoCorreo();
  revalidatePath("/[locale]/academico/global-effect-360", "page");
  revalidatePath("/[locale]/portal/profesor", "page");
  revalidatePath("/[locale]/portal/profesor/materias", "page");
  revalidatePath("/[locale]/portal/estudiante/clases", "page");
  revalidatePath("/[locale]/portal/estudiante/tareas", "page");
  revalidatePath("/[locale]/portal/estudiante/calificaciones", "page");
  revalidatePath("/[locale]/portal/estudiante", "page");
}

/** Publica una tarea, examen, material o anuncio en una materia de la carrera. */
export async function publicarTareaMateria(
  _previo: EstadoAcademico,
  datos: FormData,
): Promise<EstadoAcademico> {
  const usuario = await requerirUsuario();
  // Las materias de la carrera no son del docente: salen del pénsum y sus notas las sube Administración.
  if (!usuarioTienePermiso(usuario, "academico.escribir")) {
    return { estado: "no_permitido" };
  }

  const materiaId = String(datos.get("materia") ?? "");
  const titulo = String(datos.get("titulo") ?? "").trim().slice(0, 160);
  const descripcion = String(datos.get("descripcion") ?? "").trim().slice(0, MAXIMO_DESCRIPCION_TAREA);
  const tipo = String(datos.get("tipo") ?? "tarea");
  const vence = String(datos.get("vence") ?? "").trim();
  if (vence && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(vence)) {
    return { estado: "invalido" };
  }
  const limiteMb = Math.max(1, Math.min(MAXIMO_MB_ENTREGA, Number(datos.get("limite_mb") || MAXIMO_MB_ENTREGA)));
  const modoEntrega = String(datos.get("modo_entrega") ?? "ambos");
  // El docente marca grupos («PDF», «Imagen», «ZIP»): la extensión exacta la pone `formatosDeGrupos`, y solo de
  // lo que la entrega sabe guardar (`FORMATOS_ENTREGA` de moodle/acciones).
  const formatosPermitidos = formatosDeGrupos(datos.getAll("formato").map(String));
  const puntajeMaximo = Math.max(1, Math.min(1000, Number(datos.get("puntaje_maximo") || 100)));
  // Una casilla desmarcada no envía nada: los formularios mandan un oculto «false» y la casilla
  // añade «true». Sin ninguno de los dos (otro llamador), se permiten, como en la base.
  const valoresTardias = datos.getAll("permite_entregas_tardias");
  const permiteTardias = valoresTardias.length === 0 || valoresTardias.includes("true");
  const instrucciones = String(datos.get("instrucciones_entrega") ?? "").trim().slice(0, 2000);
  const archivoUrl = String(datos.get("archivo_url") ?? "").trim().slice(0, 500);
  const peso = Number(datos.get("peso") || 1);
  const adjunto = await revisarAdjunto(datos, usuario.id);
  if (adjunto && "error" in adjunto) return { estado: adjunto.error };
  // Publicada desde una plantilla propia: trae su archivo si no se adjuntó otro.
  const rutaPlantilla = adjunto ? null : await archivoDePlantilla(datos, usuario.id);

  if (!titulo) return { estado: "nombre_vacio" };
  if (!esModoEntrega(modoEntrega)) return { estado: "invalido" };
  if (
    tipo !== "tarea" &&
    tipo !== "examen" &&
    tipo !== "material" &&
    tipo !== "anuncio"
  ) {
    return { estado: "invalido" };
  }
  if (archivoUrl && !/^https?:\/\/\S+$/i.test(archivoUrl)) {
    return { estado: "invalido" };
  }
  if (!esUuid(materiaId)) return { estado: "invalido" };
  if (!Number.isFinite(peso) || peso <= 0 || peso > 100) return { estado: "invalido" };

  let examenId: string | undefined;
  try {
    const creada = await consultarUna<{ id: string; materia: string }>(
      `INSERT INTO asignacion (
         titulo, descripcion, tipo, materia_id, fecha_vencimiento, creada_por_id,
         limite_mb, formatos_permitidos, puntaje_maximo, permite_entregas_tardias, instrucciones_entrega,
         periodo_id, peso, archivo_url, modo_entrega
       )
       SELECT $1, NULLIF($2, ''), $3::tipo_asignacion, m.id,
              NULLIF($4, '')::timestamp AT TIME ZONE 'America/Santo_Domingo', $5,
              $7, $8, $9, $10, NULLIF($11, ''),
              m.periodo_id, $12, NULLIF($13, ''), $14
         FROM materia m
        WHERE m.id = $6
          AND EXISTS (SELECT 1 FROM inscripcion i
                       WHERE i.materia_id = m.id
                         AND i.estado <> 'retirada')
       RETURNING id, (SELECT nombre FROM materia WHERE id = $6) AS materia`,
      [
        titulo,
        descripcion,
        tipo,
        vence,
        usuario.id,
        materiaId,
        limiteMb,
        formatosPermitidos.length > 0 ? formatosPermitidos : ["pdf", "docx", "jpg", "png"],
        puntajeMaximo,
        permiteTardias,
        instrucciones,
        peso,
        archivoUrl,
        modoEntrega,
      ],
    );

    if (!creada) return { estado: "no_encontrado" };
    if (!(await ponerArchivo(creada.id, adjunto, rutaPlantilla))) return { estado: "subida" };
    if (tipo === "examen") examenId = creada.id;

    // El examen avisa cuando queda listo con sus preguntas, no al crearlo vacío.
    if (tipo !== "examen") await consultar(
      `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
       SELECT DISTINCT u.id, $2, $3, 'tarea', '/portal/estudiante/tareas'
         FROM inscripcion i
         JOIN estudiante e ON e.id = i.estudiante_id
         JOIN usuario u ON u.id = e.usuario_id
        WHERE i.materia_id = $1
          AND i.estado <> 'retirada'
          AND u.activo`,
      [materiaId, `${creada.materia} · ${titulo}`, textoPlano(descripcion).slice(0, 280) || titulo],
    );

    await registrar({
      usuarioId: usuario.id,
      accion: "tarea.publicada",
      entidad: "asignacion",
      entidadId: creada.id,
      datos: { titulo, tipo, materia_id: materiaId },
    });
  } catch (error) {
    console.error("[academico] no se pudo publicar la asignación de materia", error);
    return { estado: "error" };
  }

  refrescar();
  return { estado: "ok", examenId };
}



/** Elimina una asignación publicada en una materia de la carrera. */
export async function borrarAsignacionMateria(
  id: string,
): Promise<EstadoAcademico> {
  const usuario = await requerirUsuario();
  // Las materias de la carrera no son del docente: salen del pénsum y sus notas las sube Administración.
  if (!usuarioTienePermiso(usuario, "academico.escribir")) {
    return { estado: "no_permitido" };
  }

  if (!esUuid(id)) return { estado: "invalido" };

  try {
    const borrada = await consultarUna<{
      id: string;
      titulo: string;
      materia_id: string | null;
    }>(
      `DELETE FROM asignacion a
        USING materia m
        WHERE a.id = $1
          AND m.id = a.materia_id
        RETURNING a.id, a.titulo, a.materia_id`,
      [id],
    );

    if (!borrada) return { estado: "no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: "tarea.borrada",
      entidad: "asignacion",
      entidadId: borrada.id,
      datos: {
        titulo: borrada.titulo,
        materia_id: borrada.materia_id,
      },
    });
  } catch (error) {
    console.error("[academico] no se pudo borrar la asignación de materia", error);
    return { estado: "error" };
  }

  refrescar();
  return { estado: "ok" };
}


/**
 * Cierra o actualiza la nota final (`nota_final`) y el estado (`aprobada`,
 * `reprobada` o `activa`) de un estudiante en una materia de la carrera.
 */
export async function calificarInscripcionMateria(
  _previo: EstadoAcademico,
  datos: FormData,
): Promise<EstadoAcademico> {
  const usuario = await requerirUsuario();
  // Las materias de la carrera no son del docente: salen del pénsum y sus notas las sube Administración.
  if (!usuarioTienePermiso(usuario, "academico.escribir")) {
    return { estado: "no_permitido" };
  }

  const inscripcionId = String(datos.get("inscripcion") ?? "");
  const notaRaw = String(datos.get("nota") ?? "").trim();
  const decision = String(datos.get("decision") ?? "").trim();

  if (!esUuid(inscripcionId)) return { estado: "invalido" };
  if (decision !== "aprobada" && decision !== "reprobada" && decision !== "activa") {
    return { estado: "decision_invalida" };
  }

  const nota = notaRaw === "" ? null : Number(notaRaw);
  if (nota !== null && (!Number.isFinite(nota) || nota < 0 || nota > 100)) {
    return { estado: "nota_invalida" };
  }
  // Cerrar una materia es ponerle nota; solo dejarla abierta puede ir sin ella.
  if (nota === null && decision !== "activa") return { estado: "nota_invalida" };

  try {
    const actualizada = await consultarUna<{
      id: string;
      materia: string;
      estudiante_usuario_id: string | null;
    }>(
      `UPDATE inscripcion i
          SET nota_final = $2,
              estado = $3,
              updated_at = now()
         FROM materia m, estudiante e
        WHERE i.id = $1
          AND m.id = i.materia_id
          AND e.id = i.estudiante_id
          AND i.estado <> 'retirada'
      RETURNING i.id, m.nombre AS materia, e.usuario_id AS estudiante_usuario_id`,
      [inscripcionId, nota, decision],
    );

    if (!actualizada) return { estado: "no_encontrado" };

    if (
      nota !== null &&
      actualizada.estudiante_usuario_id &&
      actualizada.estudiante_usuario_id !== usuario.id
    ) {
      await consultar(
        `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
         SELECT u.id, $2, $3, 'calificacion', '/portal/estudiante/calificaciones'
           FROM usuario u
          WHERE u.id = $1 AND u.activo`,
        [actualizada.estudiante_usuario_id, actualizada.materia, `${nota}/100`],
      );
    }

    await registrar({
      usuarioId: usuario.id,
      accion: "materia.calificada",
      entidad: "inscripcion",
      entidadId: inscripcionId,
      datos: { nota, decision },
    });
  } catch (error) {
    console.error("[academico] no se pudo calificar la inscripción de materia", error);
    return { estado: "error" };
  }

  refrescar();
  return { estado: "ok" };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esUuid(valor: string): boolean {
  return UUID.test(valor);
}

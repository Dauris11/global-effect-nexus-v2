"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirRol, requerirUsuario } from "@/lib/auth";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { borrarDocumento, subirEntrega } from "@/lib/supabase/almacen";
import { MAXIMO_TEXTO_ENTREGA } from "@/lib/tareas-entrega";
import { EXAMEN_PUBLICADO, INSCRITO_EN_ASIGNACION, revisarArchivoEntrega } from "@/server/compartidos/archivo-entrega";
import { leerArchivo } from "@/server/subidas/leer";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";

export type ResultadoMoodle = {
  ok: boolean;
  mensaje?: string;
};

/*
 * La matrícula en Global Effect 360 NO vive aquí: está en
 * `@/server/global360/acciones` (`prematricular`), que es la única vía. Había
 * una segunda copia en este archivo que aceptaba la tanda del navegador; se
 * retiró para que la regla de una materia por tanda tenga un solo dueño.
 */


/**
 * Entrega de una tarea por el estudiante: un documento, texto escrito o ambos.
 *
 * Qué garantiza, y por qué cada cosa:
 *   · El estudiante sale de la SESIÓN y debe tener el rol `estudiante`: con un
 *     id del formulario se entregaría en nombre de otro.
 *   · La tarea tiene que ser de una clase donde está inscrito (carrera o 360):
 *     con el id de una tarea ajena no se puede entregar. Si no encaja, se
 *     responde igual que si no existiera.
 *   · El archivo SE SUBE AQUÍ, a Storage, con una ruta hecha de ids y distinta
 *     en cada entrega: el que ya estaba no se toca hasta que la nueva queda
 *     guardada, y entonces se borra. Antes el
 *     navegador mandaba una URL inventada y el docente nunca podía abrirla.
 *   · Tamaño, formato y plazo se comprueban contra el archivo real y contra
 *     lo que la tarea permite, no contra lo que declare el cliente.
 *   · Una entrega nueva anula la revisión anterior: la nota vieja ya no
 *     corresponde a lo que hay.
 */
export async function entregarTareaMoodleAction(
  datos: FormData,
): Promise<ResultadoMoodle> {
  const usuario = await requerirRol(["estudiante"]);
  const estudiante = await estudianteDeUsuario(usuario.id);

  if (!estudiante.id) {
    return { ok: false, mensaje: "sin_ficha" };
  }

  const asignacionId = String(datos.get("asignacion_id") ?? "").trim();
  // Subida directa (`CampoArchivo`) o `File` de los de antes: `leerArchivo` acepta los dos.
  const leido = await leerArchivo(datos, "archivo", usuario.id);
  const archivo = leido.archivo;
  const texto = String(datos.get("texto_respuesta") ?? "").trim();
  const comentarioEstudiante =
    String(datos.get("comentario_estudiante") ?? "").trim().slice(0, 900) || null;

  if (!UUID.test(asignacionId)) return { ok: false, mensaje: "no_es_tuya" };
  if (texto.length > MAXIMO_TEXTO_ENTREGA) return { ok: false, mensaje: "texto_largo" };

  if (leido.invalido) return { ok: false, mensaje: "error" };
  const hayArchivo = archivo !== null;

  try {
    const asignacion = await consultarUna<{
      id: string;
      titulo: string;
      materia: string;
      docente_usuario_id: string | null;
      limite_mb: number;
      formatos_permitidos: string[];
      fecha_vencimiento: string | null;
      permite_entregas_tardias: boolean;
      ya_entregada: boolean;
      modo_entrega: string;
      con_preguntas: boolean;
    }>(
      `SELECT a.id, a.titulo,
              coalesce(m.nombre, m360.nombre, 'Asignatura') AS materia,
              coalesce(m360.docente_id, m.profesor_usuario_id, a.creada_por_id) AS docente_usuario_id,
              coalesce(a.limite_mb, 10)::int AS limite_mb,
              coalesce(a.formatos_permitidos, ARRAY['pdf', 'docx'])::text[] AS formatos_permitidos,
              a.fecha_vencimiento::text,
              coalesce(a.permite_entregas_tardias, true) AS permite_entregas_tardias,
              a.modo_entrega,
              EXISTS (SELECT 1 FROM public.examen_pregunta q WHERE q.asignacion_id = a.id) AS con_preguntas,
              EXISTS (SELECT 1 FROM public.entrega_estudiante e
                       WHERE e.asignacion_id = a.id AND e.estudiante_id = $2
                         AND (e.archivo_url IS NOT NULL OR e.texto_respuesta IS NOT NULL)) AS ya_entregada
         FROM public.asignacion a
         LEFT JOIN public.materia m ON m.id = a.materia_id
         LEFT JOIN public.materia_360 m360 ON m360.id = a.materia_360_id
        WHERE a.id = $1
          AND ${EXAMEN_PUBLICADO}
          AND ${INSCRITO_EN_ASIGNACION}`,
      [asignacionId, estudiante.id],
    );

    if (!asignacion) return { ok: false, mensaje: "no_es_tuya" };
    // Un examen con preguntas se contesta en su pantalla (`server/examenes`): por aquí se pisaría la nota que
    // dejó el intento y se borraría la revisión del docente.
    if (asignacion.con_preguntas) return { ok: false, mensaje: "no_es_tuya" };
    // Lo que el docente eligió al crearla (0187): una tarea escrita no recibe archivos y viceversa.
    if (hayArchivo && asignacion.modo_entrega === "texto") return { ok: false, mensaje: "formato_no_admitido" };
    if (texto && asignacion.modo_entrega === "archivo") return { ok: false, mensaje: "sin_contenido" };

    // Sin archivo nuevo ni texto, solo vale si ya había una entrega que corregir.
    if (!hayArchivo && !texto && !asignacion.ya_entregada) {
      return { ok: false, mensaje: "sin_contenido" };
    }

    const vencida = asignacion.fecha_vencimiento
      ? new Date(asignacion.fecha_vencimiento) < new Date()
      : false;

    if (vencida && !asignacion.permite_entregas_tardias) {
      return { ok: false, mensaje: "plazo_vencido" };
    }

    let ruta: string | null = null;
    let nombre: string | null = null;
    let formato: string | null = null;
    let tamanoMb: number | null = null;

    if (archivo) {
      const revisado = await revisarArchivoEntrega(archivo, asignacion.formatos_permitidos, asignacion.limite_mb);
      if (!revisado.ok) return { ok: false, mensaje: revisado.motivo };

      // Ruta con ids de la base, nunca con el nombre que eligió el estudiante.
      const subida = await subirEntrega(
        `entregas/${asignacionId}/${estudiante.id}-${randomUUID()}.${revisado.extension}`,
        archivo,
        revisado.tipo,
      );
      if (!subida.ok) return { ok: false, mensaje: "error" };

      ruta = subida.ruta;
      nombre = revisado.nombre;
      formato = revisado.extension;
      tamanoMb = revisado.tamanoMb;
    }

    const estadoFinal = vencida ? "tarde" : "entregado";

    const reemplazado = await enTransaccion(async (cliente) => {
      const { rows: previas } = await cliente.query<{ archivo_url: string | null }>(
        "SELECT archivo_url FROM public.entrega_estudiante WHERE asignacion_id = $1 AND estudiante_id = $2 FOR UPDATE",
        [asignacionId, estudiante.id],
      );

      await cliente.query(
        `INSERT INTO public.entrega_estudiante (
           asignacion_id, estudiante_id, estado, archivo_url, archivo_nombre,
           archivo_tamano_mb, archivo_formato, texto_respuesta, fecha_entrega,
           comentario_estudiante
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, NULLIF($8, ''), now(), $9)
         ON CONFLICT (asignacion_id, estudiante_id)
         DO UPDATE SET
           estado = EXCLUDED.estado,
           -- Sin archivo nuevo se conserva el que había.
           archivo_url = coalesce(EXCLUDED.archivo_url, entrega_estudiante.archivo_url),
           archivo_nombre = coalesce(EXCLUDED.archivo_nombre, entrega_estudiante.archivo_nombre),
           archivo_tamano_mb = coalesce(EXCLUDED.archivo_tamano_mb, entrega_estudiante.archivo_tamano_mb),
           archivo_formato = coalesce(EXCLUDED.archivo_formato, entrega_estudiante.archivo_formato),
           -- Sin texto nuevo se conserva el escrito antes.
           texto_respuesta = coalesce(EXCLUDED.texto_respuesta, entrega_estudiante.texto_respuesta),
           fecha_entrega = now(),
           comentario_estudiante = EXCLUDED.comentario_estudiante,
           -- Una entrega nueva anula la revisión anterior.
           calificacion = NULL,
           comentario_profesor = NULL,
           revisada_por_id = NULL,
           revisada_en = NULL,
           updated_at = now()`,
        [
          asignacionId,
          estudiante.id,
          estadoFinal,
          ruta,
          nombre,
          tamanoMb,
          formato,
          texto,
          comentarioEstudiante,
        ],
      );

      // Avisa al docente responsable de la clase en la misma transacción.
      if (asignacion.docente_usuario_id && asignacion.docente_usuario_id !== usuario.id) {
        const detalleEntrega = [estudiante.nombre, comentarioEstudiante]
          .filter(Boolean)
          .join(" — ");
        await cliente.query(
          `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
           SELECT u.id, $2, $3, 'tarea', '/portal/profesor/por-calificar?tarea=' || $4::text
             FROM public.usuario u
            WHERE u.id = $1 AND u.activo`,
          [
            asignacion.docente_usuario_id,
            `${asignacion.materia} · ${asignacion.titulo}`,
            detalleEntrega,
            asignacionId,
          ],
        );
      }

      return ruta ? (previas[0]?.archivo_url ?? null) : null;
    }).catch(async (error) => {
      // Sin fila que lo nombre, el archivo recién subido se quedaría huérfano.
      await borrarDocumento(ruta);
      throw error;
    });

    // Ya guardada la nueva: si esto falla sobra un archivo, no se pierde ninguno. Solo lo que esta acción subió.
    if (reemplazado?.startsWith(`entregas/${asignacionId}/${estudiante.id}`)) {
      await borrarDocumento(reemplazado);
    }

    await registrar({
      usuarioId: usuario.id,
      accion: "tarea.entregada",
      entidad: "entrega_estudiante",
      entidadId: asignacionId,
      datos: { titulo: asignacion.titulo, conArchivo: hayArchivo, conTexto: Boolean(texto), estado: estadoFinal },
    });

    programarDespachoCorreo();

    // Con el segmento `[locale]`: "/portal/..." a secas no coincide con
    // ninguna ruta y no refrescaba nada. La bandeja del docente es clases-360.
    revalidatePath("/[locale]/portal/estudiante/tareas", "page");
    revalidatePath("/[locale]/portal/profesor", "page");
    revalidatePath("/[locale]/portal/profesor/materias", "page");
    revalidatePath("/[locale]/portal/profesor/por-calificar", "page");
    revalidatePath("/[locale]/academico/global-effect-360", "page");

    await leido.soltar();
    return { ok: true, mensaje: vencida ? "entregada_tarde" : "entregada" };
  } catch (error) {
    console.error("[moodle] Error al entregar tarea:", error);
    return { ok: false, mensaje: "error" };
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Calificación con feedback por el docente en el buzón virtual.
 */
export async function calificarEntregaMoodleAction(
  datos: FormData,
): Promise<ResultadoMoodle> {
  const usuario = await requerirUsuario();
  if (
    !usuarioTienePermiso(usuario, "calificaciones.registrar") &&
    !usuarioTienePermiso(usuario, "docencia.impartir") &&
    !usuarioTienePermiso(usuario, "academico.escribir")
  ) {
    return { ok: false, mensaje: "no_existe" };
  }

  const entregaId = String(datos.get("entrega_id") ?? "").trim();
  const calificacion = parseFloat(String(datos.get("calificacion") ?? "0"));
  const comentarioProfesor = String(datos.get("comentario_profesor") ?? "").trim();

  if (!entregaId) {
    return { ok: false, mensaje: "id_invalido" };
  }

  if (isNaN(calificacion) || calificacion < 0) {
    return { ok: false, mensaje: "nota_invalida" };
  }

  try {
    /*
     * La nota cabe en la escala de ESA tarea (`puntaje_maximo`, de 1 a 1000),
     * no en un 100 fijo. Se lee en la misma consulta que escribe, así no hay
     * ventana entre comprobar y guardar; el SELECT final distingue "no existe
     * o no es tuya" de "nota fuera de escala".
     */
    const actualizada = await consultarUna<{
      id: string;
      maximo: number;
      escrita: boolean;
      estudiante_usuario_id: string | null;
      titulo: string;
      materia: string;
    }>(
      `WITH objetivo AS (
         SELECT e.id,
                coalesce(a.puntaje_maximo, 100) AS maximo,
                est.usuario_id AS estudiante_usuario_id,
                a.titulo,
                coalesce(mu.nombre, m3.nombre, 'Asignatura') AS materia
           FROM public.entrega_estudiante e
           JOIN public.asignacion a ON a.id = e.asignacion_id
           JOIN public.estudiante est ON est.id = e.estudiante_id
           LEFT JOIN public.materia     mu ON mu.id = a.materia_id
           LEFT JOIN public.materia_360 m3 ON m3.id = a.materia_360_id
          WHERE e.id = $1
            -- Solo se califica lo que el estudiante entregó.
            AND e.estado IN ('entregado', 'tarde', 'calificado')
            -- Y solo de la propia clase, salvo quien administra lo académico.
            AND ($5::uuid IS NULL OR mu.profesor_usuario_id = $5 OR m3.docente_id = $5)
            -- Un examen con preguntas se califica en su pantalla (server/examenes).
            AND NOT EXISTS (SELECT 1 FROM public.examen_pregunta q WHERE q.asignacion_id = a.id)
       ), escrita AS (
         UPDATE public.entrega_estudiante e
            SET calificacion = $2,
                comentario_profesor = $3,
                estado = 'calificado',
                revisada_por_id = $4,
                revisada_en = now(),
                updated_at = now()
           FROM objetivo o
          WHERE e.id = o.id
            AND $2::numeric <= o.maximo
        RETURNING e.id
       )
       SELECT o.id, o.maximo::float8 AS maximo,
              o.estudiante_usuario_id,
              o.titulo,
              o.materia,
              EXISTS (SELECT 1 FROM escrita) AS escrita
         FROM objetivo o`,
      [
        entregaId,
        calificacion,
        comentarioProfesor || null,
        usuario.id,
        usuarioTienePermiso(usuario, "academico.escribir") ? null : usuario.id,
      ],
    );

    if (!actualizada) {
      return { ok: false, mensaje: "no_existe" };
    }

    if (!actualizada.escrita) {
      return {
        ok: false,
        mensaje: "fuera_de_escala",
      };
    }

    if (
      actualizada.estudiante_usuario_id &&
      actualizada.estudiante_usuario_id !== usuario.id
    ) {
      const mensajeAviso = [
        `${calificacion}/${actualizada.maximo}`,
        comentarioProfesor,
      ]
        .filter(Boolean)
        .join(" — ");
      await consultar(
        `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
         SELECT u.id, $2, $3, 'tarea', '/portal/estudiante/tareas'
           FROM public.usuario u
          WHERE u.id = $1 AND u.activo`,
        [
          actualizada.estudiante_usuario_id,
          `${actualizada.materia} · ${actualizada.titulo}`,
          mensajeAviso,
        ],
      );
    }

    await registrar({
      usuarioId: usuario.id,
      accion: "tarea.calificada",
      entidad: "entrega_estudiante",
      entidadId: entregaId,
      datos: { calificacion, tieneFeedback: !!comentarioProfesor },
    });

    programarDespachoCorreo();

    revalidatePath("/[locale]/portal/profesor", "page");
    revalidatePath("/[locale]/portal/profesor/materias", "page");
    revalidatePath("/[locale]/portal/estudiante/tareas", "page");
    revalidatePath("/[locale]/academico/global-effect-360", "page");

    return { ok: true, mensaje: "calificada" };
  } catch (error) {
    console.error("[moodle] Error al calificar entrega:", error);
    return { ok: false, mensaje: "error" };
  }
}

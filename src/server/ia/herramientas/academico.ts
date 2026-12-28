import { filasDeLista, filasDeRespuesta } from "@/lib/carga-calificaciones";
import { consultar, consultarUna } from "@/lib/db";
import { leerCalificaciones } from "@/lib/calificaciones";
import { leerEtiquetaPeriodo, rondasDelRegimen } from "@/lib/gradua";
import { estudiantesEnRiesgo } from "@/server/academico/riesgo";
import { becadosBajoMinimo360, periodoDelMinimo } from "@/server/global360/minimo";
import { borrarAdjunto, obtenerAdjunto } from "@/server/ia/adjuntos";
import { leerComprobanteFiscal, leerDocumentoDeIdentidad } from "@/server/ia/ocr";
import { catalogoDelEstudiante } from "@/server/universidades/consultas";
import { guardarCalificacionesDe } from "@/server/universidades/calificaciones-nucleo";
import { confirmarCarga, guardarBorrador, leerFilasDeArchivo, universidadDeCarga } from "@/server/universidades/carga-nucleo";

import { deCarga, deEstudiante } from "./sujetos";
import type { Herramienta } from "./tipos";
import { UUID_RE, frase, texto } from "./util";
import { textoIndice } from "@/lib/indice-academico";

/**
 * Herramientas de Elly para cargar calificaciones (equipo administrativo).
 *
 *  - `preparar_carga_calificaciones` solo deja un BORRADOR para revisar: no toca
 *    ningún expediente, por eso no pide aprobación.
 *  - `confirmar_carga_calificaciones` escribe las notas, así que se PROPONE y la
 *    persona la aprueba. Reutiliza `confirmarCarga`, la misma que el botón de la
 *    pantalla: por estudiante todo o nada, y devuelve las alertas por índice.
 *
 * El chat recibe adjuntos (PDF o foto): el archivo queda unos minutos en `ia_adjunto` y
 * las herramientas lo leen por id. Una carga también se puede preparar con una lista
 * pegada o desde `/academico/calificaciones`.
 *
 *  - `leer_documento_adjunto` pasa un adjunto por los lectores OCR del sistema (cédula,
 *    comprobante fiscal), que validan campo por campo; Elly explica qué se identificó y
 *    qué conviene verificar. Solo lee: no guarda nada.
 */

const preparar: Herramienta = {
  nombre: "preparar_carga_calificaciones",
  descripcion:
    "Prepara una carga de calificaciones de una universidad a partir de un ADJUNTO (PDF o foto: pasa su adjunto_id) o de una lista pegada (una fila por línea: matrícula ; nombre ; código ; letra ; nota). " +
    "NO guarda nada en los expedientes: deja un borrador que se revisa en pantalla y devuelve su enlace.",
  esquema: {
    type: "object",
    properties: {
      universidad: { type: "string", description: "Siglas de la universidad, p. ej. UCATECI." },
      periodo: { type: "string", description: "Año y período, p. ej. 2026-2. Hasta el 4 solo si la universidad va por trimestres." },
      adjunto_id: { type: "string", description: "UUID del adjunto del chat (PDF o foto con el listado). Opcional si se pasa la lista." },
      filas: {
        type: "array",
        description: "Las filas ya separadas (mejor que la lista cuando la información viene del mensaje).",
        items: {
          type: "object",
          properties: {
            matricula: { type: "string" },
            nombre: { type: "string" },
            codigo: { type: "string" },
            materia: { type: "string" },
            letra: { type: "string" },
            nota: { type: "string" },
          },
        },
      },
      lista: { type: "string", description: "Las filas: matrícula ; nombre ; código ; letra ; nota (la nota es opcional). Opcional si se pasa el adjunto." },
    },
    required: ["universidad", "periodo"],
  },
  nivel: "automatica",
  soloPersonal: true,
  soloModoAccion: true,
  permiso: "expedientes.escribir",
  resumir: (a, i) => frase(`Preparar la carga de calificaciones de ${texto(a.universidad, 20)}`, `Prepare the grades upload for ${texto(a.universidad, 20)}`, i),
  async ejecutar(usuario, a) {
    const periodo = leerEtiquetaPeriodo(texto(a.periodo, 10));
    const siglas = texto(a.universidad, 20).toUpperCase();

    if (!periodo || periodo.anio > new Date().getFullYear() + 1) return { ok: false, texto: "Período inválido: usa el formato 2026-2." };

    const uni = await consultarUna<{ id: string }>(`SELECT id FROM universidad WHERE upper(siglas) = $1 AND activa`, [siglas]);
    const universidad = uni ? await universidadDeCarga(uni.id) : null;

    if (!universidad) return { ok: false, texto: `No existe la universidad ${siglas}.` };
    if (periodo.ronda > rondasDelRegimen(universidad.regimen)) return { ok: false, texto: `${siglas} tiene ${rondasDelRegimen(universidad.regimen)} períodos al año.` };

    const adjuntoId = texto(a.adjunto_id, 40);
    let filas = [...filasDeLista(texto(a.lista, 60_000)), ...(Array.isArray(a.filas) ? filasDeRespuesta({ filas: a.filas.map((f) => ({ ...(f as object), confianza: 100 })) }) : [])];
    let medio: "pdf" | "imagen" | "lista" = "lista";

    if (adjuntoId) {
      if (!UUID_RE.test(adjuntoId)) return { ok: false, texto: "Identificador de adjunto inválido." };

      const adjunto = await obtenerAdjunto(usuario.id, adjuntoId);

      if (!adjunto) return { ok: false, texto: "El adjunto ya no está disponible (se guardan una hora). Pide que lo vuelvan a adjuntar." };

      const lectura = await leerFilasDeArchivo({ mime: adjunto.mime, base64: adjunto.bytes.toString("base64"), bytes: adjunto.bytes.length }, universidad, usuario.id);

      if (lectura.estado !== "ok") {
        return { ok: false, texto: lectura.estado === "sin_filas" ? "No se encontró ninguna calificación en el documento." : lectura.estado === "sin_clave" ? "La lectura con IA no está configurada." : "No se pudo leer el documento; sugiere una imagen más nítida o pegar la lista." };
      }

      filas = lectura.filas;
      medio = adjunto.mime === "application/pdf" ? "pdf" : "imagen";
    }

    if (filas.length === 0) return { ok: false, texto: "No se pudo leer ninguna fila: adjunta el listado o pega la lista." };

    const r = await guardarBorrador({ universidad, anio: periodo.anio, ronda: periodo.ronda, medio, filas, usuarioId: usuario.id });

    // Ya está leído y en el borrador: el archivo no se conserva.
    if (adjuntoId) await borrarAdjunto(usuario.id, adjuntoId);

    return {
      ok: true,
      texto:
        `Borrador listo: ${r.filas} filas de ${r.estudiantes} estudiantes; ${r.sinEmparejar} sin emparejar y ${r.conProblemas} con algo por revisar. ` +
        `Se revisa en /academico/universidades/calificaciones/${r.cargaId}. Si la persona quiere guardarlas, propón confirmar_carga_calificaciones con carga_id ${r.cargaId}.`,
      entidad: { tipo: "carga_calificaciones", id: r.cargaId },
    };
  },
};

const confirmar: Herramienta = {
  nombre: "confirmar_carga_calificaciones",
  descripcion:
    "Propone guardar en los expedientes las calificaciones de una carga ya preparada. Solo se escribe cuando la persona aprueba. " +
    "Por estudiante es todo o nada: quien tenga filas por revisar no se guarda. Devuelve las alertas por índice del período y acumulado.",
  esquema: {
    type: "object",
    properties: { carga_id: { type: "string", description: "UUID de la carga preparada." } },
    required: ["carga_id"],
  },
  nivel: "confirmacion",
  soloPersonal: true,
  permiso: "expedientes.escribir",
  resumir: (_a, i) => frase("Guardar las calificaciones de la carga", "Save the grades of the upload", i),
  sujeto: deCarga,
  async ejecutar(usuario, a) {
    const id = texto(a.carga_id, 40);

    if (!UUID_RE.test(id)) return { ok: false, texto: "Identificador de carga inválido." };

    const r = await confirmarCarga(id, usuario.id);

    if (r.estado !== "ok") return { ok: false, texto: r.estado === "no_encontrada" ? "La carga no existe o ya se cerró." : "No se pudo guardar la carga." };

    const alertas = r.alertas.map((x) => `${x.nombre}: ${x.tipo === "periodo" ? "índice del período" : "índice acumulado"} ${textoIndice(x.indice)} < ${textoIndice(x.umbral)}`);

    return {
      ok: true,
      texto:
        `Guardadas ${r.notasEscritas} notas de ${r.estudiantesEscritos} estudiantes; ${r.estudiantesOmitidos} estudiantes omitidos por filas por revisar y ${r.filasSinEstudiante} filas sin estudiante.` +
        (alertas.length ? ` Alertas: ${alertas.join("; ")}.` : " Nadie quedó por debajo de los mínimos."),
      entidad: { tipo: "carga_calificaciones", id },
    };
  },
};

const leerAdjunto: Herramienta = {
  nombre: "leer_documento_adjunto",
  descripcion:
    "Lee un adjunto del chat con los lectores OCR del sistema y devuelve los campos ya validados, cada uno con su certeza. tipo: \"identidad\" (cédula o documento de identidad) o \"comprobante_fiscal\" (factura o comprobante). " +
    "Solo lee: no guarda nada. Explica a la persona qué se identificó y qué conviene verificar a mano.",
  esquema: {
    type: "object",
    properties: {
      adjunto_id: { type: "string", description: "UUID del adjunto del chat." },
      tipo: { type: "string", enum: ["identidad", "comprobante_fiscal"] },
    },
    required: ["adjunto_id", "tipo"],
  },
  nivel: "automatica",
  soloPersonal: true,
  resumir: (a, i) => frase(`Leer el documento adjunto (${texto(a.tipo, 20)})`, `Read the attached document (${texto(a.tipo, 20)})`, i),
  async ejecutar(usuario, a) {
    const id = texto(a.adjunto_id, 40);
    const tipo = texto(a.tipo, 20);

    if (!UUID_RE.test(id)) return { ok: false, texto: "Identificador de adjunto inválido." };
    if (tipo !== "identidad" && tipo !== "comprobante_fiscal") return { ok: false, texto: "Tipo no válido: identidad o comprobante_fiscal." };

    const adjunto = await obtenerAdjunto(usuario.id, id);

    if (!adjunto) return { ok: false, texto: "El adjunto ya no está disponible (se guardan una hora). Pide que lo vuelvan a adjuntar." };

    const archivo = new File([new Uint8Array(adjunto.bytes)], adjunto.nombre, { type: adjunto.mime });
    const r = tipo === "identidad" ? await leerDocumentoDeIdentidad(archivo, usuario.id) : await leerComprobanteFiscal(archivo, usuario.id);

    if (r.estado !== "ok") {
      return { ok: false, texto: r.estado === "sin_clave" ? "La lectura con IA no está configurada." : r.estado === "ilegible" ? "No se pudo leer el documento; sugiere una imagen más nítida." : "No se pudo leer el documento." };
    }

    return { ok: true, texto: `Campos leídos (null = no se vio; confianza 0-100 es la certeza del modelo, no una garantía): ${JSON.stringify(r.datos)}` };
  },
};

const buscarEstudiantes: Herramienta = {
  nombre: "buscar_estudiantes",
  descripcion:
    "Busca estudiantes por nombre o matrícula (opcionalmente de una universidad) y devuelve su id, matrícula, universidad, carrera y sus dos índices del liceo: con el que entró a la Academia de Liderazgo y el actual (el final, cuando ya terminó 6.º). Úsala para obtener el estudiante_id antes de ver sus materias o ponerle notas. Si estás en la pantalla de un estudiante, su id aparece en la ruta (/expedientes/<id>).",
  esquema: {
    type: "object",
    properties: {
      texto: { type: "string", description: "Parte del nombre o la matrícula." },
      universidad: { type: "string", description: "Siglas, opcional." },
    },
    required: ["texto"],
  },
  nivel: "automatica",
  soloPersonal: true,
  permiso: "expedientes.leer",
  resumir: (a, i) => frase(`Buscar estudiantes: ${texto(a.texto, 40)}`, `Search students: ${texto(a.texto, 40)}`, i),
  async ejecutar(_usuario, a) {
    const q = texto(a.texto, 60);
    const siglas = texto(a.universidad, 20).toUpperCase();

    if (q.length < 2) return { ok: false, texto: "Escribe al menos 2 letras del nombre o la matrícula." };

    const filas = await consultar<{ id: string; nombre: string; matricula: string | null; siglas: string | null; carrera: string | null; indice_liceo_al_entrar: number | null; indice_liceo_actual: number | null }>(
      `SELECT e.id, e.nombre, e.matricula, u.siglas, c.nombre AS carrera,
              e.promedio_ingreso::float8 AS indice_liceo_al_entrar, e.promedio_secundaria::float8 AS indice_liceo_actual
         FROM estudiante e LEFT JOIN universidad u ON u.id = e.universidad_id LEFT JOIN carrera c ON c.id = e.carrera_id
        WHERE (e.nombre ILIKE '%' || $1 || '%' OR regexp_replace(coalesce(e.matricula, ''), '\\D', '', 'g') = regexp_replace($1, '\\D', '', 'g') AND length(regexp_replace($1, '\\D', '', 'g')) >= 4)
          AND ($2 = '' OR upper(u.siglas) = $2)
        ORDER BY e.nombre LIMIT 8`,
      [q, siglas],
    );

    return { ok: true, texto: filas.length ? JSON.stringify(filas) : "No hay estudiantes con ese nombre o matrícula." };
  },
};

const materiasPendientes: Herramienta = {
  nombre: "materias_pendientes_estudiante",
  descripcion:
    "Lista las materias que le FALTAN por dar a un estudiante (código, nombre, créditos) y las letras que usa su universidad. Úsala antes de registrar notas para usar los códigos correctos del plan de estudios de esa persona.",
  esquema: { type: "object", properties: { estudiante_id: { type: "string", description: "UUID del estudiante." } }, required: ["estudiante_id"] },
  nivel: "automatica",
  soloPersonal: true,
  permiso: "expedientes.leer",
  resumir: (_a, i) => frase("Ver las materias que le faltan al estudiante", "See the subjects the student still has to take", i),
  async ejecutar(_usuario, a) {
    const id = texto(a.estudiante_id, 40);

    if (!UUID_RE.test(id)) return { ok: false, texto: "Identificador de estudiante inválido." };

    const c = await catalogoDelEstudiante(id);

    if (!c.pensum) return { ok: false, texto: "El estudiante no tiene plan de estudios elegido: hay que vincularlo primero." };

    const faltan = c.materias.filter((m) => m.estado === "pendiente" || m.estado === "cursando").map((m) => ({ codigo: m.codigo, nombre: m.nombre, creditos: m.creditos, periodo: m.periodo_sugerido }));

    return { ok: true, texto: JSON.stringify({ universidad: c.universidad?.siglas, letras: c.reglas?.sobreCien ? "nota de 0 a 100 (ponla en letra), o R si la retiró" : Object.keys(c.reglas?.puntosPorLetra ?? {}), faltan }) };
  },
};

const registrarEstudiante: Herramienta = {
  nombre: "registrar_calificaciones_estudiante",
  descripcion:
    "Propone poner las notas de UN estudiante en un período (hasta 20 por propuesta). Solo se guarda cuando la persona aprueba. Usa los códigos de materias_pendientes_estudiante y las letras de su universidad (R = retirada). Si algo no corresponde a su plan de estudios, no se guarda nada.",
  esquema: {
    type: "object",
    properties: {
      estudiante_id: { type: "string" },
      periodo: { type: "string", description: "Año y cuatrimestre, p. ej. 2026-2." },
      calificaciones: {
        type: "array",
        items: { type: "object", properties: { codigo: { type: "string" }, letra: { type: "string" }, nota: { type: "string", description: "Número opcional." } }, required: ["codigo", "letra"] },
      },
    },
    required: ["estudiante_id", "periodo", "calificaciones"],
  },
  nivel: "confirmacion",
  soloPersonal: true,
  permiso: "expedientes.escribir",
  resumir: (a, i) => {
    const n = Array.isArray(a.calificaciones) ? a.calificaciones.length : 0;

    return frase(`Guardar ${n} nota(s) de ${texto(a.periodo, 10)}`, `Save ${n} grade(s) for ${texto(a.periodo, 10)}`, i);
  },
  sujeto: deEstudiante,
  async ejecutar(usuario, a) {
    const id = texto(a.estudiante_id, 40);
    const periodo = leerEtiquetaPeriodo(texto(a.periodo, 10));

    if (!UUID_RE.test(id)) return { ok: false, texto: "Identificador de estudiante inválido." };
    if (!periodo) return { ok: false, texto: "Período inválido: usa el formato 2026-2." };

    const lectura = leerCalificaciones(
      (Array.isArray(a.calificaciones) ? a.calificaciones : [])
        .map((c) => {
          const o = c as Record<string, unknown>;

          return `${texto(o.codigo, 20)};${texto(o.letra, 5)};${texto(o.nota, 8)}`;
        })
        .join("\n"),
    );
    const r = await guardarCalificacionesDe({ usuarioId: usuario.id, estudianteId: id, periodo, items: lectura.items, rechazadas: lectura.rechazadas });

    if (r.estado !== "ok") {
      const motivo = r.estado === "invalido" ? `Nada se guardó: no corresponden a su plan de estudios o a las letras de su universidad: ${(r.desconocidos ?? []).join(", ")}${r.rechazadas?.length ? ` (líneas ilegibles: ${r.rechazadas.join(", ")})` : ""}.` : `No se pudo guardar (${r.estado}).`;

      return { ok: false, texto: motivo };
    }

    return { ok: true, texto: `Se guardaron ${r.guardadas} notas. El plan de estudios, el índice y las alertas ya están al día.`, entidad: { tipo: "estudiante", id } };
  },
};

const enRiesgo: Herramienta = {
  nombre: "estudiantes_en_riesgo",
  descripcion:
    "Lista los estudiantes ACTIVOS que hoy necesitan atención académica (índice acumulado o del último período bajo el mínimo de su universidad, o materias reprobadas sin volver a cursar), con el motivo y cómo contactarlos. Es la misma lista de la pantalla «Estudiantes en riesgo». Opcionalmente filtra por universidad.",
  esquema: { type: "object", properties: { universidad: { type: "string", description: "Siglas, opcional." } } },
  nivel: "automatica",
  soloPersonal: true,
  permiso: "expedientes.leer",
  resumir: (_a, i) => frase("Ver estudiantes en riesgo académico", "See students at academic risk", i),
  async ejecutar(_usuario, a) {
    const siglas = texto(a.universidad, 20).toUpperCase();
    const lista = (await estudiantesEnRiesgo()).filter((f) => !siglas || f.universidad?.toUpperCase() === siglas);

    if (lista.length === 0) return { ok: true, texto: "Nadie está en riesgo académico ahora." };

    return {
      ok: true,
      texto: JSON.stringify(
        lista.slice(0, 25).map((f) => ({ id: f.id, nombre: f.nombre, universidad: f.universidad, indice: f.indice, indice_periodo: f.indicePeriodo, reprobadas: f.reprobadas, motivos: f.motivos, correo: f.email, telefono: f.telefono })),
      ),
    };
  },
};

const sinMinimo360: Herramienta = {
  nombre: "becados_sin_clases_360",
  descripcion:
    "Lista los becados universitarios que no llegan a sus 2 clases de Global Effect 360 en el cuatrimestre. 360 son clases de la Fundación, NO de la universidad: las materias de la carrera no cuentan. Es la misma lista de Global Effect 360 › Prematrícula.",
  esquema: { type: "object", properties: {} },
  nivel: "automatica",
  soloPersonal: true,
  permiso: "academico.escribir",
  resumir: (_a, i) => frase("Ver a quién le faltan clases de 360", "See who is short of 360 classes", i),
  async ejecutar() {
    const periodo = await periodoDelMinimo();

    if (!periodo) return { ok: true, texto: "No hay un cuatrimestre en curso ni prematrícula anunciada." };

    const lista = await becadosBajoMinimo360(periodo.id);

    return { ok: true, texto: JSON.stringify({ periodo: periodo.nombre, total: lista.length, becados: lista.slice(0, 40) }) };
  },
};

export const HERRAMIENTAS_ACADEMICAS: readonly Herramienta[] = [preparar, confirmar, leerAdjunto, buscarEstudiantes, enRiesgo, sinMinimo360, materiasPendientes, registrarEstudiante];

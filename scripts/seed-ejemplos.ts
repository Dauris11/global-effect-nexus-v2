/**
 * Datos de ejemplo con contenido realista (revisión de UX, 8 dic 2026): reemplazan los «[DEMO]» y
 * «Ejemplo» que se veían en producción.
 *
 *   npx tsx --env-file=.env.local scripts/seed-ejemplos.ts
 *
 * Qué deja:
 *  · Tareas con entregas que traen documentos de verdad (PDF y Word en el bucket) para que el profesor
 *    corrija: Liderazgo, Ética y Emprendimiento (360).
 *  · Un examen publicado de Liderazgo con intentos entregados que esperan la revisión de la respuesta
 *    escrita, y un examen en borrador de Ética para terminar.
 *  · Tres postulados de Habitudes con su solicitud de alta enviada a administración.
 *
 * Se puede correr más de una vez: rehace SUS tareas y exámenes (por título exacto en su materia) y no
 * vuelve a crear un postulado cuya cédula ya existe. NUNCA borra expedientes.
 */
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { subirEntrega } from "@/lib/supabase/almacen";
import { cerrarIntento } from "@/server/examenes/motor";

const LIDERAZGO = "a327b259-ce25-4a0d-b117-604e9257e6ed";
const ETICA = "2316c0af-f09a-4931-a1dc-8b36f3323abf";
const EMPRENDIMIENTO_360 = "c6948ece-593b-4391-9b53-d349c13a3fca";
const DOCENTE = "docente@globaleffect.org";
const HABITUDES = "habitudes@globaleffect.org";

// ---------------------------------------------------------------------------------------------------------
// Documentos
// ---------------------------------------------------------------------------------------------------------

/** Un PDF de texto, con título y autor, partido en líneas que caben en la página. */
async function pdfDeTexto(titulo: string, autor: string, parrafos: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fuente = await doc.embedFont(StandardFonts.TimesRoman);
  const negrita = await doc.embedFont(StandardFonts.TimesRomanBold);
  let pagina = doc.addPage([612, 792]);
  let y = 720;
  const escribir = (texto: string, f = fuente, tam = 12) => {
    const palabras = texto.split(" ");
    let linea = "";
    for (const p of palabras) {
      const prueba = linea ? `${linea} ${p}` : p;
      if (f.widthOfTextAtSize(prueba, tam) > 492) {
        pagina.drawText(linea, { x: 60, y, size: tam, font: f, color: rgb(0.09, 0.1, 0.11) });
        y -= tam * 1.5;
        linea = p;
        if (y < 72) {
          pagina = doc.addPage([612, 792]);
          y = 720;
        }
      } else linea = prueba;
    }
    if (linea) {
      pagina.drawText(linea, { x: 60, y, size: tam, font: f, color: rgb(0.09, 0.1, 0.11) });
      y -= tam * 1.5;
    }
  };
  escribir(titulo, negrita, 16);
  escribir(autor, fuente, 11);
  y -= 10;
  for (const p of parrafos) {
    escribir(p);
    y -= 8;
  }
  doc.setTitle(titulo);
  doc.setAuthor(autor);
  return doc.save();
}

async function wordDeTexto(titulo: string, autor: string, parrafos: string[]): Promise<Buffer> {
  const doc = new Document({
    creator: autor,
    title: titulo,
    sections: [
      {
        children: [
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(titulo)] }),
          new Paragraph({ children: [new TextRun({ text: autor, italics: true })] }),
          ...parrafos.map((p) => new Paragraph({ spacing: { after: 160 }, children: [new TextRun(p)] })),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

async function subir(ruta: string, bytes: Uint8Array, tipo: string, nombre: string): Promise<string> {
  const r = await subirEntrega(ruta, new File([Buffer.from(bytes)], nombre, { type: tipo }), tipo);
  if (!r.ok) throw new Error(`no se pudo subir ${ruta}`);
  return ruta;
}

// ---------------------------------------------------------------------------------------------------------
// Contenido
// ---------------------------------------------------------------------------------------------------------

const ENSAYOS: Record<string, string[]> = {
  "Yeimy Rodríguez": [
    "La persona que más admiro como líder es mi abuela, Doña Ramona, que durante veinte años dirigió el comedor comunitario de mi sector en La Vega sin tener nunca un cargo formal.",
    "Su liderazgo no venía de dar órdenes, sino de llegar primero y quedarse de última. Cuando faltaban alimentos, era ella la que tocaba puertas en los colmados y convencía a los vecinos de aportar algo, aunque fuera poco.",
    "De ella aprendí que un líder escucha antes de decidir. En las reuniones del comedor dejaba que todos hablaran y luego resumía lo que había oído; así la gente sentía que la decisión también era suya.",
    "Quiero aplicar eso en la universidad: en mi grupo de trabajo de Contabilidad empecé a organizar reuniones cortas donde cada quien dice qué le falta, y desde entonces entregamos a tiempo.",
  ],
  "Joel Santos Reyes": [
    "El líder que admiro es el profesor Manuel Tavárez, mi maestro de Matemáticas en el liceo, porque transformó un curso donde la mitad reprobaba en uno donde casi todos aprobamos.",
    "Su método fue simple: formó equipos mezclando a los que entendían con los que no, y nos hizo responsables del resultado de todo el equipo. Nadie quería que su grupo quedara mal.",
    "Esto me enseñó que el liderazgo consiste en crear condiciones para que otros crezcan, no en ser el que más sabe.",
    "En Global Effect intento hacer lo mismo con los compañeros de nuevo ingreso: los acompaño en la primera inscripción y les explico cómo funciona el portal.",
  ],
  "Mariela Vargas": [
    "Admiro a Juan Pablo Duarte porque puso su fortuna y su vida al servicio de una idea que pocos creían posible.",
    "Lo que más me impresiona es que organizó La Trinitaria sabiendo que el reconocimiento llegaría tarde o nunca. Un líder auténtico trabaja por la causa, no por el aplauso.",
    "Reconozco que todavía me cuesta hablar en público y tomar la iniciativa. Este curso me está ayudando a perder el miedo a equivocarme delante de los demás.",
  ],
  "Frank Emmanuel Ortiz": [
    "Para este ensayo elegí a mi entrenador de béisbol, Luis Peña, que dirige una liga infantil en Jima Abajo con muy pocos recursos.",
    "Luis consigue guantes, bates y transporte para más de cuarenta niños cada temporada. Lo hace hablando con empresas locales y organizando rifas con las familias.",
    "Su ejemplo me enseñó que la disciplina se contagia: llega puntual a cada práctica y por eso todos llegamos puntuales.",
    "Reconozco que este semestre no he tenido la misma disciplina con mis estudios. Me propongo aplicar lo que aprendí de él para mejorar mi índice.",
  ],
};

const CASOS_ETICA: Record<string, string[]> = {
  "Ashley Cabrera": [
    "Caso analizado: una empresa de alimentos de Santiago descubre que un lote de productos salió con la fecha de vencimiento mal impresa, y el gerente propone venderlo igual para no perder el dinero.",
    "Partes interesadas: los consumidores, que confían en la etiqueta; los empleados, cuyo empleo depende de la empresa; y los dueños, que asumirían la pérdida.",
    "Desde la ética del deber, vender el lote es incorrecto porque engaña al consumidor. Desde una mirada de consecuencias, el daño a la reputación si se descubre supera con creces la pérdida del lote.",
    "Recomendación: retirar el lote, comunicar el error con transparencia y revisar el proceso de etiquetado. La responsabilidad social no es un gasto, es la base de la confianza.",
  ],
  "Yaritza Polanco": [
    "Caso analizado: un supervisor de una zona franca en La Vega recibe la instrucción de no registrar las horas extra de los operarios para reducir costos.",
    "El dilema enfrenta la lealtad a la empresa con el respeto a los derechos laborales. El Código de Trabajo dominicano obliga a pagar las horas extraordinarias.",
    "Considero que el supervisor debe negarse y elevar el caso por la vía formal, documentando la instrucción recibida. Callar lo convierte en cómplice.",
  ],
  "Joel Santos Reyes": [
    "Caso analizado: una cooperativa de ahorro aprueba un préstamo a un directivo sin cumplir los requisitos que se exigen al resto de los socios.",
    "El conflicto de interés es evidente: quien decide se beneficia de la decisión. La transparencia exige que el directivo se inhiba y que el comité revise la solicitud con las mismas reglas.",
    "Propongo un registro público de préstamos a directivos y una rotación del comité de crédito.",
  ],
};

const LIENZO = [
  "Proyecto: «Huerto Escolar Vega Verde», venta de vegetales orgánicos cultivados por estudiantes de liceo.",
  "Segmento de clientes: familias del sector Villa Rosa y dos comedores escolares de la zona.",
  "Propuesta de valor: vegetales frescos, sin químicos, cosechados el mismo día y a precio de mercado.",
  "Canales: pedidos por WhatsApp y entrega a domicilio en bicicleta los sábados.",
  "Fuentes de ingreso: venta por libra y un plan semanal de canasta familiar (RD$450).",
  "Recursos clave: terreno prestado por el liceo, semillas, sistema de riego por goteo y el trabajo de 8 estudiantes.",
  "Costos: semillas y abono (RD$3,500 al mes), agua y transporte. Punto de equilibrio estimado: 18 canastas por semana.",
];

const PREGUNTAS_EXAMEN = [
  {
    tipo: "verdadero_falso",
    enunciado: "El liderazgo es una cualidad con la que se nace y no puede desarrollarse con práctica.",
    puntos: 2,
    datos: {},
    clave: { valor: false },
    explicacion: "El liderazgo se aprende y se ejercita: es un conjunto de habilidades, no un rasgo fijo.",
  },
  {
    tipo: "seleccion_unica",
    enunciado: "¿Qué estilo de liderazgo involucra al equipo en la toma de decisiones?",
    puntos: 2,
    datos: { opciones: [
      { id: "a", texto: "Autocrático" },
      { id: "b", texto: "Democrático o participativo" },
      { id: "c", texto: "Laissez-faire" },
      { id: "d", texto: "Transaccional" },
    ] },
    clave: { correctas: ["b"] },
    explicacion: null,
  },
  {
    tipo: "seleccion_multiple",
    enunciado: "Marca las habilidades que forman parte de la inteligencia emocional según Goleman.",
    puntos: 3,
    datos: { opciones: [
      { id: "a", texto: "Autoconciencia" },
      { id: "b", texto: "Empatía" },
      { id: "c", texto: "Memoria fotográfica" },
      { id: "d", texto: "Autorregulación" },
    ] },
    clave: { correctas: ["a", "b", "d"] },
    explicacion: null,
  },
  {
    tipo: "verdadero_falso",
    enunciado: "Delegar una tarea implica también delegar la responsabilidad final del resultado.",
    puntos: 2,
    datos: {},
    clave: { valor: false },
    explicacion: "Se delega la autoridad para hacer la tarea; la responsabilidad final sigue siendo de quien delega.",
  },
  {
    tipo: "respuesta_escrita",
    enunciado: "Describe una situación de tu comunidad o de tu universidad en la que aplicarías el liderazgo de servicio. ¿Qué harías primero y por qué?",
    puntos: 6,
    datos: {},
    clave: { modelo: "Identifica una necesidad concreta, pone a las personas en el centro, propone escuchar antes de actuar y nombra un primer paso realista." },
    explicacion: null,
  },
];

/** Respuestas por estudiante: [vf1, unica, multiple, vf2, escrita]. */
const RESPUESTAS: Record<string, [boolean, string, string[], boolean, string]> = {
  "Yeimy Rodríguez": [false, "b", ["a", "b", "d"], false, "En mi sector el comedor comunitario pierde voluntarios porque nadie los reconoce. Primero haría una reunión para escuchar por qué se van, y después organizaría turnos más cortos y un reconocimiento mensual. Escuchar primero evita imponer soluciones que nadie pidió."],
  "Joel Santos Reyes": [false, "b", ["a", "b"], true, "En la universidad muchos estudiantes de primer año no saben inscribirse. Formaría un grupo de acompañamiento con estudiantes de término que ayuden en la semana de inscripción."],
  "Mariela Vargas": [true, "b", ["a", "d"], false, "Ayudaría a organizar a los vecinos para limpiar la cañada antes de la temporada de lluvias, empezando por hablar con la junta de vecinos."],
  "Frank Emmanuel Ortiz": [false, "a", ["b", "d"], false, "Apoyaría la liga de béisbol infantil buscando patrocinio con los colmados del barrio."],
};

// ---------------------------------------------------------------------------------------------------------

const TITULOS = {
  ensayo: "Ensayo: el líder que admiro",
  caso: "Análisis de caso: un dilema ético en la empresa",
  lienzo: "Lienzo de modelo de negocio de tu emprendimiento",
  parcial: "Primer parcial: fundamentos del liderazgo",
  quiz: "Quiz: responsabilidad social empresarial",
};

async function idDe(email: string): Promise<string> {
  const f = await consultarUna<{ id: string }>(`SELECT id FROM usuario WHERE email = $1`, [email]);
  if (!f) throw new Error(`falta el usuario ${email}`);
  return f.id;
}

async function estudiantesDe(nombres: string[]): Promise<Map<string, string>> {
  const filas = await consultar<{ id: string; nombre: string }>(`SELECT id, nombre FROM estudiante WHERE nombre = ANY($1)`, [nombres]);
  return new Map(filas.map((f) => [f.nombre, f.id]));
}

async function main() {
  const docente = await idDe(DOCENTE);
  const habitudes = await idDe(HABITUDES);

  // 1) Fuera los ejemplos viejos (ninguno es un expediente).
  await enTransaccion(async (c) => {
    await c.query(`UPDATE reunion SET titulo = regexp_replace(titulo, '^\\[DEMO\\]\\s*', '') WHERE titulo LIKE '[DEMO]%'`);
    await c.query(`DELETE FROM asignacion WHERE titulo LIKE '[demo]%'`);
    await c.query(`DELETE FROM notificacion WHERE titulo IN ('#56 · Ejemplo', 'Ejemplo de tarea')`);
    await c.query(`DELETE FROM solicitud WHERE titulo = 'Ejemplo' AND tipo = 'OTRO'`);
    await c.query(`DELETE FROM tarea WHERE titulo = 'Ejemplo de tarea'`);
    // Fotos de stock de los activos de ejemplo: la CSP no admite ese dominio (salían vacías) y no son
    // fotos de los equipos de la Fundación. Sin foto, la lista pinta su icono.
    await c.query(`UPDATE inventario_activo SET foto_url = NULL WHERE foto_url LIKE 'https://images.unsplash.com/%'`);
    // Lo de este script, para rehacerlo.
    await c.query(
      `DELETE FROM asignacion WHERE titulo = ANY($1) AND (materia_id = ANY($2::uuid[]) OR materia_360_id = $3)`,
      [Object.values(TITULOS), [LIDERAZGO, ETICA], EMPRENDIMIENTO_360],
    );
  });
  console.log("✓ ejemplos viejos fuera; reuniones sin «[DEMO]»");

  const periodoDe = async (materiaId: string) =>
    (await consultarUna<{ periodo_id: string | null }>(`SELECT periodo_id FROM materia WHERE id = $1`, [materiaId]))?.periodo_id ?? null;

  // 2) Tareas con documentos para corregir.
  const crearTarea = async (o: {
    materia?: string; materia360?: string; titulo: string; descripcion: string; diasVence: number; puntaje: number; formatos: string[];
  }) => {
    const periodo = o.materia ? await periodoDe(o.materia) : null;
    const f = await consultarUna<{ id: string }>(
      `INSERT INTO asignacion (materia_id, materia_360_id, titulo, descripcion, tipo, fecha_publicacion, fecha_vencimiento,
                               creada_por_id, periodo_id, puntaje_maximo, modo_entrega, formatos_permitidos, limite_mb,
                               permite_entregas_tardias)
       VALUES ($1, $2, $3, $4, 'tarea', now() - interval '10 days', now() + make_interval(days => $5), $6, $7, $8,
               'archivo', $9, 10, true)
       RETURNING id`,
      [o.materia ?? null, o.materia360 ?? null, o.titulo, o.descripcion, o.diasVence, docente, periodo, o.puntaje, o.formatos],
    );
    return f!.id;
  };

  const entregar = async (asignacionId: string, estudianteId: string, ruta: string, nombre: string, formato: string, kb: number, dias: number, nota?: { calificacion: number; comentario: string }) => {
    await consultar(
      `INSERT INTO entrega_estudiante (asignacion_id, estudiante_id, estado, archivo_url, archivo_nombre, archivo_formato,
                                       archivo_tamano_mb, fecha_entrega, comentario_estudiante, calificacion,
                                       comentario_profesor, revisada_por_id, revisada_en)
       VALUES ($1, $2, $3::estado_entrega, $4, $5, $6, $7, now() - make_interval(days => $8), NULL, $9, $10,
               CASE WHEN $9::numeric IS NULL THEN NULL ELSE $11::uuid END, CASE WHEN $9::numeric IS NULL THEN NULL ELSE now() END)`,
      [asignacionId, estudianteId, nota ? "calificado" : "entregado", ruta, nombre, formato, Math.max(0.01, kb / 1024), dias,
        nota?.calificacion ?? null, nota?.comentario ?? null, docente],
    );
  };

  const est = await estudiantesDe([...Object.keys(ENSAYOS), ...Object.keys(CASOS_ETICA), "Ashley Cabrera"]);

  const ensayo = await crearTarea({
    materia: LIDERAZGO,
    titulo: TITULOS.ensayo,
    descripcion: "Escribe un ensayo de 1 a 2 páginas sobre una persona de tu entorno o de la historia dominicana cuyo liderazgo admires. Explica qué hace, cómo influye en otros y qué aprendiste de su ejemplo. Entrega en PDF o Word.",
    diasVence: -2,
    puntaje: 20,
    formatos: ["pdf", "docx"],
  });
  let i = 0;
  for (const [nombre, parrafos] of Object.entries(ENSAYOS)) {
    const id = est.get(nombre);
    if (!id) continue;
    const bytes = await pdfDeTexto(TITULOS.ensayo, `${nombre} · Introducción al Liderazgo`, parrafos);
    const ruta = await subir(`entregas/${ensayo}/${id}.pdf`, bytes, PDF, "ensayo.pdf");
    // La primera ya está corregida; las demás esperan al profesor.
    await entregar(ensayo, id, ruta, `Ensayo - ${nombre}.pdf`, "pdf", bytes.length / 1024, 3 + i,
      i === 0 ? { calificacion: 18, comentario: "Muy buen ejemplo y bien conectado con tu experiencia. Cuida la conclusión: retoma la idea central." } : undefined);
    i++;
  }
  console.log("✓ ensayos de Liderazgo (PDF): 1 corregido, 3 por corregir");

  const caso = await crearTarea({
    materia: ETICA,
    titulo: TITULOS.caso,
    descripcion: "Elige un caso real o verosímil de una empresa dominicana con un dilema ético. Identifica a las partes interesadas, analízalo desde al menos dos enfoques éticos y termina con una recomendación. Formato Word.",
    diasVence: 4,
    puntaje: 25,
    formatos: ["docx", "pdf"],
  });
  for (const [nombre, parrafos] of Object.entries(CASOS_ETICA)) {
    const id = est.get(nombre);
    if (!id) continue;
    const bytes = await wordDeTexto(TITULOS.caso, `${nombre} · Ética y Responsabilidad Social`, parrafos);
    const ruta = await subir(`entregas/${caso}/${id}.docx`, bytes, DOCX, "caso.docx");
    await entregar(caso, id, ruta, `Análisis de caso - ${nombre}.docx`, "docx", bytes.length / 1024, 1);
  }
  console.log("✓ análisis de caso de Ética (Word): 3 por corregir");

  const lienzo = await crearTarea({
    materia360: EMPRENDIMIENTO_360,
    titulo: TITULOS.lienzo,
    descripcion: "Completa los nueve bloques del lienzo de modelo de negocio (Canvas) para la idea que presentaste en clase. Súbelo en PDF.",
    diasVence: 6,
    puntaje: 30,
    formatos: ["pdf"],
  });
  {
    const id = est.get("Ashley Cabrera");
    if (id) {
      const bytes = await pdfDeTexto(TITULOS.lienzo, "Ashley Cabrera · Emprendimiento (Global Effect 360)", LIENZO);
      const ruta = await subir(`entregas/${lienzo}/${id}.pdf`, bytes, PDF, "lienzo.pdf");
      await entregar(lienzo, id, ruta, "Lienzo Canvas - Ashley Cabrera.pdf", "pdf", bytes.length / 1024, 0);
    }
  }
  console.log("✓ lienzo de Emprendimiento 360 (PDF): 1 por corregir");

  // 3) Examen publicado con intentos que esperan la revisión de la respuesta escrita.
  const parcial = (await consultarUna<{ id: string }>(
    `INSERT INTO asignacion (materia_id, titulo, descripcion, tipo, fecha_publicacion, fecha_vencimiento, creada_por_id,
                             periodo_id, puntaje_maximo)
     VALUES ($1, $2, $3, 'examen', now() - interval '5 days', now() + interval '2 days', $4, $5, 15)
     RETURNING id`,
    [LIDERAZGO, TITULOS.parcial, "Cubre las unidades 1 y 2: qué es el liderazgo, estilos, inteligencia emocional y delegación. Tienes 40 minutos.", docente, await periodoDe(LIDERAZGO)],
  ))!.id;
  const idsPregunta: string[] = [];
  for (const [orden, p] of PREGUNTAS_EXAMEN.entries()) {
    const f = await consultarUna<{ id: string }>(
      `INSERT INTO examen_pregunta (asignacion_id, orden, tipo, enunciado, puntos, datos, clave, explicacion)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [parcial, orden + 1, p.tipo, p.enunciado, p.puntos, p.datos, p.clave, p.explicacion],
    );
    idsPregunta.push(f!.id);
  }
  await consultar(
    `INSERT INTO examen_config (asignacion_id, abre_en, duracion_min, intentos_max, cuenta_intento, navegacion, revision,
                                mostrar_respuestas, mostrar_nota, barajar_preguntas, barajar_opciones, presentacion)
     VALUES ($1, now() - interval '5 days', 40, 1, 'mejor', 'libre', 'al_entregar', true, true, false, true, 'una')`,
    [parcial],
  );
  const est2 = await estudiantesDe(Object.keys(RESPUESTAS));
  for (const [nombre, r] of Object.entries(RESPUESTAS)) {
    const id = est2.get(nombre);
    if (!id) continue;
    await enTransaccion(async (c) => {
      const intento = (await c.query<{ id: string }>(
        `INSERT INTO examen_intento (asignacion_id, estudiante_id, numero, estado, orden_preguntas, iniciado_en, vence_en)
         VALUES ($1, $2, 1, 'en_curso', $3::uuid[], now() - interval '1 day 35 minutes', now() - interval '1 day')
         RETURNING id`,
        [parcial, id, idsPregunta],
      )).rows[0].id;
      const respuestas = [{ valor: r[0] }, { elegidas: [r[1]] }, { elegidas: r[2] }, { valor: r[3] }, { texto: r[4] }];
      for (const [k, resp] of respuestas.entries()) {
        await c.query(`INSERT INTO examen_respuesta (intento_id, pregunta_id, respuesta) VALUES ($1, $2, $3)`, [intento, idsPregunta[k], resp]);
      }
      // El motor de la app califica lo automático y deja la respuesta escrita para el profesor.
      await cerrarIntento(c, intento);
    });
  }
  console.log("✓ primer parcial de Liderazgo: 4 intentos entregados esperan la revisión de la respuesta escrita");

  // 4) Examen en borrador (sin publicar) para que el profesor lo termine.
  const quiz = (await consultarUna<{ id: string }>(
    `INSERT INTO asignacion (materia_id, titulo, descripcion, tipo, creada_por_id, periodo_id, puntaje_maximo)
     VALUES ($1, $2, $3, 'examen', $4, $5, 10) RETURNING id`,
    [ETICA, TITULOS.quiz, "Quiz corto sobre la unidad 3. Falta revisar las preguntas y publicarlo.", docente, await periodoDe(ETICA)],
  ))!.id;
  const quizPreguntas = [
    ["verdadero_falso", "La responsabilidad social empresarial se limita a hacer donaciones.", 2, {}, { valor: false }],
    ["seleccion_unica", "¿Cuál de estos es un grupo de interés (stakeholder) interno de una empresa?", 2, { opciones: [{ id: "a", texto: "Los clientes" }, { id: "b", texto: "Los empleados" }, { id: "c", texto: "El gobierno" }] }, { correctas: ["b"] }],
    ["respuesta_escrita", "Menciona una práctica de responsabilidad social que hayas visto en una empresa de La Vega y explica su impacto.", 6, {}, { modelo: "Nombra una empresa y una práctica concreta, y describe a quién beneficia." }],
  ] as const;
  for (const [orden, [tipo, enunciado, puntos, datos, clave]] of quizPreguntas.entries()) {
    await consultar(
      `INSERT INTO examen_pregunta (asignacion_id, orden, tipo, enunciado, puntos, datos, clave) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [quiz, orden + 1, tipo, enunciado, puntos, datos, clave],
    );
  }
  console.log("✓ quiz de Ética en borrador (3 preguntas, sin publicar)");

  // 5) Postulados de Habitudes con su solicitud de alta.
  const liceo = await consultarUna<{ id: string; nombre: string }>(`SELECT id, nombre FROM habitudes_liceo WHERE nombre ILIKE $1 LIMIT 1`, ["%Don Pepe%"]).catch(() => null);
  const POSTULADOS = [
    { nombre: "Darlin Alexander Mota", cedula: "402-3381245-7", telefono: "829-555-0142", nacimiento: "2008-03-14", promedio: 91.5, universidad: "UCATECI", programa: "Ingeniería Civil",
      historia: "Vive con su madre y dos hermanos en Rincón. Fue presidente del consejo estudiantil y participa en el grupo de jóvenes de su parroquia. Quiere ser el primero de su familia en ir a la universidad." },
    { nombre: "Nicole Marie Abreu", cedula: "402-2210983-4", telefono: "809-555-0177", nacimiento: "2008-07-02", promedio: 94.2, universidad: "UTESA", programa: "Enfermería",
      historia: "Cuida a su abuela con diabetes y desde ahí nació su vocación por la enfermería. Excelente asistencia a las sesiones de Habitudes y muy buena actitud en el grupo." },
    { nombre: "Starlin José Peña", cedula: "402-4419870-2", telefono: "849-555-0103", nacimiento: "2007-11-23", promedio: 88.7, universidad: "UASD", programa: "Contabilidad",
      historia: "Trabaja los fines de semana en el colmado de su tío para ayudar en la casa. Tiene facilidad para los números y lideró la feria de emprendimiento del liceo." },
  ];
  let creados = 0;
  for (const p of POSTULADOS) {
    const existe = await consultarUna(`SELECT 1 FROM estudiante WHERE cedula = $1`, [p.cedula]);
    if (existe) continue;
    await enTransaccion(async (c) => {
      const id = (await c.query<{ id: string }>(
        `INSERT INTO estudiante (nombre, cedula, telefono, fecha_nacimiento, tipo, estado, programa, universidad,
                                 centro_educativo, liceo_id, promedio_secundaria, breve_historia_habitudes,
                                 facilitador_habitudes, reclutado_por, nacionalidad)
         VALUES ($1, $2, $3, $4::date, 'becado', 'postulado', $5, $6, $7, $8, $9, $10, 'Laura Fermín', $11, 'Dominicana')
         RETURNING id`,
        [p.nombre, p.cedula, p.telefono, p.nacimiento, p.programa, p.universidad, liceo?.nombre ?? null, liceo?.id ?? null,
          p.promedio, p.historia, habitudes],
      )).rows[0].id;
      for (const t of ["perfil_vivienda", "perfil_salud", "perfil_socioeconomico"]) {
        await c.query(`INSERT INTO ${t} (estudiante_id) VALUES ($1)`, [id]);
      }
      const sol = (await c.query<{ id: string }>(
        `INSERT INTO solicitud (tipo, titulo, detalle, solicitante_id, estudiante_id, requiere_direccion)
         VALUES ('alta_expediente', $1, $2, $3, $4, false) RETURNING id`,
        [`Postulación: ${p.nombre}`,
          `Promedio de bachillerato ${p.promedio}. Quiere estudiar ${p.programa} en ${p.universidad}. ${p.historia}`,
          habitudes, id],
      )).rows[0].id;
      await c.query(
        `INSERT INTO solicitud_paso (solicitud_id, estado_anterior, estado_nuevo, usuario_id) VALUES ($1, NULL, 'enviada', $2)`,
        [sol, habitudes],
      );
    });
    creados++;
  }
  console.log(`✓ postulados de Habitudes: ${creados} nuevos con su solicitud de alta`);

  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

/**
 * Guía de la entrevista de reclutamiento (pedido del 20 dic 2026): las preguntas del formulario que usa la
 * Fundación en la visita («Formulario - Visita de Facilitadores», Dirección de Programas de Educación), en su
 * mismo orden y por sus mismas secciones.
 *
 * Mientras Elly escucha, cada pregunta se marca como HECHA cuando en la transcripción aparece alguna de sus
 * `claves` (palabras con que se suele preguntar, sin tildes ni mayúsculas), o cuando el reclutador la toca. Los
 * `campos` son los de la ficha (`lib/reclutamiento.ts`) que alimenta su respuesta; las respuestas se corroboran
 * al final y Elly llena la ficha con ellas. `texto` va en español porque es lo que se le pasa al modelo; la
 * pantalla muestra la traducción de `guiaEntrevista.preguntas.<id>`.
 *
 * Las de `facilitador` no se preguntan en voz alta: son las observaciones confidenciales del facilitador sobre la
 * casa y el entorno, y se escriben a mano en la corroboración.
 */

export type PreguntaGuia = {
  id: string;
  texto: string;
  campos: readonly string[];
  claves: readonly string[];
};

/**
 * No todas las preguntas pesan igual ni todas son obligatorias (pedido del 27 dic 2026). OBLIGATORIA: sin ella no se
 * localiza al joven o no se puede elegir su nivel (con quién vive, de qué viven, cómo es la casa). OPCIONAL: ayuda a
 * conocerlo y se deja si no hay tiempo. Lo que no está en ninguna de las dos listas es IMPORTANTE.
 */
export type PesoPregunta = "obligatoria" | "importante" | "opcional";

const OBLIGATORIAS: readonly string[] = [
  "aviso_lectura", "nombre", "telefono", "contacto_emergencia", "nacimiento", "procedencia", "personas_casa", "trabajan", "ingreso_mensual", "por_que_tu", "construccion", "techo",
];
const OPCIONALES: readonly string[] = [
  "centro", "curso", "padres_profesionales", "profesional_familia", "disfruta_casa", "adicional", "academia", "habilidades", "materia_favorita",
  "trabajo_suenos", "responsabilidad", "respeto", "disfruta_centro", "tiempo_libre", "obs_bano", "obs_entorno", "obs_otra",
];

export const pesoDe = (id: string): PesoPregunta => (OBLIGATORIAS.includes(id) ? "obligatoria" : OPCIONALES.includes(id) ? "opcional" : "importante");

export type SeccionGuia = { clave: string; preguntas: readonly PreguntaGuia[] };

const p = (id: string, texto: string, campos: string[], claves: string[] = []): PreguntaGuia => ({ id, texto, campos, claves });

export const GUIA_ENTREVISTA: readonly SeccionGuia[] = [
  {
    clave: "aviso",
    preguntas: [
      p("aviso_lectura", "Leer el aviso de la Academia de Liderazgo y pedir firma e iniciales del entrevistado y su representante", [], [
        "no determina", "no garantiza", "no significa que tiene una beca", "proceso evaluativo",
      ]),
    ],
  },
  {
    clave: "personal",
    preguntas: [
      p("nombre", "Nombre completo", ["nombre"], ["nombre completo", "como te llamas", "como se llama", "cual es tu nombre", "su nombre"]),
      p("telefono", "Celular o teléfono residencial", ["telefono"], ["celular", "telefono", "tu numero", "su numero"]),
      p("madre", "Nombre, apellido y celular de su madre", ["madre_nombre", "madre_telefono"], ["tu madre", "su madre", "tu mama", "su mama", "de la madre"]),
      p("padre", "Nombre, apellido y celular de su padre", ["padre_nombre", "padre_telefono"], ["tu padre", "su padre", "tu papa", "su papa", "del padre"]),
      p("tutor", "Nombre, apellido y celular de su tutor", ["tutor_nombre", "tutor_telefono"], ["tutor", "tutora", "quien te cria", "quien lo cria"]),
      // No está en el formulario en papel, pero la ficha lo exige: se pregunta aquí y no al ir a guardar.
      p("contacto_emergencia", "Contacto de emergencia: nombre y teléfono", ["contacto_emergencia_nombre", "contacto_emergencia_telefono"], ["emergencia"]),
      p("nacimiento", "Fecha de nacimiento y edad", ["fecha_nacimiento"], ["naciste", "nacio", "nacimiento", "cuantos anos tienes", "que edad"]),
      p("procedencia", "Lugar de procedencia: provincia, sector, calle y número de casa", ["municipio", "sector", "direccion"], [
        "que provincia", "que sector", "que calle", "donde vives", "donde vive", "numero de casa",
      ]),
    ],
  },
  {
    clave: "educacion",
    preguntas: [
      p("centro", "Centro educativo de donde viene y nombre del director(a)", [], ["centro educativo", "nombre del director", "nombre de la directora", "se llama el director", "se llama la directora", "que liceo"]),
      p("curso", "Curso y facilitador", ["grado", "seccion"], ["que curso", "en que curso", "seccion", "facilitador"]),
    ],
  },
  {
    clave: "hogar",
    preguntas: [
      p("personas_casa", "¿Cuántas personas viven en su casa?", ["con_quien_vive"], ["personas viven", "cuantos viven", "viven en tu casa", "viven en su casa", "viven contigo"]),
      p("hermanos", "Hermanos, padres y otros que viven en la casa", ["hermanos_cantidad", "con_quien_vive"], ["hermanos", "hermanas"]),
      p("padres_profesionales", "¿Sus padres son profesionales? Profesión y universidad del padre, la madre o el tutor", [
        "padre_profesion", "madre_profesion", "tutor_profesion",
      ], ["profesionales", "profesion", "a que se dedica", "estudiaron"]),
      p("pago_estudios", "¿Quién pagó sus estudios?", ["situacion_economica"], ["quien pago", "pago tus estudios", "pago sus estudios", "quien paga"]),
      p("trabajan", "¿Quiénes trabajan en casa, en qué y dónde?", ["situacion_economica"], ["quienes trabajan", "quien trabaja", "ocupacion", "lugar de trabajo", "donde trabaja"]),
      p("profesional_familia", "¿Existe algún profesional en la familia, sin contar los padres? Parentesco, qué estudió y dónde", [
        "situacion_familiar",
      ], ["profesional en la familia", "algun profesional", "otro familiar"]),
      p("estado_padres", "Sus padres están casados, divorciados o separados, viudos o en unión libre", ["situacion_familiar"], [
        "casados", "divorciados", "separados", "viudo", "viuda", "union libre",
      ]),
      p("ingreso_mensual", "¿Con qué cantidad de dinero cuentan al mes para los gastos de la casa? (5 a 10 mil, 10 a 20 mil, 20 a 30 mil, 30 a 40 mil, 40 mil o más)", [
        "ingreso_padres", "situacion_economica",
      ], ["al mes", "gastos de la casa", "cuanto dinero", "mil pesos", "cuanto ganan"]),
      p("disfruta_casa", "¿Qué es lo que más disfruta hacer en su casa?", ["historia_de_vida"], ["hacer en tu casa", "hacer en su casa", "en la casa te gusta"]),
      p("adicional", "¿Alguna información adicional que desea que el facilitador considere?", ["notas_adicionales"], [
        "informacion adicional", "algo mas que", "quieres agregar", "desea agregar",
      ]),
    ],
  },
  {
    clave: "exterior",
    preguntas: [
      p("familia_exterior", "¿Tiene familia fuera del país? Parentesco y lugar de residencia", ["situacion_familiar"], [
        "fuera del pais", "en el exterior", "estados unidos", "extranjero", "en espana",
      ]),
      p("remesa", "¿Qué cantidad de dinero al mes provee esa persona como ayuda a la familia?", ["situacion_economica"], [
        "te envia", "les envia", "le envia", "remesa", "manda dinero", "ayuda a la familia",
      ]),
      p("migrar", "¿Está o podría estar en un proceso para irse a vivir fuera del país? ¿En qué parte del proceso?", ["notas_adicionales"], [
        "irte del pais", "irse del pais", "salir del pais", "visa", "proceso de residencia",
      ]),
      p("familiar_paga", "¿Ese familiar en el exterior ayudaría a pagar sus estudios universitarios?", ["situacion_economica"], [
        "ayudaria a pagar", "pagar tus estudios", "pagar sus estudios", "pagar la universidad",
      ]),
    ],
  },
  {
    clave: "personales",
    preguntas: [
      p("habitudes", "¿Qué ha significado para ti el programa de Habitudes?", ["breve_historia_habitudes"], ["ha significado", "significado para ti", "significado para usted"]),
      p("academia", "¿Qué opina de que exista la oportunidad de participar en la Academia de Liderazgo?", ["motivo_beca"], [
        "academia de liderazgo", "esta oportunidad",
      ]),
      p("metas", "¿Cuáles son tus planes y metas a corto plazo (menos de un año) y a largo plazo (próximos 5 años)?", ["metas_academicas"], [
        "tus metas", "sus metas", "tus planes", "sus planes", "corto plazo", "largo plazo",
      ]),
      p("habilidades", "¿Qué habilidades considera que posee en el ámbito de estudio? ¿En qué es bueno(a)?", ["metas_academicas"], [
        "habilidades", "eres bueno", "eres buena", "es bueno en", "es buena en",
      ]),
      p("materia_favorita", "¿Cuál es su materia favorita y por qué?", ["historia_de_vida"], ["materia favorita", "asignatura favorita"]),
      p("trabajo_suenos", "En breves palabras, ¿cuál sería el trabajo de sus sueños?", ["metas_academicas"], ["trabajo de tus suenos", "trabajo de sus suenos", "trabajo sonado", "suenas con"]),
      p("responsabilidad", "¿Cómo define la responsabilidad?", ["historia_de_vida"], ["la responsabilidad"]),
      p("respeto", "¿Qué tan importante es para usted el respeto y la puntualidad?", ["historia_de_vida"], ["el respeto", "puntualidad"]),
      p("por_que_tu", "¿Por qué piensa que debe ser la persona indicada para este programa? Sea muy específico(a)", ["motivo_beca"], [
        "persona indicada", "por que tu", "por que usted", "por que deberiamos", "elegirte",
      ]),
      p("disfruta_centro", "¿Qué es lo que más disfruta hacer en su centro educativo?", ["historia_de_vida"], ["en el liceo", "en tu centro", "en su centro", "en la escuela"]),
      p("tiempo_libre", "¿Qué es lo que más disfruta hacer en su tiempo libre?", ["historia_de_vida"], ["tiempo libre"]),
      p("estudiar", "Si tuviera la oportunidad, ¿qué le gustaría estudiar al terminar el bachiller y por qué?", ["programa", "metas_academicas"], [
        "te gustaria estudiar", "le gustaria estudiar", "que carrera", "terminar el bachiller",
      ]),
    ],
  },
  {
    clave: "vivienda",
    preguntas: [
      p("construccion", "¿Cómo está construida la casa? (block, madera, zinc, combinada u otro)", ["tipo_casa"], ["construida", "block", "de madera", "de que es la casa"]),
      p("techo", "Techo: zinc y madera, zinc y hierro, aluzinc y hierro o en plato (cemento)", ["tipo_casa"], ["techo", "aluzinc", "en plato"]),
      p("tenencia", "La casa donde viven es propia, alquilada, prestada u otra condición", ["casa_propia"], ["casa propia", "es propia", "alquilada", "prestada", "alquiler"]),
      p("piso", "Piso: tierra, cemento o loseta/mosaico", ["tipo_casa"], ["el piso", "de tierra", "loseta", "mosaico", "ceramica"]),
      p("bano", "El baño de la casa está adentro, afuera o no tiene; cantidad de baños", ["bano_dentro"], ["bano", "letrina", "inodoro"]),
      p("habitaciones", "Cantidad de habitaciones", ["habitaciones"], ["habitaciones", "cuartos", "aposentos"]),
      p("camas", "Cantidad de camas y quiénes duermen en cada una", ["camas", "quienes_duermen_cama"], ["camas", "duermen", "quien duerme"]),
    ],
  },
  {
    clave: "facilitador",
    preguntas: [
      p("obs_casa", "Observación del facilitador (confidencial): estado físico de la casa y su construcción", ["situacion_economica"]),
      p("obs_bano", "Observación del facilitador: ubicación del baño, de qué material y si usan inodoro o letrina", ["situacion_economica"]),
      p("obs_condiciones", "Observación del facilitador: condiciones de vida de la familia; si es un ambiente de pobreza o no, con detalles", ["situacion_economica"]),
      p("obs_entorno", "Observación del facilitador: ¿existen cerca negocios de bebidas alcohólicas u otros que conducen a males sociales?", ["notas_adicionales"]),
      p("obs_otra", "Observación del facilitador: alguna otra observación importante", ["notas_adicionales"]),
    ],
  },
];

export const PREGUNTAS_GUIA: readonly PreguntaGuia[] = GUIA_ENTREVISTA.flatMap((s) => s.preguntas);

export const PREGUNTAS_OBLIGATORIAS: readonly PreguntaGuia[] = PREGUNTAS_GUIA.filter((q) => pesoDe(q.id) === "obligatoria");

/** ¿Lo que pregunta ya está en la ficha (p. ej. el nombre, que viene de la precalificación)? */
export const yaEnFicha = (q: PreguntaGuia, ficha: Record<string, string>) => q.campos.length > 0 && q.campos.every((c) => ficha[c]?.trim());

/** Las obligatorias que faltan al terminar: sin respuesta y sin estar en la ficha. El aviso no se responde: basta con haberlo leído. */
export function obligatoriasSinRespuesta(respuestas: Record<string, string>, hecha: (id: string) => boolean, ficha: Record<string, string>): string[] {
  return PREGUNTAS_OBLIGATORIAS.filter((q) => (q.id === "aviso_lectura" ? !hecha(q.id) : !respuestas[q.id]?.trim() && !yaEnFicha(q, ficha))).map((q) => q.id);
}

export const esPreguntaGuia = (id: string) => PREGUNTAS_GUIA.some((q) => q.id === id);

/** Sin tildes ni mayúsculas, y con los signos como espacios: así se compara lo transcrito con las claves. */
export const normalizarHabla = (s: string) =>
  ` ${s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/**
 * Dónde se hizo cada pregunta: la posición (en el texto ORIGINAL) de la primera clave que se oyó. La respuesta es lo
 * que se dice desde ahí hasta la pregunta siguiente (21 dic 2026: Elly tiene que escuchar la respuesta entera, no
 * contestar en cuanto oye la pregunta). Se normaliza letra a letra guardando de dónde salió cada una para poder
 * volver del texto normalizado al original.
 */
export function posicionesPreguntas(transcripcion: string): Map<string, number> {
  let normal = " ";
  const origen = [0];

  for (let i = 0; i < transcripcion.length; i++) {
    const limpio = transcripcion[i]
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ");

    for (const letra of limpio) {
      if (letra === " " && normal.endsWith(" ")) continue;
      normal += letra;
      origen.push(i);
    }
  }
  if (!normal.endsWith(" ")) {
    normal += " ";
    origen.push(transcripcion.length);
  }

  const posiciones = new Map<string, number>();

  for (const q of PREGUNTAS_GUIA) {
    const donde: number[] = [];

    for (const clave of q.claves) {
      const buscada = normalizarHabla(clave);

      for (let j = normal.indexOf(buscada); j >= 0; j = normal.indexOf(buscada, j + 1)) donde.push(j);
    }
    if (donde.length === 0) continue;
    const frases = donde.sort((a, b) => a - b).map((j) => inicioDeFrase(transcripcion, origen[j]));

    // Preguntada manda sobre mencionada: «mis dos hermanos» en una respuesta no es la pregunta de los hermanos.
    posiciones.set(q.id, frases.find((en) => esPregunta(transcripcion, en)) ?? frases[0]);
  }

  return posiciones;
}

/**
 * La clave suele caer a mitad de la pregunta («¿Tienes celular?»): se retrocede hasta donde empieza la frase, si la
 * transcripción trae signos cerca, para que el tramo anterior no se quede con medio enunciado de la siguiente.
 */
function inicioDeFrase(texto: string, en: number): number {
  for (let i = en - 1; i >= Math.max(0, en - 60); i--) {
    if (texto[i] === "¿") return i;
    if (".?!\n".includes(texto[i])) return i + 1;
  }

  return en;
}

/** ¿La frase que empieza ahí es una pregunta? Sin signos (el dictado de Chrome no los pone) no se puede saber: se da por buena. */
export function esPregunta(texto: string, en: number): boolean {
  if (!/[¿?]/.test(texto)) return true;
  // La respuesta puede venir sin punto y pegada a la pregunta siguiente: el «¿» también la termina.
  return /^\s*(¿|[^.?!\n¿]*\?)/.test(texto.slice(en));
}

/** Las preguntas cuyas claves ya aparecen en lo transcrito. */
export function preguntasDetectadas(transcripcion: string): Set<string> {
  return new Set(posicionesPreguntas(transcripcion).keys());
}

/** Lo dicho después de una pregunta: lo que se le manda a Elly para escribir su respuesta. */
export type TramoRespuesta = { id: string; texto: string };

/** Lo más que se le manda a Elly de una entrevista (vive aquí porque el cliente arma el texto de cierre). */
export const MAXIMO_TRANSCRIPCION = 60_000;

/** Máximo por respuesta: una respuesta de entrevista larga se resume, no se copia entera. */
export const MAXIMO_RESPUESTA = 1500;

/** Lo que se le dice a Elly de una respuesta que el entrevistador borró: sin esto la volvería a sacar de lo transcrito. */
export const RESPUESTA_BORRADA = "El entrevistador borró lo anotado: deja este dato vacío.";

/**
 * Lo que se manda a Elly al cerrar: el acta con las respuestas que el reclutador corroboró y, después, la
 * transcripción. El acta va PRIMERO porque el servidor recorta lo que pase de `maximo` por el final: en una
 * entrevista larga se pierde la cola de lo transcrito, nunca lo que revisó una persona. Queda así en el historial.
 */
export function textoParaCerrar(respuestas: Record<string, string>, transcripcion: string, maximo: number): string {
  const lineas = PREGUNTAS_GUIA.filter((q) => respuestas[q.id]?.trim()).map(
    (q) => `- ${q.texto}\n  Respuesta: ${respuestas[q.id].trim().slice(0, MAXIMO_RESPUESTA)}`,
  );

  if (lineas.length === 0) return transcripcion;
  const acta = `=== Respuestas corroboradas por el entrevistador ===\n${lineas.join("\n")}\n\n=== Transcripción ===\n`;

  return acta + transcripcion.slice(0, Math.max(0, maximo - acta.length));
}

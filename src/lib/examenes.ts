/**
 * Exámenes: tipos de pregunta, su clave y la calificación. Todo puro (sin base ni sesión) para que el
 * servidor califique y el constructor del docente valide con las mismas reglas, y para probarlo sin base
 * (`scripts/probar-examenes.ts`). El estudiante nunca recibe `clave`: `paraEstudiante` la quita.
 */

export const TIPOS_PREGUNTA = [
  "verdadero_falso",
  "seleccion_unica",
  "seleccion_multiple",
  "respuesta_escrita",
  "completar",
  "llenar_frase",
  "ejercicio",
  "archivo",
] as const;
export type TipoPregunta = (typeof TIPOS_PREGUNTA)[number];

export function esTipoPregunta(v: unknown): v is TipoPregunta {
  return typeof v === "string" && (TIPOS_PREGUNTA as readonly string[]).includes(v);
}

export const NAVEGACIONES = ["libre", "secuencial"] as const;
export type Navegacion = (typeof NAVEGACIONES)[number];
/** «una» pregunta por pantalla, «varias» (`porPagina`) o «todas» en una página; «todas» solo con navegación libre. */
export const PRESENTACIONES = ["una", "varias", "todas"] as const;
export type Presentacion = (typeof PRESENTACIONES)[number];
export const MINIMO_POR_PAGINA = 2;
export const MAXIMO_POR_PAGINA = 20;
export const POR_PAGINA_INICIAL = 5;

export const esPorPagina = (n: number) => Number.isInteger(n) && n >= MINIMO_POR_PAGINA && n <= MAXIMO_POR_PAGINA;

/** Cuántas preguntas caben en cada pantalla. */
export function tamanoDePagina(presentacion: Presentacion, porPagina: number | null, total: number): number {
  if (presentacion === "todas") return Math.max(1, total);
  return presentacion === "varias" ? Math.max(1, porPagina ?? 1) : 1;
}

/**
 * La primera pregunta de la pantalla donde está `posicion`. En «solo hacia adelante» marca hasta dónde se puede
 * volver: se avanza por pantalla, así que dentro de la misma se contesta en cualquier orden.
 */
export function inicioDePagina(posicion: number, tamano: number): number {
  return Math.max(0, Math.floor(posicion / tamano) * tamano);
}
export const REVISIONES = ["nunca", "al_entregar", "al_cerrar"] as const;
export type Revision = (typeof REVISIONES)[number];
export const CUENTA_INTENTO = ["mejor", "ultimo"] as const;
export type CuentaIntento = (typeof CUENTA_INTENTO)[number];

export const MAXIMO_PREGUNTAS = 100;
export const MAXIMO_OPCIONES = 10;
export const MAXIMO_INTENTOS = 10;

export type Opcion = { id: string; texto: string };

/** Lo que ve el estudiante de cada tipo. */
export type DatosPregunta = {
  opciones?: Opcion[];
  /** llenar_frase: los trozos de texto entre huecos (huecos = partes.length - 1). */
  partes?: string[];
  /** archivo: grupos de formato aceptados (`GRUPOS_FORMATO` de tareas-entrega). */
  formatos?: string[];
};

/** La respuesta correcta. Solo en el servidor. */
export type ClavePregunta = {
  valor?: boolean;
  correctas?: string[];
  aceptadas?: string[];
  huecos?: string[][];
  numero?: number;
  tolerancia?: number;
  /** respuesta_escrita: lo que el docente espera, para calificar a mano y mostrarlo en la revisión. */
  modelo?: string;
};

export type Pregunta = {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  puntos: number;
  datos: DatosPregunta;
  clave: ClavePregunta;
  explicacion: string | null;
};

export type PreguntaEstudiante = Omit<Pregunta, "clave" | "explicacion">;

/** La respuesta del estudiante, según el tipo. */
export type Respuesta = {
  valor?: boolean;
  elegidas?: string[];
  texto?: string;
  huecos?: string[];
  numero?: number;
};

export type Resultado = {
  /** null = lo califica el docente a mano. */
  puntos: number | null;
  correcta: boolean | null;
};

export function paraEstudiante(p: Pregunta): PreguntaEstudiante {
  return { id: p.id, tipo: p.tipo, enunciado: p.enunciado, puntos: p.puntos, datos: p.datos };
}

/**
 * El examen como lo vería un estudiante, para la vista previa del docente. Pasa por `paraEstudiante`, igual que
 * el de verdad, y no crea ningún intento.
 */
export function intentoDeVistaPrevia(
  examen: { id: string; titulo: string; preguntas: Pregunta[] },
  vista: { navegacion: Navegacion; presentacion: Presentacion; porPagina: number | null; barajarPreguntas: boolean; barajarOpciones: boolean },
) {
  const preguntas = examen.preguntas.map(paraEstudiante).map((p) =>
    vista.barajarOpciones && p.datos.opciones ? { ...p, datos: { ...p.datos, opciones: barajar(p.datos.opciones, `vista:${p.id}`) } } : p,
  );
  return {
    id: "vista-previa",
    asignacionId: examen.id,
    titulo: examen.titulo,
    numero: 1,
    // Sin reloj: la vista previa no se acaba sola.
    venceEn: null,
    ahora: "",
    navegacion: vista.navegacion,
    presentacion: vista.presentacion,
    porPagina: vista.porPagina,
    posicionMinima: 0,
    preguntas: vista.barajarPreguntas ? barajar(preguntas, "vista") : preguntas,
    respuestas: {},
    formatosArchivo: ["pdf", "jpg", "png"],
    limiteMb: 10,
  };
}

/** Las preguntas que el sistema no puede calificar solo. */
export function esManual(p: Pick<Pregunta, "tipo" | "clave">): boolean {
  if (p.tipo === "archivo" || p.tipo === "respuesta_escrita") return true;
  if (p.tipo === "ejercicio") return typeof p.clave.numero !== "number";
  return false;
}

/**
 * Para comparar lo escrito: sin mayúsculas, sin tildes, sin espacios de más ni punto final. Un estudiante
 * que escribe «Duarte.» en vez de «duarte» sabe la respuesta; quien quiera exactitud usa selección.
 */
export function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;:!?¡¿]+$/u, "")
    .trim();
}

function coincide(texto: string | undefined, aceptadas: string[] | undefined): boolean {
  if (!texto || !aceptadas?.length) return false;
  const t = normalizarTexto(texto);
  return t.length > 0 && aceptadas.some((a) => normalizarTexto(a) === t);
}

const redondear = (n: number) => Math.round(n * 100) / 100;

export function calificar(p: Pregunta, r: Respuesta | null | undefined): Resultado {
  if (esManual(p)) return { puntos: null, correcta: null };
  const nada = { puntos: 0, correcta: false };
  if (!r) return nada;

  switch (p.tipo) {
    case "verdadero_falso": {
      const ok = typeof r.valor === "boolean" && r.valor === p.clave.valor;
      return { puntos: ok ? p.puntos : 0, correcta: ok };
    }
    case "seleccion_unica": {
      const elegida = r.elegidas?.[0];
      const ok = r.elegidas?.length === 1 && !!elegida && (p.clave.correctas ?? []).includes(elegida);
      return { puntos: ok ? p.puntos : 0, correcta: ok };
    }
    case "seleccion_multiple": {
      // Crédito parcial: cada correcta marcada suma y cada incorrecta resta, sin bajar de 0. Así marcar todas
      // no regala puntos.
      const correctas = new Set(p.clave.correctas ?? []);
      if (correctas.size === 0) return nada;
      const elegidas = new Set(r.elegidas ?? []);
      let aciertos = 0;
      let errores = 0;
      for (const e of elegidas) (correctas.has(e) ? aciertos++ : errores++);
      const fraccion = Math.max(0, (aciertos - errores) / correctas.size);
      return { puntos: redondear(p.puntos * fraccion), correcta: aciertos === correctas.size && errores === 0 };
    }
    case "completar": {
      const ok = coincide(r.texto, p.clave.aceptadas);
      return { puntos: ok ? p.puntos : 0, correcta: ok };
    }
    case "llenar_frase": {
      // Cada hueco vale su parte: quien acierta 2 de 3 saca 2/3.
      const huecos = p.clave.huecos ?? [];
      if (huecos.length === 0) return nada;
      const bien = huecos.filter((aceptadas, i) => coincide(r.huecos?.[i], aceptadas)).length;
      return { puntos: redondear((p.puntos * bien) / huecos.length), correcta: bien === huecos.length };
    }
    case "ejercicio": {
      const esperado = p.clave.numero as number;
      const tolerancia = Math.abs(p.clave.tolerancia ?? 0);
      const dado = typeof r.numero === "number" ? r.numero : numeroDeTexto(r.texto);
      const ok = dado !== null && Math.abs(dado - esperado) <= tolerancia + 1e-9;
      return { puntos: ok ? p.puntos : 0, correcta: ok };
    }
    default:
      return { puntos: null, correcta: null };
  }
}

export type EstadoDeRespuesta = "pendiente" | "correcta" | "parcial" | "incorrecta";

/** Cómo quedó una pregunta. Va aparte de los puntos para poder decirlo aunque la nota esté oculta. */
export function estadoDeRespuesta(puntos: number | null, maximo: number, correcta: boolean | null): EstadoDeRespuesta {
  if (puntos === null) return "pendiente";
  if (correcta || puntos >= maximo) return "correcta";
  return puntos > 0 ? "parcial" : "incorrecta";
}

/** «3,5» y «3.5» son lo mismo para quien escribe en un teléfono en español. */
export function numeroDeTexto(s: string | undefined): number | null {
  if (!s) return null;
  const limpio = s.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^[-+]?\d+(\.\d+)?$/.test(limpio)) return null;
  return Number(limpio);
}

/**
 * El docente escribe la frase con las respuestas entre corchetes: «La capital es [Santo Domingo|SD].»
 * Cada `[...]` es un hueco y `|` separa las respuestas que valen.
 */
export function parsearFrase(texto: string): { partes: string[]; huecos: string[][] } | null {
  const partes: string[] = [];
  const huecos: string[][] = [];
  const re = /\[([^\]]+)\]/g;
  let desde = 0;
  for (const m of texto.matchAll(re)) {
    partes.push(texto.slice(desde, m.index));
    const aceptadas = m[1].split("|").map((a) => a.trim()).filter(Boolean);
    if (aceptadas.length === 0) return null;
    huecos.push(aceptadas);
    desde = (m.index ?? 0) + m[0].length;
  }
  partes.push(texto.slice(desde));
  return huecos.length > 0 ? { partes, huecos } : null;
}

/** Lo contrario de `parsearFrase`, para editar una pregunta ya guardada. */
export function fraseConHuecos(partes: string[], huecos: string[][]): string {
  return partes.map((p, i) => (i < huecos.length ? `${p}[${huecos[i].join("|")}]` : p)).join("");
}

export type ErrorPregunta =
  | "enunciado"
  | "puntos"
  | "opciones"
  | "sin_correcta"
  | "una_correcta"
  | "sin_aceptadas"
  | "sin_huecos"
  | "numero";

/** Lo que el constructor y el servidor exigen antes de guardar. */
export function validarPregunta(p: Omit<Pregunta, "id">): ErrorPregunta | null {
  if (!p.enunciado.trim()) return "enunciado";
  if (!(p.puntos > 0 && p.puntos <= 1000)) return "puntos";
  switch (p.tipo) {
    case "verdadero_falso":
      return typeof p.clave.valor === "boolean" ? null : "sin_correcta";
    case "seleccion_unica":
    case "seleccion_multiple": {
      const opciones = p.datos.opciones ?? [];
      if (opciones.length < 2 || opciones.length > MAXIMO_OPCIONES || opciones.some((o) => !o.texto.trim())) {
        return "opciones";
      }
      const ids = new Set(opciones.map((o) => o.id));
      const correctas = (p.clave.correctas ?? []).filter((c) => ids.has(c));
      if (correctas.length === 0) return "sin_correcta";
      if (p.tipo === "seleccion_unica" && correctas.length !== 1) return "una_correcta";
      return null;
    }
    case "completar":
      return (p.clave.aceptadas ?? []).some((a) => a.trim()) ? null : "sin_aceptadas";
    case "llenar_frase":
      return (p.clave.huecos?.length ?? 0) > 0 && (p.datos.partes?.length ?? 0) === (p.clave.huecos?.length ?? 0) + 1
        ? null
        : "sin_huecos";
    case "ejercicio":
      if (p.clave.numero === undefined) return null;
      return Number.isFinite(p.clave.numero) && Number.isFinite(p.clave.tolerancia ?? 0) ? null : "numero";
    case "archivo":
    case "respuesta_escrita":
      return null;
  }
}

export type IntentoNota = { numero: number; puntos: number | null; puntosPosibles: number | null; entregado: boolean };

/** El intento que cuenta para la nota: el mejor o el último entregado. */
export function intentoQueCuenta(intentos: IntentoNota[], cuenta: CuentaIntento): IntentoNota | null {
  const entregados = intentos.filter((i) => i.entregado && i.puntos !== null);
  if (entregados.length === 0) return null;
  if (cuenta === "ultimo") return entregados.reduce((a, b) => (b.numero > a.numero ? b : a));
  return entregados.reduce((a, b) => ((b.puntos ?? 0) > (a.puntos ?? 0) ? b : a));
}

/** De puntos del examen a la escala de la tarea (`asignacion.puntaje_maximo`). */
export function escalarNota(puntos: number, posibles: number, puntajeMaximo: number): number {
  if (!(posibles > 0)) return 0;
  return redondear(Math.min(puntajeMaximo, (puntos / posibles) * puntajeMaximo));
}

/** Si el estudiante puede ver la revisión de un intento entregado. */
export function puedeVerRevision(revision: Revision, cierraEn: Date | null, ahora: Date): boolean {
  if (revision === "nunca") return false;
  if (revision === "al_entregar") return true;
  return cierraEn !== null && ahora >= cierraEn;
}

/** Barajado determinista: el mismo intento ve siempre el mismo orden aunque recargue. */
export function barajar<T>(lista: readonly T[], semilla: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < semilla.length; i++) h = Math.imul(h ^ semilla.charCodeAt(i), 16777619);
  const azar = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

/** Los ajustes que viajan en una plantilla: todo menos las fechas, que son de cada clase. */
export type ConfigPlantilla = {
  duracionMin: number | null;
  intentosMax: number;
  cuentaIntento: CuentaIntento;
  navegacion: Navegacion;
  presentacion: Presentacion;
  porPagina: number | null;
  revision: Revision;
  mostrarRespuestas: boolean;
  mostrarNota: boolean;
  barajarPreguntas: boolean;
  barajarOpciones: boolean;
};

const de = <T extends string>(lista: readonly T[], v: unknown, defecto: T): T =>
  typeof v === "string" && (lista as readonly string[]).includes(v) ? (v as T) : defecto;

/**
 * Lee los ajustes guardados en una plantilla (jsonb) sin confiar en su forma: lo que falte o no valga toma
 * el valor por defecto. «Al cerrar» pasa a «al entregar», porque la plantilla no trae fecha de cierre.
 */
export function configDePlantilla(v: unknown): ConfigPlantilla {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const duracion = Number(o.duracionMin);
  const intentos = Number(o.intentosMax);
  const navegacion = de(NAVEGACIONES, o.navegacion, "libre");
  const revision = de(REVISIONES, o.revision, "al_entregar");
  const porPagina = esPorPagina(Number(o.porPagina)) ? Number(o.porPagina) : null;
  const pedida = de(PRESENTACIONES, o.presentacion, "una");
  const imposible = (pedida === "todas" && navegacion === "secuencial") || (pedida === "varias" && porPagina === null);
  return {
    duracionMin: Number.isInteger(duracion) && duracion >= 1 && duracion <= 600 ? duracion : null,
    intentosMax: Number.isInteger(intentos) && intentos >= 1 && intentos <= MAXIMO_INTENTOS ? intentos : 1,
    cuentaIntento: de(CUENTA_INTENTO, o.cuentaIntento, "mejor"),
    navegacion,
    presentacion: imposible ? "una" : pedida,
    porPagina,
    revision: revision === "al_cerrar" ? "al_entregar" : revision,
    mostrarRespuestas: o.mostrarRespuestas !== false,
    mostrarNota: o.mostrarNota !== false,
    barajarPreguntas: o.barajarPreguntas === true,
    barajarOpciones: o.barajarOpciones === true,
  };
}

/** Una pregunta guardada en una plantilla: la misma que la del examen, sin id. */
export type PreguntaPlantilla = Omit<Pregunta, "id">;

/** Lee las preguntas de una plantilla y descarta las que no pasarían `validarPregunta`. */
export function preguntasDePlantilla(v: unknown): PreguntaPlantilla[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, MAXIMO_PREGUNTAS)
    .map((x): PreguntaPlantilla | null => {
      if (!x || typeof x !== "object") return null;
      const o = x as Record<string, unknown>;
      if (!esTipoPregunta(o.tipo)) return null;
      const p: PreguntaPlantilla = {
        tipo: o.tipo,
        enunciado: String(o.enunciado ?? "").slice(0, 5000),
        puntos: Number(o.puntos),
        datos: (o.datos && typeof o.datos === "object" ? o.datos : {}) as DatosPregunta,
        clave: (o.clave && typeof o.clave === "object" ? o.clave : {}) as ClavePregunta,
        explicacion: typeof o.explicacion === "string" ? o.explicacion.slice(0, 2000) : null,
      };
      return validarPregunta(p) ? null : p;
    })
    .filter((p): p is PreguntaPlantilla => p !== null);
}

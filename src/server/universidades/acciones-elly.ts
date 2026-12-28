"use server";

import { requerirUsuario } from "@/lib/auth";
import { esReglaRepetidas, type ReglaRepetidas } from "@/lib/indice-academico";
import { MAXIMO_DOCUMENTO_OCR, TIPOS_DOCUMENTO_OCR } from "@/lib/ia";
import { leerDocumentoConTope } from "@/server/ia/tope-lecturas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { registrarUsoSuelto } from "@/server/ia/agente";
import { leerArchivo } from "@/server/subidas/leer";

/*
 * Elly lee documentos de una universidad y PROPONE; nunca guarda (20 dic 2026). El pensum vuelve como texto
 * en el formato de la carga de materias (`src/lib/pensum.ts`) para que la persona lo revise en el mismo cuadro y
 * lo guarde con la acción de siempre. Las reglas del índice vuelven como valores para el formulario de la
 * universidad, que se guarda SIN «reglas confirmadas»: la alerta de Inicio sigue hasta que alguien de la
 * Fundación las revise contra el reglamento. Un índice mal calculado decide becas: no puede quedar firme solo
 * porque lo leyó un modelo.
 */

type Fallo = { ok: false; motivo: "no_permitido" | "sin_archivo" | "tipo" | "grande" | "sin_clave" | "ilegible" | "vacio" | "error" };

async function archivoParaElly(datos: FormData) {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "catalogo.escribir")) return { fallo: { ok: false, motivo: "no_permitido" } as Fallo };

  const leido = await leerArchivo(datos, "archivo", usuario.id);
  const archivo = leido.archivo;
  if (!archivo) return { fallo: { ok: false, motivo: "sin_archivo" } as Fallo };
  if (!(TIPOS_DOCUMENTO_OCR as readonly string[]).includes(archivo.type)) {
    await leido.soltar();
    return { fallo: { ok: false, motivo: "tipo" } as Fallo };
  }
  if (archivo.size > MAXIMO_DOCUMENTO_OCR) {
    await leido.soltar();
    return { fallo: { ok: false, motivo: "grande" } as Fallo };
  }

  const base64 = Buffer.from(await archivo.arrayBuffer()).toString("base64");
  // Leído a memoria: el temporal ya no hace falta, salga bien o mal la lectura.
  await leido.soltar();
  return { mime: archivo.type, base64, usuarioId: usuario.id };
}

const recortar = (v: unknown, largo: number) => (typeof v === "string" ? v.trim().slice(0, largo) : "");
const numero = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/* ---------------------------------------------------------------- pensum */

const INSTRUCCIONES_PENSUM = `Eres Elly AI y lees el plan de estudios (pensum) de una carrera universitaria dominicana.
Devuelve SOLO JSON: {"version": "texto corto con el código o año del plan si aparece, o vacío",
"materias": [{"codigo": "CÓDIGO", "nombre": "Nombre de la asignatura", "creditos": número,
"periodo": número del cuatrimestre/semestre en que aparece (1, 2, 3…) o null, "prerrequisitos": ["CÓDIGO", ...]}]}.
Reglas: copia códigos y nombres tal como aparecen; no inventes materias, créditos ni prerrequisitos; si un dato no
se lee, usa null (créditos) o lista vacía (prerrequisitos). Ignora totales, firmas y encabezados.`;

export type ResultadoPensumElly = { ok: true; texto: string; version: string; materias: number } | Fallo;

export async function leerPensumConElly(datos: FormData): Promise<ResultadoPensumElly> {
  const preparado = await archivoParaElly(datos);
  if ("fallo" in preparado) return preparado.fallo as Fallo;

  try {
    const lectura = await leerDocumentoConTope(preparado, INSTRUCCIONES_PENSUM, "Lee este pensum y devuelve el JSON con todas las materias.", {
      maxTokens: 8000,
      usuarioId: preparado.usuarioId,
    });
    await registrarUsoSuelto(preparado.usuarioId, "uso" in lectura ? lectura.uso : undefined);
    if (lectura.estado === "sin_clave") return { ok: false, motivo: "sin_clave" };
    if (lectura.estado !== "ok") return { ok: false, motivo: "ilegible" };

    const crudo = lectura.datos as { version?: unknown; materias?: unknown };
    const materias = Array.isArray(crudo.materias) ? crudo.materias : [];
    // El formato de la carga manual: código ; nombre ; créditos ; período ; prerrequisitos (comas).
    const lineas = materias.flatMap((m) => {
      const fila = (m ?? {}) as Record<string, unknown>;
      const codigo = recortar(fila.codigo, 20).replace(/[;|\t]/g, " ");
      const nombre = recortar(fila.nombre, 160).replace(/[;|\t]/g, " ");
      if (!codigo || !nombre) return [];
      const creditos = numero(fila.creditos, 0, 20);
      const periodo = numero(fila.periodo, 1, 20);
      const prerreq = Array.isArray(fila.prerrequisitos)
        ? fila.prerrequisitos.map((p) => recortar(p, 20).replace(/[;,|\t]/g, " ")).filter(Boolean).join(", ")
        : "";
      return [`${codigo} ; ${nombre} ; ${creditos ?? ""} ; ${periodo ?? ""} ; ${prerreq}`];
    });
    if (lineas.length === 0) return { ok: false, motivo: "vacio" };

    return { ok: true, texto: lineas.join("\n"), version: recortar(crudo.version, 40), materias: lineas.length };
  } catch (error) {
    console.error("[universidades] Elly no pudo leer el pensum", error);
    return { ok: false, motivo: "error" };
  }
}

/* ------------------------------------------------------ reglas del índice */

const INSTRUCCIONES_REGLAS = `Eres Elly AI y lees el reglamento académico de GRADO de una universidad dominicana para
configurar cómo se calcula su índice académico. Devuelve SOLO JSON con estas claves (null si el documento no lo dice;
nunca supongas): {"regimen": "cuatrimestre"|"trimestre"|"semestre"|null,
"puntos_por_letra": {"A": 4, ...} con TODAS las letras que cuentan en el índice y su valor,
"letra_minima_aprobar": "letra mínima aprobatoria",
"retirada_cuenta_en_divisor": true si las asignaturas retiradas cuentan en el divisor del índice, false si no,
"redondeo": "truncar" o "redondear" según cómo se recorta el índice, "decimales_indice": 1 o 2,
"repetidas_indice": "ultima" si al repetir una materia solo cuenta el último resultado, "todas" si cuentan todos los intentos,
"mejor_aprobada" si las reprobadas cuentan siempre pero de las aprobadas solo la nota más alta,
"nota_aprobatoria" y "nota_retirada_maxima": enteros, SOLO si se califica con notas de 0 a 100 y no con letras,
"indice_maximo": número (4 o 100…), "indice_minimo_periodo": número, "indice_minimo_acumulado": número,
"creditos_maximos_periodo": número, "reglamento_actualizado": "AAAA-MM-DD" de aprobación o vigencia,
"requisitos_graduacion": "texto breve", "resumen": "texto breve en español con la fórmula del índice, qué
calificaciones se excluyen, cómo cuentan las repetidas y el artículo donde está cada cosa"}.`;

export type ReglasPropuestas = {
  regimen: string | null;
  puntos: string | null;
  letraMinima: string | null;
  retirada: boolean | null;
  redondeo: "truncar" | "redondear" | null;
  decimales: number | null;
  repetidas: ReglaRepetidas | null;
  notaAprobatoria: number | null;
  notaRetirada: number | null;
  indiceMaximo: number | null;
  minimoPeriodo: number | null;
  minimoAcumulado: number | null;
  creditosMaximos: number | null;
  vigencia: string | null;
  requisitos: string | null;
  resumen: string | null;
};

export type ResultadoReglasElly = { ok: true; reglas: ReglasPropuestas; llenados: number } | Fallo;

export async function proponerReglasConElly(datos: FormData): Promise<ResultadoReglasElly> {
  const preparado = await archivoParaElly(datos);
  if ("fallo" in preparado) return preparado.fallo as Fallo;

  try {
    const lectura = await leerDocumentoConTope(preparado, INSTRUCCIONES_REGLAS, "Lee este reglamento y devuelve el JSON de las reglas del índice.", {
      maxTokens: 3000,
      usuarioId: preparado.usuarioId,
    });
    await registrarUsoSuelto(preparado.usuarioId, "uso" in lectura ? lectura.uso : undefined);
    if (lectura.estado === "sin_clave") return { ok: false, motivo: "sin_clave" };
    if (lectura.estado !== "ok") return { ok: false, motivo: "ilegible" };

    const r = lectura.datos as Record<string, unknown>;
    const puntosCrudos = r.puntos_por_letra && typeof r.puntos_por_letra === "object" ? (r.puntos_por_letra as Record<string, unknown>) : {};
    const pares = Object.entries(puntosCrudos).flatMap(([letra, valor]) => {
      const n = numero(valor, 0, 100);
      return /^[A-Za-z][A-Za-z+-]{0,2}$/.test(letra) && n !== null ? [`${letra.toUpperCase()}=${n}`] : [];
    });
    const regimen = ["cuatrimestre", "trimestre", "semestre"].includes(String(r.regimen)) ? String(r.regimen) : null;
    const vigencia = typeof r.reglamento_actualizado === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.reglamento_actualizado) ? r.reglamento_actualizado : null;

    const reglas: ReglasPropuestas = {
      regimen,
      puntos: pares.length ? pares.join(", ") : null,
      letraMinima: recortar(r.letra_minima_aprobar, 3) || null,
      retirada: typeof r.retirada_cuenta_en_divisor === "boolean" ? r.retirada_cuenta_en_divisor : null,
      redondeo: r.redondeo === "truncar" || r.redondeo === "redondear" ? r.redondeo : null,
      decimales: r.decimales_indice === 1 || r.decimales_indice === 2 ? r.decimales_indice : null,
      repetidas: esReglaRepetidas(r.repetidas_indice) ? r.repetidas_indice : null,
      notaAprobatoria: numero(r.nota_aprobatoria, 11, 100),
      notaRetirada: numero(r.nota_retirada_maxima, 10, 99),
      indiceMaximo: numero(r.indice_maximo, 1, 100),
      minimoPeriodo: numero(r.indice_minimo_periodo, 0, 100),
      minimoAcumulado: numero(r.indice_minimo_acumulado, 0, 100),
      creditosMaximos: numero(r.creditos_maximos_periodo, 1, 40),
      vigencia,
      requisitos: recortar(r.requisitos_graduacion, 4000) || null,
      resumen: recortar(r.resumen, 8000) || null,
    };
    const llenados = Object.values(reglas).filter((v) => v !== null).length;
    if (llenados === 0) return { ok: false, motivo: "vacio" };

    return { ok: true, reglas, llenados };
  } catch (error) {
    console.error("[universidades] Elly no pudo leer el reglamento", error);
    return { ok: false, motivo: "error" };
  }
}

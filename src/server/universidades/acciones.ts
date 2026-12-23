"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import { esReglaRepetidas, leerPuntosPorLetra } from "@/lib/indice-academico";
import { leerListaDePensum } from "@/lib/pensum";
import { usuarioTienePermiso } from "@/lib/rbac";
import { subirAvatar } from "@/lib/supabase/almacen";
import { leerArchivo } from "@/server/subidas/leer";

/**
 * Escrituras del catálogo universidad → carrera → pénsum → materias.
 *
 * El catálogo es de la institución, así que escribir exige `catalogo.escribir`
 * (admin y owner). Vincular a un estudiante con el catálogo es edición de
 * su expediente: `expedientes.escribir`. Nada se borra: una universidad o
 * carrera con estudiantes colgando se desactiva, y las FK son RESTRICT para que
 * ni un SQL a mano se lleve un pénsum por delante.
 */

export type EstadoCatalogo = {
  estado:
    | "inicial"
    | "ok"
    | "no_permitido"
    | "no_encontrado"
    | "dato_invalido"
    | "duplicado"
    | "logo_invalido"
    | "logo_grande"
    | "error";
  /** Materias cargadas / líneas rechazadas, para la carga por lista. */
  cargadas?: number;
  rechazadas?: number[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REGIMENES = ["cuatrimestre", "trimestre", "semestre"];

const texto = (d: FormData, k: string, max: number) => String(d.get(k) ?? "").trim().slice(0, max);

async function conPermiso(permiso: "catalogo.escribir" | "expedientes.escribir") {
  const usuario = await requerirUsuario();

  return usuarioTienePermiso(usuario, permiso) ? usuario : null;
}

const MAXIMO_LOGO = 1024 * 1024;

/**
 * El tipo que declara el navegador no basta: se mira la firma del archivo. Solo
 * PNG, JPEG y WebP; SVG queda fuera a propósito porque puede llevar scripts.
 */
function extensionDeLogo(bytes: Uint8Array): "png" | "jpg" | "webp" | null {
  const es = (...firma: number[]) => firma.every((b, i) => bytes[i] === b);

  if (es(0x89, 0x50, 0x4e, 0x47)) return "png";
  if (es(0xff, 0xd8, 0xff)) return "jpg";
  if (es(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "webp";

  return null;
}

/** Los códigos de error únicos de Postgres se dicen como «duplicado». */
function esDuplicado(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";
}

function refrescar() {
  revalidatePath("/[locale]/academico/universidades", "layout");
  revalidatePath("/[locale]/estudiantes/expedientes/[id]", "page");
}

/** Número con hasta 2 decimales en [0, 99,99]; vacío es `null` (sin definir) y lo ilegible, `"invalido"`. */
function numeroOpcional(d: FormData, campo: string, max: number): number | null | "invalido" {
  const t = texto(d, campo, max).replace(",", ".");

  if (t === "") return null;

  const n = Number(t);

  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : "invalido";
}

export async function guardarUniversidad(_p: EstadoCatalogo, d: FormData): Promise<EstadoCatalogo> {
  const usuario = await conPermiso("catalogo.escribir");

  if (!usuario) return { estado: "no_permitido" };

  const id = texto(d, "id", 40);
  const siglas = texto(d, "siglas", 20).toUpperCase();
  const nombre = texto(d, "nombre", 160);
  const regimen = texto(d, "regimen", 20);
  const activa = d.get("activa") !== "no";
  // Reglas de calificación de ESTA universidad (cada una tiene las suyas).
  const puntos = leerPuntosPorLetra(texto(d, "puntos", 200));
  const letraMinima = texto(d, "letra_minima", 3).toUpperCase();
  const retirada = d.get("retirada") !== "no";
  const redondeo = texto(d, "redondeo", 12) === "redondear" ? "redondear" : "truncar";
  const decimales = d.get("decimales") === "1" ? 1 : 2;
  const repetidas = [d.get("repetidas")].find(esReglaRepetidas) ?? "ultima";
  // Cortes de la escala de 0 a 100. El 10 de abajo es el que separa las dos escalas (`esEscalaNumerica`).
  const notaAprobatoria = Number(texto(d, "nota_aprobatoria", 3) || 70);
  const notaRetirada = Number(texto(d, "nota_retirada", 3) || 30);
  const confirmadas = d.get("confirmadas") === "si";
  // Escala y umbrales de alerta: vacío = sin definir (se usa el umbral global).
  // Hasta 100: la UASD mide el índice de 0 a 100 (Res. 2003-084), no de 0 a 4.
  const indiceMaximo = numeroOpcional(d, "indice_maximo", 100);
  const minimoPeriodo = numeroOpcional(d, "minimo_periodo", 100);
  const minimoAcumulado = numeroOpcional(d, "minimo_acumulado", 100);
  // Reglamento: tope de créditos (vacío = el general), requisitos y resumen que lee Elly.
  const creditosTexto = texto(d, "creditos_maximos", 3);
  const creditosMaximos = creditosTexto === "" ? null : Number(creditosTexto);
  const requisitos = texto(d, "requisitos_graduacion", 4000) || null;
  const resumen = texto(d, "reglamento_resumen", 8000) || null;
  const vigenteDesde = texto(d, "reglamento_actualizado", 10) || null;

  if (
    !Number.isInteger(notaAprobatoria) || !Number.isInteger(notaRetirada) || notaRetirada < 10 || notaAprobatoria <= notaRetirada || notaAprobatoria > 100 ||
    (creditosMaximos !== null && !(Number.isInteger(creditosMaximos) && creditosMaximos >= 1 && creditosMaximos <= 60)) ||
    (vigenteDesde !== null && !/^\d{4}-\d{2}-\d{2}$/.test(vigenteDesde))
  ) {
    return { estado: "dato_invalido" };
  }

  if (!siglas || !nombre || !REGIMENES.includes(regimen) || (id && !UUID.test(id)) || !puntos || !(letraMinima in puntos) || indiceMaximo === "invalido" || minimoPeriodo === "invalido" || minimoAcumulado === "invalido" || (typeof indiceMaximo === "number" && ((typeof minimoPeriodo === "number" && minimoPeriodo > indiceMaximo) || (typeof minimoAcumulado === "number" && minimoAcumulado > indiceMaximo)))) {
    return { estado: "dato_invalido" };
  }

  // El logo se valida ANTES de escribir nada: un logo malo no debe dejar la
  // universidad creada a medias.
  // Subida directa (`CampoArchivo`) o `File` de los de antes: `leerArchivo` acepta los dos.
  const leido = await leerArchivo(d, "logo", usuario.id);
  const archivo = leido.archivo;
  let logo: { bytes: Uint8Array; extension: "png" | "jpg" | "webp"; tipo: string } | null = null;

  if (leido.invalido) return { estado: "error" };
  if (archivo) {
    if (archivo.size > MAXIMO_LOGO) return { estado: "logo_grande" };

    const bytes = new Uint8Array(await archivo.arrayBuffer());
    const extension = extensionDeLogo(bytes);

    if (!extension) return { estado: "logo_invalido" };
    logo = { bytes, extension, tipo: extension === "jpg" ? "image/jpeg" : `image/${extension}` };
  }
  const quitarLogo = d.get("quitar_logo") === "si";

  try {
    const fila = id
      ? await consultarUna<{ id: string }>(
          `UPDATE universidad SET siglas = $2, nombre = $3, regimen = $4, activa = $5,
                  puntos_por_letra = $6::jsonb, letra_minima_aprobar = $7,
                  retirada_cuenta_en_divisor = $8, redondeo_indice = $9, reglas_confirmadas = $10,
                  indice_maximo = $11, indice_minimo_periodo = $12, indice_minimo_acumulado = $13,
                  creditos_maximos_periodo = $14, requisitos_graduacion = $15, reglamento_resumen = $16,
                  reglamento_actualizado = $17::date, decimales_indice = $18, repetidas_indice = $19,
                  nota_aprobatoria = $20, nota_retirada_maxima = $21
            WHERE id = $1 RETURNING id`,
          [id, siglas, nombre, regimen, activa, JSON.stringify(puntos), letraMinima, retirada, redondeo, confirmadas, indiceMaximo, minimoPeriodo, minimoAcumulado, creditosMaximos, requisitos, resumen, vigenteDesde, decimales, repetidas, notaAprobatoria, notaRetirada],
        )
      : await consultarUna<{ id: string }>(
          `INSERT INTO universidad (siglas, nombre, regimen, activa, puntos_por_letra, letra_minima_aprobar,
                                   retirada_cuenta_en_divisor, redondeo_indice, reglas_confirmadas,
                                   indice_maximo, indice_minimo_periodo, indice_minimo_acumulado,
                                   creditos_maximos_periodo, requisitos_graduacion, reglamento_resumen, reglamento_actualizado,
                                   decimales_indice, repetidas_indice, nota_aprobatoria, nota_retirada_maxima)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::date, $17, $18, $19, $20) RETURNING id`,
          [siglas, nombre, regimen, activa, JSON.stringify(puntos), letraMinima, retirada, redondeo, confirmadas, indiceMaximo, minimoPeriodo, minimoAcumulado, creditosMaximos, requisitos, resumen, vigenteDesde, decimales, repetidas, notaAprobatoria, notaRetirada],
        );

    if (!fila) return { estado: "no_encontrado" };

    if (logo) {
      const ruta = `universidades/${fila.id}.${logo.extension}`;
      const subida = await subirAvatar(ruta, new File([logo.bytes as BlobPart], `${fila.id}.${logo.extension}`, { type: logo.tipo }));

      // La universidad ya está guardada; si la subida falla se avisa, y el logo se
      // puede reintentar editándola.
      if (!subida.ok) return { estado: "error" };
      // `?v=` para que el navegador no enseñe el logo anterior desde su caché.
      await consultarUna(`UPDATE universidad SET logo_ruta = $2 WHERE id = $1 RETURNING id`, [fila.id, `${ruta}?v=${Date.now()}`]);
    } else if (quitarLogo && id) {
      await consultarUna(`UPDATE universidad SET logo_ruta = NULL WHERE id = $1 RETURNING id`, [id]);
    }

    await registrar({
      usuarioId: usuario.id,
      accion: id ? "universidad.editada" : "universidad.creada",
      entidad: "universidad",
      entidadId: fila.id,
      datos: { siglas, regimen, activa, puntos, letraMinima, retirada, redondeo, decimales, repetidas, notaAprobatoria, notaRetirada, indiceMaximo, minimoPeriodo, minimoAcumulado, confirmadas, creditosMaximos, vigenteDesde, logo: logo ? "subido" : quitarLogo ? "quitado" : "igual" },
    });
  } catch (error) {
    if (esDuplicado(error)) return { estado: "duplicado" };
    console.error("[universidades] no se pudo guardar la universidad", error);

    return { estado: "error" };
  }

  refrescar();

  await leido.soltar();
  return { estado: "ok" };
}

export async function guardarCarrera(_p: EstadoCatalogo, d: FormData): Promise<EstadoCatalogo> {
  const usuario = await conPermiso("catalogo.escribir");

  if (!usuario) return { estado: "no_permitido" };

  const id = texto(d, "id", 40);
  const universidadId = texto(d, "universidad", 40);
  const nombre = texto(d, "nombre", 160);
  const activa = d.get("activa") !== "no";

  if (!nombre || (id && !UUID.test(id)) || (!id && !UUID.test(universidadId))) return { estado: "dato_invalido" };

  try {
    const fila = id
      ? await consultarUna<{ id: string }>(`UPDATE carrera SET nombre = $2, activa = $3 WHERE id = $1 RETURNING id`, [id, nombre, activa])
      : await consultarUna<{ id: string }>(
          `INSERT INTO carrera (universidad_id, nombre, activa) VALUES ($1, $2, $3) RETURNING id`,
          [universidadId, nombre, activa],
        );

    if (!fila) return { estado: "no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: id ? "carrera.editada" : "carrera.creada",
      entidad: "carrera",
      entidadId: fila.id,
      datos: { nombre, activa },
    });
  } catch (error) {
    if (esDuplicado(error)) return { estado: "duplicado" };
    // FK a universidad inexistente.
    if ((error as { code?: string }).code === "23503") return { estado: "no_encontrado" };
    console.error("[universidades] no se pudo guardar la carrera", error);

    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

export async function guardarPensum(_p: EstadoCatalogo, d: FormData): Promise<EstadoCatalogo> {
  const usuario = await conPermiso("catalogo.escribir");

  if (!usuario) return { estado: "no_permitido" };

  const id = texto(d, "id", 40);
  const carreraId = texto(d, "carrera", 40);
  const version = texto(d, "version", 40);
  const vigente = d.get("vigente") !== "no";

  if (!version || (id && !UUID.test(id)) || (!id && !UUID.test(carreraId))) return { estado: "dato_invalido" };

  try {
    const fila = id
      ? await consultarUna<{ id: string }>(`UPDATE pensum SET version = $2, vigente = $3 WHERE id = $1 RETURNING id`, [id, version, vigente])
      : await consultarUna<{ id: string }>(
          `INSERT INTO pensum (carrera_id, version, vigente) VALUES ($1, $2, $3) RETURNING id`,
          [carreraId, version, vigente],
        );

    if (!fila) return { estado: "no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: id ? "pensum.editado" : "pensum.creado",
      entidad: "pensum",
      entidadId: fila.id,
      datos: { version, vigente },
    });
  } catch (error) {
    if (esDuplicado(error)) return { estado: "duplicado" };
    if ((error as { code?: string }).code === "23503") return { estado: "no_encontrado" };
    console.error("[universidades] no se pudo guardar el pénsum", error);

    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok" };
}

/**
 * Carga una lista pegada de materias en un pénsum. Si el código ya existe se
 * actualiza (así se corrige un crédito pegando de nuevo la lista). Todo en una
 * transacción: o entra la lista legible completa o no entra nada.
 */
export async function cargarMateriasPensum(_p: EstadoCatalogo, d: FormData): Promise<EstadoCatalogo> {
  const usuario = await conPermiso("catalogo.escribir");

  if (!usuario) return { estado: "no_permitido" };

  const pensumId = texto(d, "pensum", 40);
  const lista = String(d.get("lista") ?? "").slice(0, 60_000);

  if (!UUID.test(pensumId)) return { estado: "no_encontrado" };

  const { materias, rechazadas } = leerListaDePensum(lista);

  if (materias.length === 0) return { estado: "dato_invalido", rechazadas };

  try {
    const existe = await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query(`SELECT 1 FROM pensum WHERE id = $1`, [pensumId]);

      if (rows.length === 0) return false;

      for (const m of materias) {
        await cliente.query(
          `INSERT INTO pensum_materia (pensum_id, codigo, nombre, creditos, periodo_sugerido, prerrequisitos)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (pensum_id, codigo)
           DO UPDATE SET nombre = EXCLUDED.nombre, creditos = EXCLUDED.creditos,
                         periodo_sugerido = EXCLUDED.periodo_sugerido, prerrequisitos = EXCLUDED.prerrequisitos`,
          [pensumId, m.codigo, m.nombre, m.creditos, m.periodoSugerido, m.prerrequisitos],
        );
      }

      return true;
    });

    if (!existe) return { estado: "no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: "pensum.materias_cargadas",
      entidad: "pensum",
      entidadId: pensumId,
      datos: { cargadas: materias.length, rechazadas: rechazadas.length },
    });
  } catch (error) {
    console.error("[universidades] no se pudieron cargar las materias", error);

    return { estado: "error" };
  }

  refrescar();

  return { estado: "ok", cargadas: materias.length, rechazadas };
}

export async function quitarMateriaPensum(_p: EstadoCatalogo, d: FormData): Promise<EstadoCatalogo> {
  const usuario = await conPermiso("catalogo.escribir");

  if (!usuario) return { estado: "no_permitido" };

  const id = texto(d, "id", 40);

  if (!UUID.test(id)) return { estado: "no_encontrado" };

  const fila = await consultarUna<{ pensum_id: string }>(`DELETE FROM pensum_materia WHERE id = $1 RETURNING pensum_id`, [id]);

  if (!fila) return { estado: "no_encontrado" };

  await registrar({ usuarioId: usuario.id, accion: "pensum.materia_quitada", entidad: "pensum", entidadId: fila.pensum_id, datos: { materia: id } });
  refrescar();

  return { estado: "ok" };
}

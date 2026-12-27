"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario, type UsuarioSesion } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { HORA_VALIDA } from "@/lib/habitudes-horario";
import { usuarioTienePermiso } from "@/lib/rbac";
import { borrarDocumento, MAXIMO_MATERIAL, subirMaterial } from "@/lib/supabase/almacen";
import { liceosAsignadosA } from "@/server/habitudes/horario";
import { leerArchivos } from "@/server/subidas/leer";
import { guardarBloqueEnBase, registrarClaseEnBase, type CodigoHorario } from "@/server/habitudes/horario-nucleo";
import { avisar } from "@/server/compartidos/avisar";

/**
 * Acciones del horario de clases de Habitudes. El profesor (`habitudes.evidencias.subir`)
 * maneja SOLO sus filas; la dirección (`habitudes.supervisar`) maneja las de cualquiera y los
 * períodos que valen para todos. La propiedad se comprueba aquí contra la base: el id que
 * manda el formulario no basta.
 *
 * Devuelven un `codigo` que la pantalla traduce (`habitudes.horario.errores.*`).
 */

export type CodigoAccionHorario =
  | CodigoHorario
  | "sin_permiso"
  | "invalido"
  | "no_asignado"
  | "fotos_tipo"
  | "fotos_tamano"
  | "fotos_subida";

export type EstadoHorario = { estado: "inicial" } | { estado: "ok" } | { estado: "error"; codigo: CodigoAccionHorario };

export type ResultadoClase =
  | { ok: true; en_liceo: boolean | null; distancia_m: number | null }
  | { ok: false; codigo: CodigoAccionHorario };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const TIPOS_FOTO = ["image/jpeg", "image/png"];
const MAXIMO_FOTOS = 8;

const esDirector = (u: UsuarioSesion) => usuarioTienePermiso(u, "habitudes.supervisar");
const esProfesor = (u: UsuarioSesion) => usuarioTienePermiso(u, "habitudes.evidencias.subir");
const texto = (d: FormData, campo: string) => String(d.get(campo) ?? "").trim();

function refrescar() {
  revalidatePath("/habitudes/evidencias");
  revalidatePath("/habitudes/hoy");
}

/**
 * Para quién se escribe: el profesor siempre para sí mismo; la dirección para quien diga el
 * formulario. Devuelve `null` si alguien sin dirección intenta escribir el horario de otro.
 */
function profesorObjetivo(u: UsuarioSesion, pedido: string): string | null {
  if (!pedido || pedido === u.id) return u.id;

  return esDirector(u) && UUID.test(pedido) ? pedido : null;
}

/** Crea o edita un bloque del horario semanal. */
export async function guardarBloqueHorarioAction(_previo: EstadoHorario, datos: FormData): Promise<EstadoHorario> {
  const usuario = await requerirUsuario();
  if (!esProfesor(usuario) && !esDirector(usuario)) return { estado: "error", codigo: "sin_permiso" };

  const id = texto(datos, "id") || null;
  const liceoId = texto(datos, "liceo_id");
  const dia = Number(texto(datos, "dia_semana"));
  const inicio = texto(datos, "hora_inicio").slice(0, 5);
  const fin = texto(datos, "hora_fin").slice(0, 5);

  if ((id && !UUID.test(id)) || !UUID.test(liceoId) || !Number.isInteger(dia) || dia < 1 || dia > 7) {
    return { estado: "error", codigo: "invalido" };
  }
  if (!HORA_VALIDA.test(inicio) || !HORA_VALIDA.test(fin) || fin <= inicio) return { estado: "error", codigo: "invalido" };

  let profesorId = profesorObjetivo(usuario, texto(datos, "profesor_id"));
  if (id) {
    // Al editar manda el dueño guardado, no el que diga el formulario.
    const fila = await consultarUna<{ profesor_id: string }>(
      `SELECT profesor_id FROM public.habitudes_horario WHERE id = $1 AND activo`,
      [id],
    );
    if (!fila) return { estado: "error", codigo: "no_existe" };
    profesorId = fila.profesor_id === usuario.id || esDirector(usuario) ? fila.profesor_id : null;
  }
  if (!profesorId) return { estado: "error", codigo: "sin_permiso" };

  // Solo en los liceos donde la dirección lo asignó: así «dónde debería estar» coincide con Liceos.
  const asignados = await liceosAsignadosA(profesorId);
  if (!asignados.some((l) => l.id === liceoId)) return { estado: "error", codigo: "no_asignado" };

  const res = await guardarBloqueEnBase({ id, profesorId, liceoId, dia, inicio, fin, creadoPor: usuario.realId });
  if (!res.ok) return { estado: "error", codigo: res.codigo };

  await registrar({
    usuarioId: usuario.realId,
    accion: id ? "habitudes.horario.editado" : "habitudes.horario.creado",
    entidad: "habitudes_horario",
    entidadId: res.id,
    datos: { profesorId, liceoId, dia, inicio, fin },
  });
  await avisar([profesorId], { clave: "horarioHabitudes", valores: { liceo: asignados.find((l) => l.id === liceoId)?.nombre ?? "" }, tipo: "habitudes", enlace: "/inicio", excepto: usuario.id });
  refrescar();

  return { estado: "ok" };
}

/** Quita un bloque. Se desactiva, no se borra: la evidencia de clases pasadas apunta a él. */
export async function quitarBloqueHorarioAction(id: string): Promise<EstadoHorario> {
  const usuario = await requerirUsuario();
  if (!UUID.test(id)) return { estado: "error", codigo: "invalido" };

  const fila = await consultarUna<{ id: string }>(
    `UPDATE public.habitudes_horario SET activo = false
      WHERE id = $1 AND activo AND (profesor_id = $2 OR $3)
     RETURNING id`,
    [id, usuario.id, esDirector(usuario)],
  );
  if (!fila) return { estado: "error", codigo: "no_existe" };

  await registrar({ usuarioId: usuario.realId, accion: "habitudes.horario.quitado", entidad: "habitudes_horario", entidadId: id });
  refrescar();

  return { estado: "ok" };
}

/**
 * Agrega un período sin clases. El profesor, para sí; la dirección, para uno o para todos
 * (`profesor_id = "todos"`), p. ej. el receso entre cuatrimestres.
 */
export async function guardarPeriodoSinClasesAction(_previo: EstadoHorario, datos: FormData): Promise<EstadoHorario> {
  const usuario = await requerirUsuario();
  if (!esProfesor(usuario) && !esDirector(usuario)) return { estado: "error", codigo: "sin_permiso" };

  const desde = texto(datos, "desde");
  const hasta = texto(datos, "hasta") || desde;
  const motivo = texto(datos, "motivo").slice(0, 160) || null;
  if (!FECHA.test(desde) || !FECHA.test(hasta) || hasta < desde) return { estado: "error", codigo: "invalido" };

  const pedido = texto(datos, "profesor_id");
  let profesorId: string | null;
  if (pedido === "todos") {
    if (!esDirector(usuario)) return { estado: "error", codigo: "sin_permiso" };
    profesorId = null;
  } else {
    profesorId = profesorObjetivo(usuario, pedido);
    if (!profesorId) return { estado: "error", codigo: "sin_permiso" };
  }

  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO public.habitudes_periodo_sin_clases (profesor_id, desde, hasta, motivo, creado_por)
     VALUES ($1, $2::date, $3::date, $4, $5) RETURNING id`,
    [profesorId, desde, hasta, motivo, usuario.realId],
  );

  await registrar({
    usuarioId: usuario.realId,
    accion: "habitudes.periodo_sin_clases.creado",
    entidad: "habitudes_periodo_sin_clases",
    entidadId: fila?.id,
    datos: { profesorId, desde, hasta, motivo },
  });
  refrescar();

  return { estado: "ok" };
}

/** Quita un período. Los de todos solo los quita la dirección. */
export async function quitarPeriodoSinClasesAction(id: string): Promise<EstadoHorario> {
  const usuario = await requerirUsuario();
  if (!UUID.test(id)) return { estado: "error", codigo: "invalido" };

  const fila = await consultarUna<{ id: string }>(
    `DELETE FROM public.habitudes_periodo_sin_clases
      WHERE id = $1 AND ((profesor_id IS NOT NULL AND profesor_id = $2) OR $3)
     RETURNING id`,
    [id, usuario.id, esDirector(usuario)],
  );
  if (!fila) return { estado: "error", codigo: "no_existe" };

  await registrar({ usuarioId: usuario.realId, accion: "habitudes.periodo_sin_clases.quitado", entidad: "habitudes_periodo_sin_clases", entidadId: id });
  refrescar();

  return { estado: "ok" };
}

/** Lee una coordenada del formulario; lo que no sea un número dentro del rango del planeta es `null`. */
function coordenada(d: FormData, campo: string, limite: number): number | null {
  const valor = d.get(campo);
  if (valor === null || valor === "") return null;
  const n = Number(valor);

  return Number.isFinite(n) && Math.abs(n) <= limite ? n : null;
}

/**
 * Marca la clase de un bloque de hoy con sus fotos. Solo el propio profesor: la marca dice
 * dónde estaba ÉL, así que la dirección no marca por nadie.
 */
export async function registrarClaseAction(datos: FormData): Promise<ResultadoClase> {
  const usuario = await requerirUsuario();
  if (!esProfesor(usuario)) return { ok: false, codigo: "sin_permiso" };

  const horarioId = texto(datos, "horario_id");
  if (!UUID.test(horarioId)) return { ok: false, codigo: "invalido" };
  const lat = coordenada(datos, "latitud", 90);
  const lng = coordenada(datos, "longitud", 180);
  const posicion = lat !== null && lng !== null ? { lat, lng } : null;

  // Subida directa (`CampoArchivo`) o `File` de los de antes: `leerArchivos` acepta los dos.
  const leidas = await leerArchivos(datos, "fotos", usuario.id);
  if (leidas.invalido) return { ok: false, codigo: "fotos_subida" };
  const fotos = leidas.archivos;
  if (fotos.length === 0) return { ok: false, codigo: "sin_fotos" };
  if (fotos.length > MAXIMO_FOTOS) return { ok: false, codigo: "fotos_tamano" };
  if (fotos.some((f) => !TIPOS_FOTO.includes(f.type))) return { ok: false, codigo: "fotos_tipo" };
  if (fotos.some((f) => f.size > MAXIMO_MATERIAL)) return { ok: false, codigo: "fotos_tamano" };

  const rutas: string[] = [];
  const lote = Date.now();
  for (const [i, foto] of fotos.entries()) {
    const subida = await subirMaterial(
      `habitudes/evidencias/${usuario.id}/clase_${lote}_${i + 1}.${foto.type === "image/png" ? "png" : "jpg"}`,
      foto,
    );
    if (!subida.ok) {
      await Promise.all(rutas.map((r) => borrarDocumento(r)));
      return { ok: false, codigo: "fotos_subida" };
    }
    rutas.push(subida.ruta);
  }

  const estudiantes = Math.min(2000, Number.parseInt(texto(datos, "estudiantes_impactados"), 10) || 0);
  const res = await registrarClaseEnBase({
    profesorId: usuario.id,
    horarioId,
    posicion,
    fotos: rutas,
    estudiantes,
    tema: texto(datos, "tema_impartido").slice(0, 180) || null,
    observaciones: texto(datos, "observaciones").slice(0, 1200) || null,
  });

  if (!res.ok) {
    // Las fotos ya subidas no se quedan huérfanas en el bucket si la marca no entra.
    await Promise.all(rutas.map((r) => borrarDocumento(r)));
    return { ok: false, codigo: res.codigo };
  }

  await registrar({
    usuarioId: usuario.realId,
    accion: "habitudes.clase.marcada",
    entidad: "habitudes_visita_evidencia",
    entidadId: res.id,
    datos: { horarioId, en_liceo: res.en_liceo, distancia_m: res.distancia_m, fotos: rutas.length },
  });
  refrescar();
  revalidatePath("/habitudes");

  await leidas.soltar();
  return { ok: true, en_liceo: res.en_liceo, distancia_m: res.distancia_m };
}

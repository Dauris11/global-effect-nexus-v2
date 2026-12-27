"use server";

import { parametros } from "@/server/parametros/consultas";
import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirBeneficiosBeca, requerirUsuario } from "@/lib/auth";
import { enTransaccion } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { MAXIMO_EXCUSA, MES_SERVICIO, TIPOS_EXCUSA, type TipoExcusa } from "@/lib/servicio-mensual";
import { condicionEnLaFundacion, estudianteDeUsuario } from "@/server/estudiantes/portal";
import { programarDespachoPush } from "@/server/push/despacho";

import { mesEnCurso } from "./evidencias";
import { crearExcusa, decidirExcusa } from "./excusas";
import { proximaReunion, reunionEnFoco } from "./reunion-mensual";
import { claveDia } from "@/lib/fechas";
import { avisar, quienesPueden } from "@/server/compartidos/avisar";

export type EstadoExcusa = { estado: "inicial" | "ok" | "no_permitido" | "invalido" | "ya_existe" | "sin_reunion" | "error" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refrescar() {
  revalidatePath("/[locale]/portal/estudiante/servicio-mensual", "page");
  revalidatePath("/[locale]/operaciones/servicios-mensuales", "page");
  revalidatePath("/[locale]/calendario/reunion-mensual", "page");
  revalidatePath("/[locale]/inicio", "page");
}

function leer(datos: FormData): { tipo: TipoExcusa; motivo: string } | null {
  const tipo = TIPOS_EXCUSA.find((x) => x === datos.get("tipo"));
  const motivo = String(datos.get("motivo") ?? "").trim();

  return tipo && motivo && motivo.length <= MAXIMO_EXCUSA ? { tipo, motivo } : null;
}

/**
 * El estudiante la pide y el mes lo decide la base, no el formulario: el servicio, para el mes en curso; la reunión,
 * para la que le toca (la de diciembre puede ser en enero). La de la reunión cuenta desde que se envía.
 */
export async function pedirExcusa(_previo: EstadoExcusa, datos: FormData): Promise<EstadoExcusa> {
  const usuario = await requerirBeneficiosBeca();
  const estudiante = await estudianteDeUsuario(usuario.id);
  const campos = leer(datos);

  if (!campos || !estudiante.id) return { estado: "invalido" };

  try {
    const mes = campos.tipo === "reunion" ? await mesDeSuReunion(estudiante.id) : await mesEnCurso();

    if (!mes) return { estado: "sin_reunion" };
    const id = await crearExcusa({ ...campos, estudianteId: estudiante.id, mes, autorId: usuario.id, aprobada: false });

    if (!id) return { estado: "ya_existe" };
    await registrar({ usuarioId: usuario.id, accion: "servicio.excusa_pedida", entidad: "excusa_mensual", entidadId: id, datos: { mes, tipo: campos.tipo } });
    // El motivo es personal: en el aviso solo va que hay una por revisar.
    await avisar(await quienesPueden("operaciones.escribir"), { clave: "excusaPedida", valores: { estudiante: usuario.nombre }, tipo: "servicio", enlace: "/operaciones/servicios-mensuales", excepto: usuario.id });
    refrescar();

    return { estado: "ok" };
  } catch (error) {
    console.error("[excusas] no se pudo pedir", error);

    return { estado: "error" };
  }
}

/** La reunión de la que se excusa: la de hoy o la última semana, si no asistió; si no, la próxima. */
async function mesDeSuReunion(estudianteId: string): Promise<string | null> {
  const hoy = claveDia();
  const suya = await reunionEnFoco(hoy);
  const asistio = suya && suya.fecha <= hoy && (await condicionEnLaFundacion(estudianteId, 3)).some((c) => c.mes === suya.mes && c.asistio_reunion);

  return (asistio ? await proximaReunion(hoy) : suya)?.mes ?? null;
}

/** Administración la registra ya aprobada (se lo dijeron en persona o por teléfono). */
export async function registrarExcusa(_previo: EstadoExcusa, datos: FormData): Promise<EstadoExcusa> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "operaciones.escribir")) return { estado: "no_permitido" };

  const estudianteId = String(datos.get("estudiante") ?? "");
  const mes = String(datos.get("mes") ?? "");
  const campos = leer(datos);

  if (!campos || !UUID.test(estudianteId) || !MES_SERVICIO.test(mes)) return { estado: "invalido" };

  try {
    const id = await crearExcusa({ ...campos, estudianteId, mes, autorId: usuario.id, aprobada: true });

    if (!id) return { estado: "ya_existe" };
    await registrar({ usuarioId: usuario.id, accion: "servicio.excusa_registrada", entidad: "excusa_mensual", entidadId: id, datos: { mes, tipo: campos.tipo, estudianteId } });
    refrescar();

    return { estado: "ok" };
  } catch (error) {
    console.error("[excusas] no se pudo registrar", error);

    return { estado: "error" };
  }
}

export async function resolverExcusa(id: string, decision: "aprobada" | "rechazada", respuesta: string): Promise<EstadoExcusa> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "operaciones.escribir")) return { estado: "no_permitido" };

  const limpia = respuesta.trim().slice(0, MAXIMO_EXCUSA) || null;

  // El estudiante tiene que saber por qué no se la aceptaron.
  if (!UUID.test(id) || !["aprobada", "rechazada"].includes(decision) || (decision === "rechazada" && !limpia)) return { estado: "invalido" };

  try {
    const r = await decidirExcusa({ id, decision, respuesta: limpia, autorId: usuario.id });

    if (!r) return { estado: "ya_existe" };
    await registrar({ usuarioId: usuario.id, accion: `servicio.excusa_${decision}`, entidad: "excusa_mensual", entidadId: id, datos: { mes: r.mes, estudianteId: r.estudiante_id } });
    programarDespachoPush();
    refrescar();

    return { estado: "ok" };
  } catch (error) {
    console.error("[excusas] no se pudo resolver", error);

    return { estado: "error" };
  }
}

/** Los grupos de varios becados de una vez. Es un dato del expediente, así que pide su permiso. */
export async function guardarGrupos(_previo: EstadoExcusa, datos: FormData): Promise<EstadoExcusa> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "expedientes.escribir")) return { estado: "no_permitido" };

  const cambios: { id: string; grupo: number | null }[] = [];
  // Un grupo posterior al ciclo en curso todavía no existe: casi siempre es un dedazo (100 por 10).
  const actual = Number((await parametros())["becas.grupo_actual"]);

  for (const [clave, valor] of datos.entries()) {
    if (!clave.startsWith("grupo:")) continue;
    const id = clave.slice(6);
    const crudo = String(valor).trim();
    const grupo = crudo === "" ? null : Number(crudo);

    if (!UUID.test(id) || (grupo !== null && !(Number.isInteger(grupo) && grupo > 0 && grupo <= actual))) return { estado: "invalido" };
    cambios.push({ id, grupo });
  }

  try {
    const cambiados = await enTransaccion(async (c) => {
      const { rows } = await c.query<{ id: string }>(
        `UPDATE estudiante e SET grupo = x.grupo FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, grupo smallint)
          WHERE e.id = x.id AND e.grupo IS DISTINCT FROM x.grupo AND e.tipo = 'becado' RETURNING e.id`,
        [JSON.stringify(cambios)],
      );

      return rows.length;
    });

    if (cambiados > 0) await registrar({ usuarioId: usuario.id, accion: "expediente.grupos_asignados", entidad: "estudiante", datos: { cambiados } });
    refrescar();

    return { estado: "ok" };
  } catch (error) {
    console.error("[grupos] no se pudieron guardar", error);

    return { estado: "error" };
  }
}

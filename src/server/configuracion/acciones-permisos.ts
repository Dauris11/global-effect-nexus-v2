"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import { aplicarFuncion } from "@/server/configuracion/funciones";
import { aplicarAsistente } from "@/server/configuracion/asistente-contable";
import { PERMISOS_QUE_NO_TIENE_EL_ASISTENTE, FUNCIONES_POR_PERSONA, puedeDarAPersona, puedeDarFuncion, puedeHacerAsistente, puedeRepartirPermiso, puedeTocarRol, type FuncionPersona, type ModoFuncion } from "@/lib/permisos-edicion";
import { esPermiso, esRol } from "@/lib/rbac";
import { avisar } from "@/server/compartidos/avisar";

export type ResultadoPermiso = { ok: true } | { ok: false; error: "invalido" | "bloqueado" };

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El menú y las pantallas se arman en el layout: hay que invalidarlo entero. */
function refrescarPermisos() {
  revalidatePath("/", "layout");
}

/**
 * Concede o quita un permiso a TODO un rol. Owner, developer y quien tenga `usuarios.administrar`, con los
 * topes de `permisos-edicion.ts`: nunca sobre un rol total (para que nadie, ni un descuido, deje al dueño
 * fuera de su propia configuración), y un admin ni sobre su propio rol ni con un permiso que no tenga.
 */
export async function guardarPermisoRol(datos: {
  rol: string;
  permiso: string;
  concedido: boolean;
}): Promise<ResultadoPermiso> {
  const autor = await requerirPermiso("usuarios.administrar");

  if (!esRol(datos.rol) || !esPermiso(datos.permiso)) {
    return { ok: false, error: "invalido" };
  }
  if (!puedeTocarRol(autor, datos.rol) || !puedeRepartirPermiso(autor, datos.permiso, datos.rol)) {
    return { ok: false, error: "bloqueado" };
  }

  const { rol, permiso, concedido } = datos;

  await enTransaccion(async (cliente) => {
    if (concedido) {
      await cliente.query(
        `INSERT INTO rol_permiso (rol_id, permiso_id)
         SELECT r.id, p.id FROM rol r, permiso p
          WHERE r.nombre = $1 AND p.codigo = $2
         ON CONFLICT DO NOTHING`,
        [rol, permiso],
      );
    } else {
      await cliente.query(
        `DELETE FROM rol_permiso
          WHERE rol_id = (SELECT id FROM rol WHERE nombre = $1)
            AND permiso_id = (SELECT id FROM permiso WHERE codigo = $2)`,
        [rol, permiso],
      );
    }
  });

  await registrar({
    usuarioId: autor.id,
    accion: concedido ? "permiso.rol_concedido" : "permiso.rol_retirado",
    entidad: "rol_permiso",
    datos: { rol, permiso },
  });

  refrescarPermisos();
  return { ok: true };
}

/**
 * Cambio personal sobre lo que trae el rol de una persona. `concedido: null`
 * lo borra y la persona vuelve a lo que diga su rol. Sirve para habilitar una
 * función fuera de lo nativo del rol (un profesor de Habitudes que da una
 * clase de 360) o para retirar una a una sola persona.
 */
export async function guardarExcepcionPermiso(datos: {
  usuarioId: string;
  permiso: string;
  concedido: boolean | null;
  motivo?: string;
}): Promise<ResultadoPermiso> {
  const autor = await requerirPermiso("usuarios.administrar");

  if (!UUID.test(datos.usuarioId) || !esPermiso(datos.permiso)) {
    return { ok: false, error: "invalido" };
  }
  const persona = await consultarUna<{ id: string; rol: string }>(
    `SELECT u.id, r.nombre AS rol FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1`,
    [datos.usuarioId],
  );
  if (!persona || !esRol(persona.rol)) return { ok: false, error: "invalido" };
  if (!puedeDarAPersona(autor, datos.permiso, { id: persona.id, rol: persona.rol })) {
    return { ok: false, error: "bloqueado" };
  }

  const motivo = datos.motivo?.trim().slice(0, 300) || null;

  await enTransaccion(async (cliente) => {
    if (datos.concedido === null) {
      await cliente.query(
        `DELETE FROM usuario_permiso
          WHERE usuario_id = $1
            AND permiso_id = (SELECT id FROM permiso WHERE codigo = $2)`,
        [datos.usuarioId, datos.permiso],
      );
    } else {
      await cliente.query(
        `INSERT INTO usuario_permiso (usuario_id, permiso_id, concedido, motivo, otorgado_por)
         SELECT $1, p.id, $3, $4, $5 FROM permiso p WHERE p.codigo = $2
         ON CONFLICT (usuario_id, permiso_id)
         DO UPDATE SET concedido = EXCLUDED.concedido,
                       motivo = EXCLUDED.motivo,
                       otorgado_por = EXCLUDED.otorgado_por,
                       creado_en = now()`,
        [datos.usuarioId, datos.permiso, datos.concedido, motivo, autor.id],
      );
    }
  });

  await registrar({
    usuarioId: autor.id,
    accion:
      datos.concedido === null
        ? "permiso.excepcion_revertida"
        : "permiso.excepcion_guardada",
    entidad: "usuario_permiso",
    entidadId: datos.usuarioId,
    datos: { permiso: datos.permiso, concedido: datos.concedido, motivo },
  });

  await avisar([datos.usuarioId], { clave: "permisosCambiados", tipo: "cuenta", enlace: "/inicio", excepto: autor.id });
  refrescarPermisos();
  return { ok: true };
}

/** Hace a una persona de contabilidad asistente del contable, o le devuelve lo que da su rol. */
export async function guardarAsistenteContable(usuarioId: string, asistente: boolean): Promise<ResultadoPermiso> {
  const autor = await requerirPermiso("usuarios.administrar");

  if (!UUID.test(usuarioId)) return { ok: false, error: "invalido" };
  const persona = await consultarUna<{ id: string; rol: string }>(
    `SELECT u.id, r.nombre AS rol FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1`,
    [usuarioId],
  );
  if (!persona || !esRol(persona.rol)) return { ok: false, error: "invalido" };
  if (!puedeHacerAsistente(autor, { id: persona.id, rol: persona.rol })) return { ok: false, error: "bloqueado" };

  await aplicarAsistente(usuarioId, asistente, autor.id);

  await registrar({
    usuarioId: autor.id,
    accion: asistente ? "permiso.asistente_contable" : "permiso.asistente_contable_retirado",
    entidad: "usuario_permiso",
    entidadId: usuarioId,
    datos: { permisos: [...PERMISOS_QUE_NO_TIENE_EL_ASISTENTE] },
  });

  await avisar([usuarioId], { clave: "permisosCambiados", tipo: "cuenta", enlace: "/inicio", excepto: autor.id });
  refrescarPermisos();
  return { ok: true };
}

/** Da o quita de una vez una función (clases de 360, profesor de Habitudes, cartas), o deja la cuenta solo con ella. */
export async function guardarFuncionPersona(usuarioId: string, funcion: FuncionPersona, modo: ModoFuncion): Promise<ResultadoPermiso> {
  const autor = await requerirPermiso("usuarios.administrar");

  if (!UUID.test(usuarioId) || !Object.hasOwn(FUNCIONES_POR_PERSONA, funcion) || !["dar", "quitar", "solo"].includes(modo)) return { ok: false, error: "invalido" };
  const persona = await consultarUna<{ id: string; rol: string; permisos: string[] }>(
    `SELECT u.id, r.nombre AS rol,
            ARRAY(SELECT p.codigo FROM rol_permiso rp JOIN permiso p ON p.id = rp.permiso_id WHERE rp.rol_id = u.rol_id) AS permisos
       FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1`,
    [usuarioId],
  );
  if (!persona || !esRol(persona.rol)) return { ok: false, error: "invalido" };
  const delRol = persona.permisos.filter(esPermiso);

  if (!puedeDarFuncion(autor, { id: persona.id, rol: persona.rol }, funcion, modo, delRol)) return { ok: false, error: "bloqueado" };

  await aplicarFuncion(usuarioId, funcion, modo, delRol, autor.id);
  await registrar({
    usuarioId: autor.id,
    accion: modo === "quitar" ? "permiso.funcion_retirada" : "permiso.funcion_dada",
    entidad: "usuario_permiso",
    entidadId: usuarioId,
    datos: { funcion, solo: modo === "solo" },
  });
  await avisar([usuarioId], { clave: "permisosCambiados", tipo: "cuenta", enlace: "/inicio", excepto: autor.id });
  refrescarPermisos();
  return { ok: true };
}

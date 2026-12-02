"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { esRolTotal, ROLES, usuarioTienePermiso } from "@/lib/rbac";

/**
 * Escrituras del tablero de Elly AI: cuotas, precios y configuración de agentes.
 * Precios y agentes siguen siendo exclusivos de `tecnico.ia` (developer); las
 * cuotas por rol o por usuario también las gestiona el `owner` desde el
 * reporte ejecutivo y permisos. Todo queda en `audit_log`.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requerirGestorCuotasIA() {
  const usuario = await requerirUsuario();
  if (
    !esRolTotal(usuario.rol) &&
    !usuarioTienePermiso(usuario, "tecnico.ia") &&
    !usuarioTienePermiso(usuario, "ia.administrar")
  ) {
    return requerirPermiso("tecnico.ia");
  }
  return usuario;
}

export type EstadoIAAdmin = {
  estado: "inicial" | "ok" | "invalido" | "no_encontrado" | "error";
};

const REFRESCAR = "/[locale]/configuracion/ia";

const numero = (valor: FormDataEntryValue | null) => {
  const n = Number(String(valor ?? "").replace(",", "."));

  return Number.isFinite(n) ? n : NaN;
};

const REFRESCAR_CUOTAS = () => {
  revalidatePath("/[locale]/configuracion/ia", "page");
  revalidatePath("/[locale]/configuracion/permisos", "page");
  revalidatePath("/[locale]/reportes/resumen", "page");
};

/** Crea o actualiza una cuota mensual de tokens, por rol o por correo. */
export async function guardarCuota(
  _previo: EstadoIAAdmin,
  datos: FormData,
): Promise<EstadoIAAdmin> {
  const admin = await requerirGestorCuotasIA();

  const alcance = String(datos.get("alcance") ?? "");
  const quien = String(datos.get("quien") ?? "").trim().toLowerCase();
  const tokens = Math.trunc(numero(datos.get("tokens_mes")));
  const aviso = Math.trunc(numero(datos.get("aviso_pct")) || 80);

  if (!(tokens > 0) || aviso < 1 || aviso > 100) return { estado: "invalido" };

  try {
    if (alcance === "rol") {
      if (!(ROLES as readonly string[]).includes(quien)) return { estado: "invalido" };

      await consultarUna(
        `INSERT INTO ai_cuota (rol, tokens_mes, aviso_pct) VALUES ($1, $2, $3)
         ON CONFLICT (rol) WHERE rol IS NOT NULL
         DO UPDATE SET tokens_mes = EXCLUDED.tokens_mes, aviso_pct = EXCLUDED.aviso_pct, anulada_hasta = NULL
         RETURNING id`,
        [quien, tokens, aviso],
      );
    } else if (alcance === "usuario") {
      const persona = await consultarUna<{ id: string }>(
        "SELECT id FROM usuario WHERE lower(email) = $1",
        [quien],
      );

      if (!persona) return { estado: "no_encontrado" };

      await consultarUna(
        `INSERT INTO ai_cuota (usuario_id, tokens_mes, aviso_pct) VALUES ($1, $2, $3)
         ON CONFLICT (usuario_id) WHERE usuario_id IS NOT NULL
         DO UPDATE SET tokens_mes = EXCLUDED.tokens_mes, aviso_pct = EXCLUDED.aviso_pct, anulada_hasta = NULL
         RETURNING id`,
        [persona.id, tokens, aviso],
      );
    } else {
      return { estado: "invalido" };
    }

    await registrar({
      usuarioId: admin.realId,
      accion: "ia.cuota_guardada",
      entidad: "ai_cuota",
      datos: { alcance, quien, tokens, aviso },
    });
  } catch (error) {
    console.error("[ia] no se pudo guardar la cuota", error);

    return { estado: "error" };
  }

  REFRESCAR_CUOTAS();

  return { estado: "ok" };
}

/** Configura o actualiza el límite mensual de tokens para un usuario concreto por su id. */
export async function guardarCuotaUsuario(datos: {
  usuarioId: string;
  tokensMes: number;
  avisoPct?: number;
}): Promise<{ ok: boolean; error?: "invalido" | "no_encontrado" | "error" }> {
  const admin = await requerirGestorCuotasIA();

  const tokens = Math.trunc(Number(datos.tokensMes));
  const aviso = Math.trunc(Number(datos.avisoPct ?? 80));

  if (!UUID.test(datos.usuarioId) || !(tokens > 0) || tokens > 100_000_000 || aviso < 1 || aviso > 100) {
    return { ok: false, error: "invalido" };
  }

  const persona = await consultarUna<{ id: string }>(
    `SELECT id FROM usuario WHERE id = $1`,
    [datos.usuarioId],
  );
  if (!persona) return { ok: false, error: "no_encontrado" };

  try {
    await consultarUna(
      `INSERT INTO ai_cuota (usuario_id, tokens_mes, aviso_pct)
       VALUES ($1, $2, $3)
       ON CONFLICT (usuario_id) WHERE usuario_id IS NOT NULL
       DO UPDATE SET tokens_mes = EXCLUDED.tokens_mes,
                     aviso_pct = EXCLUDED.aviso_pct,
                     anulada_hasta = NULL
       RETURNING id`,
      [datos.usuarioId, tokens, aviso],
    );

    await registrar({
      usuarioId: admin.realId,
      accion: "ia.cuota_usuario_guardada",
      entidad: "ai_cuota",
      entidadId: datos.usuarioId,
      datos: { tokens, aviso },
    });
  } catch (error) {
    console.error("[ia] error al guardar cuota por usuario", error);
    return { ok: false, error: "error" };
  }

  REFRESCAR_CUOTAS();
  return { ok: true };
}

/** Elimina la excepción personal para que el usuario vuelva a heredar la cuota de su rol. */
export async function restablecerCuotaUsuario(usuarioId: string): Promise<{ ok: boolean }> {
  const admin = await requerirGestorCuotasIA();
  if (!UUID.test(usuarioId)) return { ok: false };

  const borrada = await consultarUna<{ id: string }>(
    `DELETE FROM ai_cuota WHERE usuario_id = $1 RETURNING id`,
    [usuarioId],
  ).catch(() => null);

  if (borrada) {
    await registrar({
      usuarioId: admin.realId,
      accion: "ia.cuota_usuario_restablecida",
      entidad: "ai_cuota",
      entidadId: usuarioId,
    });
  }

  REFRESCAR_CUOTAS();
  return { ok: true };
}

/** Levanta el límite de un usuario durante N días desde el tablero del propietario. */
export async function anularCuotaUsuario(datos: {
  usuarioId: string;
  dias?: number;
}): Promise<{ ok: boolean; hasta?: string }> {
  const admin = await requerirGestorCuotasIA();
  if (!UUID.test(datos.usuarioId)) return { ok: false };

  const dias = Math.min(Math.max(Math.trunc(Number(datos.dias ?? 7) || 7), 1), 90);
  const fila = await consultarUna<{ id: string; hasta: string }>(
    `INSERT INTO ai_cuota (usuario_id, tokens_mes, aviso_pct, anulada_hasta, anulada_por)
     SELECT u.id, COALESCE(cr.tokens_mes, 500000), COALESCE(cr.aviso_pct, 80),
            now() + make_interval(days => $2), $3
       FROM usuario u
       JOIN rol r ON r.id = u.rol_id
       LEFT JOIN ai_cuota cr ON cr.rol = r.nombre
      WHERE u.id = $1
     ON CONFLICT (usuario_id) WHERE usuario_id IS NOT NULL
     DO UPDATE SET anulada_hasta = EXCLUDED.anulada_hasta, anulada_por = EXCLUDED.anulada_por
     RETURNING id, anulada_hasta::text AS hasta`,
    [datos.usuarioId, dias, admin.realId],
  ).catch(() => null);

  if (!fila) return { ok: false };

  await registrar({
    usuarioId: admin.realId,
    accion: "ia.cuota_anulada",
    entidad: "ai_cuota",
    entidadId: datos.usuarioId,
    datos: { dias },
  });

  REFRESCAR_CUOTAS();
  return { ok: true, hasta: fila.hasta };
}

/** Actualiza el límite mensual por defecto de todo un rol. */
export async function guardarCuotaRol(datos: {
  rol: string;
  tokensMes: number;
  avisoPct?: number;
}): Promise<{ ok: boolean }> {
  const admin = await requerirGestorCuotasIA();
  const tokens = Math.trunc(Number(datos.tokensMes));
  const aviso = Math.trunc(Number(datos.avisoPct ?? 80));

  if (!(ROLES as readonly string[]).includes(datos.rol) || !(tokens > 0) || aviso < 1 || aviso > 100) {
    return { ok: false };
  }

  await consultarUna(
    `INSERT INTO ai_cuota (rol, tokens_mes, aviso_pct)
     VALUES ($1, $2, $3)
     ON CONFLICT (rol) WHERE rol IS NOT NULL
     DO UPDATE SET tokens_mes = EXCLUDED.tokens_mes, aviso_pct = EXCLUDED.aviso_pct, anulada_hasta = NULL
     RETURNING id`,
    [datos.rol, tokens, aviso],
  );

  await registrar({
    usuarioId: admin.realId,
    accion: "ia.cuota_rol_guardada",
    entidad: "ai_cuota",
    datos: { rol: datos.rol, tokens, aviso },
  });

  REFRESCAR_CUOTAS();
  return { ok: true };
}

/** Levanta el tope de una cuota durante N días (la anulación del administrador). */
export async function anularCuota(datos: FormData): Promise<void> {
  const admin = await requerirGestorCuotasIA();
  const id = String(datos.get("id") ?? "");
  const dias = Math.min(Math.max(Math.trunc(numero(datos.get("dias")) || 7), 1), 90);

  const fila = await consultarUna<{ id: string }>(
    `UPDATE ai_cuota SET anulada_hasta = now() + make_interval(days => $2), anulada_por = $3
      WHERE id = $1 RETURNING id`,
    [id, dias, admin.realId],
  ).catch(() => null);

  if (fila) {
    await registrar({
      usuarioId: admin.realId,
      accion: "ia.cuota_anulada",
      entidad: "ai_cuota",
      entidadId: fila.id,
      datos: { dias },
    });
  }

  REFRESCAR_CUOTAS();
}

export async function eliminarCuota(datos: FormData): Promise<void> {
  const admin = await requerirGestorCuotasIA();
  const id = String(datos.get("id") ?? "");

  const fila = await consultarUna<{ id: string }>(
    "DELETE FROM ai_cuota WHERE id = $1 RETURNING id",
    [id],
  ).catch(() => null);

  if (fila) {
    await registrar({
      usuarioId: admin.realId,
      accion: "ia.cuota_eliminada",
      entidad: "ai_cuota",
      entidadId: fila.id,
    });
  }

  REFRESCAR_CUOTAS();
}

/** Precio por millón de tokens de un modelo. Con él se calcula el costo estimado. */
export async function guardarPrecio(
  _previo: EstadoIAAdmin,
  datos: FormData,
): Promise<EstadoIAAdmin> {
  const admin = await requerirGestorCuotasIA();

  const modelo = String(datos.get("modelo") ?? "").trim().slice(0, 80);
  const entrada = numero(datos.get("entrada"));
  const salida = numero(datos.get("salida"));
  const cache = numero(datos.get("cache") || "0");

  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(modelo) || !(entrada >= 0) || !(salida >= 0) || !(cache >= 0)) {
    return { estado: "invalido" };
  }

  try {
    await consultarUna(
      `INSERT INTO ai_precio_modelo (modelo, usd_entrada_mtok, usd_salida_mtok, usd_cache_lectura_mtok)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (modelo) DO UPDATE
         SET usd_entrada_mtok = EXCLUDED.usd_entrada_mtok,
             usd_salida_mtok = EXCLUDED.usd_salida_mtok,
             usd_cache_lectura_mtok = EXCLUDED.usd_cache_lectura_mtok,
             vigente_desde = (now() AT TIME ZONE 'America/Santo_Domingo')::date, updated_at = now()
       RETURNING modelo`,
      [modelo, entrada, salida, cache],
    );

    await registrar({
      usuarioId: admin.realId,
      accion: "ia.precio_guardado",
      entidad: "ai_precio_modelo",
      datos: { modelo, entrada, salida, cache },
    });
  } catch (error) {
    console.error("[ia] no se pudo guardar el precio", error);

    return { estado: "error" };
  }

  REFRESCAR_CUOTAS();

  return { estado: "ok" };
}

/** Instrucciones, modelo y límites de un agente. */
export async function guardarAgente(
  _previo: EstadoIAAdmin,
  datos: FormData,
): Promise<EstadoIAAdmin> {
  const admin = await requerirGestorCuotasIA();

  const clave = String(datos.get("clave") ?? "");
  const instrucciones = String(datos.get("instrucciones") ?? "").trim().slice(0, 4000);
  const modelo = String(datos.get("modelo") ?? "").trim().slice(0, 80);
  const maximo = Math.trunc(numero(datos.get("max_tokens")));
  const limite = Math.trunc(numero(datos.get("limite_hora")));
  const maxPasosRaw = datos.get("max_pasos_accion");
  const maxPasos = maxPasosRaw ? Math.trunc(numero(maxPasosRaw)) : 8;
  const estiloRaw = String(datos.get("estilo_respuesta") ?? "normal").trim();
  const estilo =
    estiloRaw === "conciso" || estiloRaw === "normal" || estiloRaw === "detallado"
      ? estiloRaw
      : "normal";
  const permiteAcciones = datos.get("permite_acciones") === "on";
  const activo = datos.get("activo") === "on";

  if (modelo && !/^[a-z0-9][a-z0-9._-]*$/i.test(modelo)) return { estado: "invalido" };
  if (!(limite > 0 && limite <= 1000)) return { estado: "invalido" };
  if (!(maxPasos >= 1 && maxPasos <= 20)) return { estado: "invalido" };
  if (Number.isFinite(maximo) && maximo !== 0 && (maximo < 256 || maximo > 16000)) {
    return { estado: "invalido" };
  }

  try {
    const fila = await consultarUna<{ clave: string }>(
      `UPDATE ai_agente
          SET instrucciones = NULLIF($2, ''), modelo = NULLIF($3, ''),
              max_tokens = NULLIF($4, 0), limite_hora = $5, activo = $6,
              permite_acciones = $7, max_pasos_accion = $8, estilo_respuesta = $9,
              updated_by = $10
        WHERE clave = $1 RETURNING clave`,
      [
        clave,
        instrucciones,
        modelo,
        Number.isFinite(maximo) ? maximo : 0,
        limite,
        activo,
        permiteAcciones,
        maxPasos,
        estilo,
        admin.id,
      ],
    );

    if (!fila) return { estado: "no_encontrado" };

    await registrar({
      usuarioId: admin.realId,
      accion: "ia.agente_editado",
      entidad: "ai_agente",
      datos: { clave, modelo: modelo || null, limite, activo, permiteAcciones, maxPasos, estilo },
    });
  } catch (error) {
    console.error("[ia] no se pudo guardar el agente", error);

    return { estado: "error" };
  }

  revalidatePath("/", "layout");
  REFRESCAR_CUOTAS();

  return { estado: "ok" };
}

/** Actualiza el presupuesto mensual de IA en USD (`parametro_institucional`). */
export async function guardarPresupuestoIA(
  _previo: EstadoIAAdmin,
  datos: FormData,
): Promise<EstadoIAAdmin> {
  const admin = await requerirGestorCuotasIA();
  const monto = numero(datos.get("presupuesto_usd"));

  if (!Number.isFinite(monto) || monto < 1 || monto > 10000) {
    return { estado: "invalido" };
  }

  const valor = monto.toFixed(2);

  try {
    await consultarUna(
      `INSERT INTO public.parametro_institucional (clave, valor, actualizado_por, actualizado_en)
       VALUES ('asistente.presupuesto_mensual_usd', $1, $2, now())
       ON CONFLICT (clave) DO UPDATE
         SET valor = EXCLUDED.valor,
             actualizado_por = EXCLUDED.actualizado_por,
             actualizado_en = now()
       RETURNING clave`,
      [valor, admin.realId],
    );

    await registrar({
      usuarioId: admin.realId,
      accion: "ia.presupuesto_guardado",
      entidad: "parametro_institucional",
      datos: { montoUsd: Number(valor) },
    });
  } catch (error) {
    console.error("[ia] no se pudo guardar el presupuesto mensual", error);

    return { estado: "error" };
  }

  REFRESCAR_CUOTAS();

  return { estado: "ok" };
}

import { registrar } from "@/lib/auditoria";
import type { UsuarioSesion } from "@/lib/auth";
import { envolverPlantillaCorreo, origenDelSitio, urlConIdioma } from "@/lib/correos-plantillas";
import { consultar, consultarUna } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { fechaLarga } from "@/lib/fechas";
import { usuarioTieneAlgunPermiso } from "@/lib/rbac";
import { REPORTES_ENVIABLES, type EnvioProgramado, type FormatoEnvio, type FrecuenciaEnvio, type ReporteEnviable } from "@/lib/reportes-envio";
import { EXPORTACIONES } from "@/server/exportar/catalogo";
import { documentoAPdf } from "@/server/exportar/pdf";
import { documentoAXlsx } from "@/server/exportar/xlsx";
import { usuarioSesionDe } from "@/server/prioridades/suplantar";

/** Según la columna `frecuencia`: mañana, el próximo lunes o el próximo día 1, en La Vega. */
const SQL_SIGUIENTE = `CASE frecuencia
  WHEN 'diario' THEN ${SQL_HOY_RD} + 1
  WHEN 'semanal' THEN (date_trunc('week', ${SQL_HOY_RD}) + interval '7 days')::date
  ELSE (date_trunc('month', ${SQL_HOY_RD}) + interval '1 month')::date END`;

const definicion = (reporte: ReporteEnviable) => EXPORTACIONES[`reporte-${reporte}`];

/** La misma puerta que la descarga del documento. */
export async function puedeRecibir(usuario: UsuarioSesion, reporte: ReporteEnviable): Promise<boolean> {
  const d = definicion(reporte);

  return usuarioTieneAlgunPermiso(usuario, [...d.permisos]) || Boolean(await d.puede?.(usuario, new URLSearchParams()));
}

export async function reportesQueRecibe(usuario: UsuarioSesion): Promise<ReporteEnviable[]> {
  const puede = await Promise.all(REPORTES_ENVIABLES.map((r) => puedeRecibir(usuario, r)));

  return REPORTES_ENVIABLES.filter((_, i) => puede[i]);
}

/** Con `usuarioId`, solo los suyos. */
export async function enviosProgramados(usuarioId: string | null): Promise<EnvioProgramado[]> {
  return consultar<EnvioProgramado>(
    `SELECT v.id, v.usuario_id, u.nombre AS persona, v.reporte, v.formato, v.frecuencia, v.proximo::text AS proximo, v.ultimo_en::text AS ultimo_en, v.ultimo_estado
       FROM reporte_envio v JOIN usuario u ON u.id = v.usuario_id
      WHERE $1::uuid IS NULL OR v.usuario_id = $1 ORDER BY u.nombre, v.reporte`,
    [usuarioId],
  );
}

export async function guardarEnvio(d: { usuarioId: string; reporte: ReporteEnviable; formato: FormatoEnvio; frecuencia: FrecuenciaEnvio; autorId: string }): Promise<string> {
  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO reporte_envio (usuario_id, reporte, formato, frecuencia, proximo, creado_por)
     SELECT $1, $2, $3, frecuencia, ${SQL_SIGUIENTE}, $5 FROM (SELECT $4::text AS frecuencia) f
     ON CONFLICT (usuario_id, reporte) DO UPDATE SET formato = EXCLUDED.formato, frecuencia = EXCLUDED.frecuencia, proximo = EXCLUDED.proximo
     RETURNING id`,
    [d.usuarioId, d.reporte, d.formato, d.frecuencia, d.autorId],
  );

  return fila!.id;
}

async function encolar(envio: { usuario_id: string; reporte: ReporteEnviable; formato: FormatoEnvio; clave: string }): Promise<"enviado" | "sin_permiso"> {
  const usuario = await usuarioSesionDe(envio.usuario_id, { soloActivo: true });

  if (!usuario || !(await puedeRecibir(usuario, envio.reporte))) return "sin_permiso";
  const doc = await definicion(envio.reporte).construir(new URLSearchParams(), usuario);

  if (!doc) throw new Error(`el reporte ${envio.reporte} no se pudo armar`);
  const fecha = fechaLarga(new Date().toISOString(), "es");
  const archivo = envio.formato === "pdf" ? await documentoAPdf(doc, fecha) : await documentoAXlsx(doc);
  // Los documentos salen siempre en español; el correo que los lleva también, para no mezclar idiomas.
  const { html, texto } = envolverPlantillaCorreo({
    idioma: "es",
    categoria: "Reportes",
    titulo: doc.titulo,
    saludo: `Hola, ${usuario.nombre}:`,
    parrafos: [`Te adjuntamos el reporte con los datos de hoy, ${fecha}.`],
    boton: { texto: "Cambiar o quitar este envío", url: urlConIdioma("/reportes/envios", "es", origenDelSitio()) },
  });

  await consultar(
    `INSERT INTO correo_cola (destinatario, asunto, cuerpo_html, cuerpo_texto, tipo, clave_idempotencia, adjuntos)
     VALUES ($1, $2, $3, $4, 'reporte', $5, $6::jsonb)`,
    [usuario.email, `${doc.titulo} · ${fecha}`, html, texto, envio.clave, JSON.stringify([{ filename: `${doc.nombreArchivo}.${envio.formato}`, content: Buffer.from(archivo).toString("base64") }])],
  );

  return "enviado";
}

/**
 * Deja en la cola los reportes que tocan hoy. Cada uno se reclama adelantando su fecha ANTES de armarlo: si algo falla
 * no se repite en bucle, vuelve a intentarse mañana. Uno que falla no detiene a los demás.
 */
export async function encolarReportesDeHoy(maximo = 40): Promise<number> {
  let enviados = 0;

  for (let i = 0; i < maximo; i++) {
    const v = await consultarUna<{ id: string; usuario_id: string; reporte: ReporteEnviable; formato: FormatoEnvio; clave: string }>(
      `UPDATE reporte_envio SET proximo = ${SQL_SIGUIENTE}
        WHERE id = (SELECT id FROM reporte_envio WHERE proximo <= ${SQL_HOY_RD} ORDER BY proximo, id LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING id, usuario_id, reporte, formato, 'reporte:' || id || ':' || ${SQL_HOY_RD} AS clave`,
    );

    if (!v) break;
    let estado: "enviado" | "sin_permiso" | "error" = "error";

    try {
      estado = await encolar(v);
      if (estado === "enviado") enviados++;
    } catch (error) {
      console.error(`[reportes] no se pudo preparar ${v.reporte}`, error);
    }
    await consultar(
      `UPDATE reporte_envio SET ultimo_en = now(), ultimo_estado = $2, proximo = CASE WHEN $2 = 'error' THEN ${SQL_HOY_RD} + 1 ELSE proximo END WHERE id = $1`,
      [v.id, estado],
    );
    await registrar({ usuarioId: v.usuario_id, accion: `reporte.envio_${estado}`, entidad: "reporte_envio", entidadId: v.id, datos: { reporte: v.reporte, formato: v.formato } });
  }

  return enviados;
}

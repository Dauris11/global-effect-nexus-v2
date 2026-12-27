import type { PoolClient } from "pg";
import { getTranslations } from "next-intl/server";

import { envolverPlantillaCorreo, urlConIdioma, type IdiomaCorreo } from "@/lib/correos-plantillas";
import { enlaceSeguro } from "@/lib/enlaces-llamada";
import { fechaLarga } from "@/lib/fechas";
import type { ModalidadReunion, PlataformaReunion, RepeticionReunion } from "@/lib/reuniones";

import { tokenDeEnlace } from "./invitados";

/** Qué se le dice al convocado. */
export type AvisoReunion =
  | { clase: "convocada"; serie?: { total: number; repeticion: RepeticionReunion; hasta: string } }
  | { clase: "cancelada"; motivo: string; siguientes: boolean }
  /** Cambió de día o de hora: la fecha que se dice es la que ya quedó guardada. */
  | { clase: "reprogramada" }
  | { clase: "en_vivo" };

type DatosReunion = {
  titulo: string;
  modalidad: ModalidadReunion;
  plataforma: PlataformaReunion | null;
  lugar_o_enlace: string | null;
  agenda: string | null;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  organizador: string;
};

type Convocado = {
  /** `null`: estudiante sin cuenta en el portal. */
  usuario_id: string | null;
  nombre: string;
  email: string | null;
  idioma: string | null;
  lee: boolean;
};

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Avisa a los convocados de una reunión, salvo a quien actúa.
 *
 * Con cuenta: una notificación, y de ella salen la campana, el teléfono y el CORREO (trigger
 * `fn_encolar_correo_notificacion`). Sin cuenta: la mayoría de los estudiantes aún no la tiene y por la campana no se
 * enteraban, así que su correo se encola aquí, con el enlace de invitado si la reunión es en la sala del portal.
 *
 * Va dentro de la transacción de quien llama: una reunión sin su aviso es una reunión a la que nadie llega.
 */
export async function avisarConvocados(cliente: PoolClient, reunionId: string, excepto: string, aviso: AvisoReunion): Promise<void> {
  const { rows } = await cliente.query<DatosReunion>(
    `SELECT r.titulo, r.modalidad, r.plataforma, r.lugar_o_enlace, r.agenda, to_char(r.fecha, 'YYYY-MM-DD') AS fecha,
            to_char(r.hora_inicio, 'HH24:MI') AS hora_inicio, to_char(r.hora_fin, 'HH24:MI') AS hora_fin, u.nombre AS organizador
       FROM reunion r JOIN usuario u ON u.id = r.organizador_usuario_id
      WHERE r.id = $1`,
    [reunionId],
  );
  const reunion = rows[0];

  if (!reunion) return;
  const { rows: convocados } = await cliente.query<Convocado>(
    `SELECT DISTINCT u.id AS usuario_id, coalesce(u.nombre, e.nombre) AS nombre, coalesce(u.email::text, e.email::text) AS email, u.idioma,
            EXISTS (SELECT 1 FROM rol_permiso x JOIN permiso p ON p.id = x.permiso_id
                     WHERE x.rol_id = u.rol_id AND p.codigo = 'reuniones.leer') AS lee
       FROM reunion_participante rp
       LEFT JOIN estudiante e ON e.id = rp.estudiante_id
       LEFT JOIN usuario u ON u.id = coalesce(rp.usuario_id, e.usuario_id)
      WHERE rp.reunion_id = $1
        AND CASE WHEN u.id IS NULL THEN e.id IS NOT NULL ELSE u.activo AND u.id <> $2 END`,
    [reunionId, excepto],
  );

  if (convocados.length === 0) return;
  const enSala = reunion.plataforma === "nativa" && aviso.clase !== "cancelada";
  const serie = aviso.clase === "convocada" ? aviso.serie : undefined;
  // El enlace de invitado solo se crea si alguien lo necesita: mientras no existe, no hay nada que se pueda filtrar.
  const token = enSala && convocados.some((c) => !c.usuario_id) ? await tokenDeEnlace(reunionId, cliente) : null;

  for (const c of convocados) {
    const idioma: IdiomaCorreo = c.idioma === "en" ? "en" : "es";
    const t = await getTranslations({ locale: idioma, namespace: "avisosReunion" });
    const titulo = t(`titulo.${aviso.clase}`, { titulo: reunion.titulo });
    const externo = enlaceSeguro(reunion.lugar_o_enlace);
    const lineas = [
      t(`intro.${aviso.clase}`, { organizador: reunion.organizador }),
      t("cuando", { fecha: fechaLarga(reunion.fecha, idioma), inicio: reunion.hora_inicio, fin: reunion.hora_fin }),
    ];

    if (serie) lineas.push(t("serie", { total: serie.total, repeticion: t(`repeticion.${serie.repeticion}`), hasta: fechaLarga(serie.hasta, idioma) }));
    if (aviso.clase === "cancelada") {
      if (aviso.siguientes) lineas.push(t("siguientes"));
      if (aviso.motivo) lineas.push(t("motivo", { motivo: aviso.motivo }));
    } else {
      const lugar = reunion.plataforma === "nativa" ? t("salaPortal") : reunion.lugar_o_enlace;

      lineas.push([t(`modalidad.${reunion.modalidad}`), lugar].filter(Boolean).join(" · "));
      if (reunion.agenda) lineas.push(t("agenda", { agenda: reunion.agenda.slice(0, 1000) }));
    }

    if (c.usuario_id) {
      // La sala la abre cualquier convocado; en una serie cada fecha tiene la suya, así que se va a la lista. Quien no
      // puede leer reuniones cae en el calendario, que es de todos.
      const enlace = enSala && !serie ? `/calendario/reuniones/sala/${reunionId}` : c.lee ? "/calendario/reuniones" : "/calendario";

      await cliente.query("INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace) VALUES ($1, $2, $3, 'reunion', $4)", [
        c.usuario_id,
        titulo,
        lineas.join("\n"),
        enlace,
      ]);
      continue;
    }

    const email = c.email?.trim().toLowerCase() ?? "";

    if (!CORREO_VALIDO.test(email)) continue;
    // `__APP_URL__` y `__LOGO_URL__` los resuelve la cola al enviar, como en los correos del trigger.
    const destino = aviso.clase === "cancelada" ? null : token ? urlConIdioma(`/reunion/${token}`, idioma, "__APP_URL__") : externo;
    const { html, texto } = envolverPlantillaCorreo({
      idioma,
      logoUrl: "__LOGO_URL__",
      categoria: t("categoria"),
      titulo,
      saludo: t("saludo", { nombre: c.nombre }),
      parrafos: lineas,
      ...(destino ? { boton: { texto: t(serie ? "entrarPrimera" : "entrar"), url: destino }, enlaceAlterno: destino } : {}),
    });

    await cliente.query("INSERT INTO correo_cola (destinatario, asunto, cuerpo_html, cuerpo_texto, tipo) VALUES ($1, $2, $3, $4, 'reunion')", [
      email,
      `[${t("categoria")}] ${titulo}`,
      html,
      texto,
    ]);
  }
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { SalaNativa } from "@/components/reuniones/sala-nativa";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { MAXIMO_SALA_NATIVA } from "@/lib/reuniones";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "salaNativa" });

  return { title: t("titulo") };
}

/**
 * Servidores para atravesar la red. STUN (gratis, de Google) basta en casa y en la mayoría de oficinas; detrás del
 * NAT de los datos móviles hace falta un TURN, que se configura con `TURN_URL`, `TURN_USUARIO` y `TURN_CLAVE`. La
 * clave solo llega a quien ya pasó la puerta de esta página.
 */
function servidoresIce(): RTCIceServer[] {
  const servidores: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  const url = process.env.TURN_URL;

  if (url) {
    servidores.push({
      urls: url.split(",").map((u) => u.trim()).filter(Boolean),
      username: process.env.TURN_USUARIO,
      credential: process.env.TURN_CLAVE,
    });
  }

  return servidores;
}

/**
 * Sala nativa de una reunión (0213). La puerta es la MISMA regla que el canal de Realtime (`puede_entrar_sala`):
 * organizador o convocado, también el estudiante por su cuenta. No se exige `reuniones.leer` porque el estudiante
 * convocado puede no tenerlo.
 */
export default async function PaginaSalaNativa({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requerirUsuario();
  const { id } = await params;

  if (!UUID.test(id)) notFound();

  const reunion = await consultarUna<{ id: string; titulo: string; fecha: string; hora_inicio: string; hora_fin: string }>(
    `SELECT r.id, r.titulo, to_char(r.fecha, 'YYYY-MM-DD') AS fecha,
            to_char(r.hora_inicio, 'HH24:MI') AS hora_inicio, to_char(r.hora_fin, 'HH24:MI') AS hora_fin
       FROM reunion r
      WHERE r.id = $1
        AND r.plataforma = 'nativa'
        AND r.estado <> 'cancelada'
        AND (
          r.organizador_usuario_id = $2
          OR EXISTS (
            SELECT 1 FROM reunion_participante rp
              LEFT JOIN estudiante e ON e.id = rp.estudiante_id
             WHERE rp.reunion_id = r.id AND coalesce(rp.usuario_id, e.usuario_id) = $2
          )
        )`,
    [id, usuario.id],
  );

  if (!reunion) notFound();

  const mensajes = await mensajesCliente(["salaNativa"]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <SalaNativa
        reunionId={reunion.id}
        titulo={reunion.titulo}
        horario={`${reunion.fecha} · ${reunion.hora_inicio}–${reunion.hora_fin}`}
        yo={{ id: usuario.id, nombre: usuario.nombre }}
        servidoresIce={servidoresIce()}
        maximo={MAXIMO_SALA_NATIVA}
      />
    </NextIntlClientProvider>
  );
}

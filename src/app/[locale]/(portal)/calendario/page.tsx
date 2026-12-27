import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { Calendario } from "@/components/calendario/calendario";
import { PageHeader } from "@/components/app/page-header";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { esVistaCalendario } from "@/lib/calendario";
import { claveDia, claveMes } from "@/lib/fechas";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import { ConfigurarReunion } from "@/components/bienestar/configurar-reunion";
import { mesesDeReunion } from "@/server/bienestar/reunion-mensual";
import { entradasDelCalendario } from "@/server/calendario/entradas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "calendar" });

  return { title: t("title") };
}

/**
 * Calendario interno: mes, semana, día y lista, con buscador, filtros y
 * arrastrar para mover.
 *
 * La página es de servidor y solo hace tres cosas: comprobar quién mira, traer
 * el mes y decidir qué puede tocar. Todo lo demás —las cuatro vistas, los
 * filtros, el arrastre— vive en `Calendario`, que es cliente porque nada de
 * eso se puede hacer sin JavaScript.
 *
 * Quién ve qué lo decide la CONSULTA, no el componente: los eventos son de todo
 * el equipo, las tareas solo las asignadas a quien mira, y las citas con
 * administración solo para quien las atiende (`solicitudes.gestionar`). Y `editable` se calcula aquí, en el
 * servidor, para que el componente no tenga que conocer el modelo de permisos;
 * las acciones lo vuelven a comprobar antes de escribir.
 */
export default async function PaginaCalendario({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ mes?: string; vista?: string }>;
}) {
  const { locale } = await params;
  const { mes: mesPedido, vista: vistaPedida } = await searchParams;

  const usuario = await requerirUsuario();

  // Un mes con formato raro en la URL se ignora: llega de un enlace que puede
  // haber quedado viejo.
  const mes = /^\d{4}-\d{2}$/.test(mesPedido ?? "") ? mesPedido! : claveMes();
  const vista = esVistaCalendario(vistaPedida) ? vistaPedida : undefined;

  const [t, entradas, meses, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "calendar" }),
    entradasDelCalendario(usuario, mes),
    mesesDeReunion(),
    mensajesCliente(["calendar", "servicioMensual"]),
  ]);

  const puedeCrear = usuarioTienePermiso(usuario, "operaciones.escribir");

  return (
    <div className="animate-entrada space-y-5">
      <PageHeader title={t("title")} />

      <NextIntlClientProvider messages={mensajes}>
        <Calendario
          entradas={entradas}
          mes={mes}
          vista={vista}
          hoy={claveDia()}
          puedeCrear={puedeCrear}
          configurarReunion={puedeCrear ? <ConfigurarReunion key={mes} mes={meses.includes(mes) ? mes : claveMes()} meses={meses} /> : undefined}
        />
      </NextIntlClientProvider>
    </div>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { AbrirSala } from "@/components/reuniones/llamada/proveedor";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { fechaLarga } from "@/lib/fechas";
import { claveDeClase } from "@/lib/clases";
import { MAXIMO_SALA_NATIVA, MAXIMO_SIN_SERVIDOR } from "@/lib/reuniones";
import { puedeEntrar, reunionDeSala, salaAbierta } from "@/server/reuniones/sala";
import { sfuConfigurado } from "@/server/reuniones/sfu";
import { servidoresIce } from "@/server/reuniones/turn";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "salaNativa" });

  return { title: t("titulo") };
}

/**
 * Sala nativa de una reunión (0213). La puerta es la MISMA regla que el canal de Realtime (`puede_entrar_sala`):
 * organizador o convocado, también el estudiante por su cuenta. No se exige `reuniones.leer` porque el estudiante
 * convocado puede no tenerlo.
 *
 * La página comprueba el acceso y registra la reunión; quien la pinta es el armazón, para que siga al cambiar de pantalla.
 */
export default async function PaginaSalaNativa({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const usuario = await requerirUsuario();
  const { locale, id } = await params;

  const reunion = await reunionDeSala(id, usuario);

  if (!reunion || !salaAbierta(reunion) || !(await puedeEntrar(id, usuario.id))) notFound();

  const conServidor = sfuConfigurado();
  const [mensajes, ice] = await Promise.all([mensajesCliente(["salaNativa"]), servidoresIce()]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <AbrirSala
        mensajes={mensajes}
        sala={{
          reunionId: reunion.id,
          titulo: reunion.titulo,
          horario: `${fechaLarga(reunion.fecha, locale === "en" ? "en" : "es")} · ${reunion.hora_inicio}–${reunion.hora_fin}`,
          yo: { id: usuario.id, nombre: usuario.nombre },
          servidoresIce: ice,
          maximo: conServidor ? MAXIMO_SALA_NATIVA : MAXIMO_SIN_SERVIDOR,
          conServidor: conServidor,
          clase: reunion.clase_origen && reunion.clase_id ? `/portal/${reunion.dirige ? "profesor" : "estudiante"}/clases/${claveDeClase(reunion.clase_origen, reunion.clase_id)}` : null,
          dirige: reunion.dirige,
          admite: reunion.admite,
          puedeGrabar: reunion.graba,
          puedeNotas: reunion.notas,
        }}
      />
    </NextIntlClientProvider>
  );
}

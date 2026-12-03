import type { Metadata } from "next";
import { Clock, UtensilsCrossed } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { InscribirmeComida } from "@/components/estudiante/comida/inscribirme-comida";
import { Card } from "@/components/ui/card";
import { requerirRol } from "@/lib/auth";
import { fechaLarga } from "@/lib/fechas";
import { horaLegible } from "@/lib/parametros";
import { estadoComedor } from "@/server/comida/consultas";
import { comidaDeHoy } from "@/server/estudiantes/beca";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { parametros } from "@/server/parametros/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "comida" });

  return { title: t("title") };
}

/**
 * Comida dentro del portal: el estudiante se apunta al almuerzo de hoy con un toque,
 * sin salir del armazón (la puerta pública `/comida` no tiene menú).
 *
 * Mismas reglas que la puerta pública (horario de `comedor.apertura`/`cierre`,
 * un plato por nombre y día); la lista de espera y el quitarse de la lista llegan
 * con la siguiente entrega del comedor.
 */
export default async function PaginaComidaEstudiante({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const idioma = locale === "en" ? "en" : "es";
  const usuario = await requerirRol(["estudiante"]);
  const estudiante = await estudianteDeUsuario(usuario.id);

  const [t, tEstados, comida, comedor, p] = await Promise.all([
    getTranslations({ locale, namespace: "comida" }),
    getTranslations({ locale, namespace: "estados" }),
    comidaDeHoy(estudiante.nombre),
    estadoComedor(),
    parametros(),
  ]);
  const horas = { apertura: horaLegible(p["comedor.apertura"]), cierre: horaLegible(p["comedor.cierre"]) };
  const estado = comida.inscrito ? "confirmada" : comedor.abierto ? "abierta" : "cerrada";

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader title={t("title")} />

      <Card className="space-y-5 p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-tinta-2">
            <UtensilsCrossed aria-hidden className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-section font-semibold">{t("today")}</p>
            <p className="text-meta">{fechaLarga(new Date(), idioma)}</p>
          </div>
          <StatusBadge status={estado} label={tEstados(estado)} />
        </div>

        <p className="text-meta flex items-center gap-1.5">
          <Clock aria-hidden className="size-4 shrink-0" />
          {t("portalWindow", horas)}
        </p>

        <InscribirmeComida
          inscrito={comida.inscrito}
          abierto={comedor.abierto}
          textos={{
            accion: t("portalAction"),
            inscrito: t("portalIn"),
            cerrado: t("closed"),
            fueraDeHora: t("outOfTime", horas),
            error: t("portalError"),
          }}
        />

        <p className="border-t border-linea pt-4 text-meta">
          {t("enrolledToday")}: <strong className="text-tinta">{comedor.inscritos}</strong>
        </p>
      </Card>
    </div>
  );
}

import type { Metadata } from "next";
import { Camera, UserPlus } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { GaleriaEvidencias } from "@/components/habitudes/galeria-evidencias";
import { ClasesDeHoy } from "@/components/habitudes/horario/clases-de-hoy";
import { MiHorario } from "@/components/habitudes/horario/mi-horario";
import { PeriodosSinClases } from "@/components/habitudes/horario/periodos-sin-clases";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";
import { requerirPermiso, type UsuarioSesion } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarLiceosHabitudes, listarVisitasEvidenciasHabitudes } from "@/server/habitudes/consultas";
import { bloquesDelDia, horarioDe, liceosAsignadosA, momentoRD, periodosSinClases } from "@/server/habitudes/horario";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes" });

  return { title: t("tabEvidences") };
}

/**
 * Evidencias. Para el profesor, arriba lo que vino a hacer: su clase de ahora y las de hoy con
 * «Marcar clase y subir evidencia»; debajo su horario y sus períodos sin clases; al final la
 * galería, que quien tiene permiso audita.
 */
export default async function PaginaEvidenciasHabitudes({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("habitudes.recursos.leer");
  const [t, visitas, liceos] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes" }),
    listarVisitasEvidenciasHabitudes(),
    listarLiceosHabitudes(),
  ]);

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        title={t("tabEvidences")}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            {usuarioTienePermiso(usuario, "habitudes.evidencias.subir") && (
              <Link href="/habitudes/visitas/registrar" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <Camera className="size-4" aria-hidden />
                {t("tabLogVisitShort")}
              </Link>
            )}
            {usuarioTienePermiso(usuario, "expedientes.postular") && (
              <Link href="/habitudes/visitas/precalificacion" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <UserPlus className="size-4" aria-hidden />
                {t("recruitment.prequalifyBtn")}
              </Link>
            )}
          </div>
        }
      />

      {usuarioTienePermiso(usuario, "habitudes.evidencias.subir") && <SeccionesProfesor usuario={usuario} locale={locale} />}

      <section className="space-y-3">
        <h2 className="text-section">{t("horario.galeria")}</h2>
        <GaleriaEvidencias
          visitasIniciales={visitas}
          liceos={liceos}
          puedeAuditar={usuarioTienePermiso(usuario, "habitudes.evidencias.auditar")}
        />
      </section>
    </PageContainer>
  );
}

/**
 * Lo del profesor. A la dirección (que también tiene `evidencias.subir`) solo se le muestra si
 * tiene horario o liceo propio: sin eso serían tres secciones vacías encima de la galería que
 * vino a revisar.
 */
async function SeccionesProfesor({ usuario, locale }: { usuario: UsuarioSesion; locale: string }) {
  const [t, momento, hoy, horario, periodos, asignados] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes.horario" }),
    momentoRD(),
    bloquesDelDia({ profesorId: usuario.id }),
    horarioDe(usuario.id),
    periodosSinClases(usuario.id),
    liceosAsignadosA(usuario.id),
  ]);

  const esDirector = usuarioTienePermiso(usuario, "habitudes.supervisar");
  if (esDirector && horario.length === 0 && asignados.length === 0) return null;

  const coordenadas = Object.fromEntries(asignados.map((l) => [l.id, { lat: l.latitud, lng: l.longitud }]));

  return (
    <>
      {/* `habitudes` y `estados` ya viajan con los mensajes base del armazón: no hace falta otro proveedor. */}
      <section className="space-y-3">
        <h2 className="text-section">{t("miClase")}</h2>
        <ClasesDeHoy bloques={hoy} ahora={momento.hora} coordenadas={coordenadas} />
      </section>

      <section className="space-y-3">
        <h2 className="text-section">{t("miHorario")}</h2>
        <MiHorario bloques={horario} liceos={asignados} />
      </section>

      <section className="space-y-3">
        <h2 className="text-section">{t("periodos")}</h2>
        <PeriodosSinClases periodos={periodos} usuarioId={usuario.id} hoy={momento.fecha} />
      </section>
    </>
  );
}

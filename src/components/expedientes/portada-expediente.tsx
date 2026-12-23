import {
  BookOpen,
  CalendarDays,
  GraduationCap,
  Hourglass,
  IdCard,
  Lock,
  UserCheck,
  UserX,
  Users,
} from "@/components/ui/icon";
import { getLocale, getTranslations } from "next-intl/server";

import { LogoUniversidad } from "@/components/universidades/logo-universidad";
import { FotoEstudiante } from "@/components/expedientes/foto-estudiante";
import { CambiarSituacion } from "@/components/expedientes/cambiar-situacion";
import { VincularCuenta } from "@/components/expedientes/vincular-cuenta";
import { Badge } from "@/components/ui/badge";
import { Dato, FilaDatos } from "@/components/ui/dato";
import { llevaCuenta, visualDeEstado } from "@/lib/expedientes";
import { fechaCorta } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import type {
  CuentaSinVincular,
  CuentaVinculada,
  ExpedienteCompleto,
} from "@/server/expedientes/consultas";

/**
 * Portada del expediente: la tarjeta con la que empieza la ficha.
 *
 * La foto estaba solo dentro del formulario de edición, así que para ponerle
 * cara a un expediente había que abrirlo para editar. Aquí va arriba, junto al
 * nombre, el estado y lo que ata a la persona con el resto del sistema: dónde
 * estudia y con qué cuenta entra al portal. Solo los activos la llevan; a un
 * activo sin cuenta su portal no le ve ni las materias ni las tareas que le
 * dejan los docentes, por eso se dice aquí y se arregla desde aquí.
 */
export async function PortadaExpediente({
  expediente,
  foto,
  cuenta,
  cuentasLibres,
  puedeEditar,
  tiempo,
  universidadCatalogo,
}: {
  expediente: Pick<
    ExpedienteCompleto,
    | "id"
    | "nombre"
    | "estado"
    | "cedula"
    | "universidad"
    | "programa"
    | "donde_estudia"
    | "fecha_ingreso"
    | "grupo"
    | "email"
  >;
  foto: string | null;
  cuenta: CuentaVinculada | null;
  cuentasLibres: CuentaSinVincular[];
  puedeEditar: boolean;
  /** Universidad elegida del catálogo, con su logo; `null` si aún no se eligió. */
  universidadCatalogo: { siglas: string; logo: string | null } | null;
  /** «1 año y 8 meses» en la Fundación, ya redactado; `null` sin fecha de ingreso. */
  tiempo: string | null;
}) {
  const t = await getTranslations("records");
  const idioma = (await getLocale()) === "en" ? "en" : "es";
  const visual = visualDeEstado(expediente.estado);
  const estudios = expediente.universidad ?? expediente.donde_estudia;
  // Solo los activos llevan cuenta del portal: postulados y suspendidos no.
  const activo = llevaCuenta(expediente.estado);

  return (
    <section className="rounded-card border border-linea bg-card p-5 shadow-card md:p-6">
      <div className="flex items-start gap-4 sm:items-center sm:gap-5">
        <FotoEstudiante
          nombre={expediente.nombre}
          url={foto}
          className="size-18 shrink-0 rounded-full sm:size-28 ring-4 ring-background shadow-card"
          aviso="punto"
          textoSinFoto={t("sinFoto")}
        />

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="texto-titulo-pagina font-semibold">{expediente.nombre}</h1>

            <Badge className={cn("gap-1", visual.insignia)}>
              <visual.icono className="size-3.5 shrink-0" />
              {t(`status.${expediente.estado}`)}
            </Badge>

            <Badge variant="neutra" className="gap-1">
              <Users className="size-3.5 shrink-0" />
              {expediente.grupo ? t("v2.group", { n: expediente.grupo }) : t("v2.noGroup")}
            </Badge>
          </div>

          <FilaDatos>
            {universidadCatalogo ? (
              <Dato icono={GraduationCap}>
                <span className="inline-flex items-center gap-2">
                  <LogoUniversidad siglas={universidadCatalogo.siglas} url={universidadCatalogo.logo} className="size-6" />
                  {universidadCatalogo.siglas}
                </span>
              </Dato>
            ) : (
              estudios && <Dato icono={GraduationCap}>{estudios}</Dato>
            )}
            {expediente.programa && <Dato icono={BookOpen}>{expediente.programa}</Dato>}
            {expediente.cedula && <Dato icono={IdCard}>{expediente.cedula}</Dato>}
            {expediente.fecha_ingreso ? (
              <Dato icono={CalendarDays}>
                {t("detail.since")} {fechaCorta(expediente.fecha_ingreso, idioma)}
              </Dato>
            ) : null}
            <Dato icono={Hourglass}>
              {tiempo ? t("v2.tenure", { time: tiempo }) : t("v2.tenureNone")}
            </Dato>
          </FilaDatos>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-linea pt-4">
        {cuenta ? (
          <Dato icono={UserCheck} className="text-tinta">
            {t("portada.cuenta", { email: cuenta.email })}
          </Dato>
        ) : activo ? (
          <Dato icono={UserX} className="max-sm:[&>span]:whitespace-normal">{t("portada.sinCuenta")}</Dato>
        ) : (
          <Dato icono={Lock}>{t("portada.cuentaSoloActivos")}</Dato>
        )}

        {/* A un activo se le vincula o cambia la cuenta; a otro estado solo se
            le puede soltar la que le haya quedado de cuando estaba activo. */}
        <div className="flex flex-wrap items-center gap-2">
        {puedeEditar && (
          <CambiarSituacion estudianteId={expediente.id} estadoActual={expediente.estado} tieneCuenta={Boolean(cuenta)} />
        )}
        {puedeEditar && (activo || cuenta) && (
          <VincularCuenta
            estudianteId={expediente.id}
            vinculada={cuenta ? { id: cuenta.id, email: cuenta.email } : null}
            cuentas={activo ? cuentasLibres : []}
            soloDesvincular={!activo}
            correoEstudiante={expediente.email}
          />
        )}
        </div>
      </div>
    </section>
  );
}

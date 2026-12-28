import { CalendarCheck, ChevronDown, Clock, MapPin } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { VerEnMapa } from "@/components/habitudes/ubicacion/ver-en-mapa";
import { MiHorario } from "@/components/habitudes/horario/mi-horario";
import { fechaCorta } from "@/lib/fechas";
import type { ProfesorMonitoreoItem } from "@/lib/habitudes";
import { estadoDeBloque, type BloqueDelDia, type BloqueHorario } from "@/lib/habitudes-horario";

import { Paginado } from "@/components/app/paginado";
/**
 * Una tarjeta por profesor: dónde le toca estar hoy y si está (estado por bloque), su actividad
 * del mes y, plegado, su horario semanal, que la dirección puede corregir desde aquí. Reemplaza
 * a la tabla y el gráfico de `/habitudes/equipo`.
 */
export async function TarjetaProfesorHoy({
  profesor,
  bloquesHoy,
  horario,
  ahora,
  idioma,
}: {
  profesor: ProfesorMonitoreoItem;
  bloquesHoy: BloqueDelDia[];
  horario: BloqueHorario[];
  ahora: string;
  idioma: "es" | "en";
}) {
  const t = await getTranslations({ locale: idioma, namespace: "habitudes.horario" });
  // Un liceo por profesor aunque tenga dos tandas: el horario se arma por liceo.
  const liceos = [...new Map(profesor.liceosAsignados.map((l) => [l.liceoId, { id: l.liceoId, nombre: l.liceoNombre }])).values()];

  return (
    <li className="space-y-3 rounded-card border border-linea bg-card p-4 shadow-card">
      <div className="min-w-0">
        <p className="text-section truncate">{profesor.nombre}</p>
        <p className="text-meta flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="flex min-w-0 items-center gap-1">
            <MapPin aria-hidden className="size-4 shrink-0" />
            <span className="truncate">{liceos.map((l) => l.nombre).join(", ") || t("sinLiceoCorto")}</span>
          </span>
          <span className="flex items-center gap-1 tabular-nums">
            <CalendarCheck aria-hidden className="size-4" />
            {t("visitasMes", { n: profesor.visitasMes })}
            {profesor.ultimaVisita && ` · ${fechaCorta(profesor.ultimaVisita, idioma)}`}
          </span>
        </p>
      </div>

      {bloquesHoy.length === 0 ? (
        <p className="text-meta">{t("hoyNoTiene")}</p>
      ) : (
        <ul className="divide-y divide-linea rounded-control border border-linea">
          <Paginado como="item">{bloquesHoy.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
              <span className="text-body flex w-24 shrink-0 items-center gap-1 tabular-nums">
                <Clock aria-hidden className="size-4 text-tinta-2" />
                {b.hora_inicio}–{b.hora_fin}
              </span>
              <span className="text-meta min-w-0 flex-1 truncate">{b.liceo_nombre}</span>
              <StatusBadge status={estadoDeBloque(b, ahora)} />
              {b.evidencia_id && (
                <span className="text-meta w-full tabular-nums sm:w-auto">
                  {t("marcadaA", { hora: b.hora_marca ?? "—", fotos: b.fotos })}
                  {b.distancia_m != null && ` · ${t("aMetros", { m: b.distancia_m })}`}
                </span>
              )}
              <VerEnMapa evidencia={{ ...b, liceo: b.liceo_nombre, profesor: b.profesor_nombre }} />
              {b.sin_clases && b.motivo_sin_clases && <span className="text-meta w-full">{b.motivo_sin_clases}</span>}
            </li>
          ))}</Paginado>
        </ul>
      )}

      <details className="group">
        <summary className="text-label flex min-h-11 cursor-pointer list-none items-center justify-between rounded-control text-tinta-2 hover:text-tinta focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          {t("horarioSemanal", { n: horario.length })}
          <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="pt-2">
          <MiHorario bloques={horario} liceos={liceos} profesorId={profesor.id} compacto />
        </div>
      </details>
    </li>
  );
}

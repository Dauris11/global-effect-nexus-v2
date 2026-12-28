"use client";

import { useState, useTransition } from "react";
import { Check, ClipboardCheck, FileText, ListChecks, Mail, Paperclip, Phone, X } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { PersonaConFoto } from "@/components/app/avatar-persona";
import { MenuPublicacion } from "@/components/profesor/clase/acciones-tarea";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import type { EstudianteDeClase, PublicacionDeClase, SesionDeClase } from "@/lib/clase-docente";
import type { OrigenClase } from "@/lib/clases";
import { NOTA_APROBADA } from "@/lib/notas";
import { calificarInscripcion360, calificarInscripcionMateria } from "@/server/profesor/acciones";

const CONTACTO = "inline-flex min-h-8 items-center gap-1.5 hover:text-marca-700 hover:underline pointer-coarse:min-h-11";

const CAJA = "divide-y divide-linea overflow-hidden rounded-card border border-linea bg-card";

export function ListaEstudiantes({ estudiantes }: { estudiantes: readonly EstudianteDeClase[] }) {
  const t = useTranslations("teacherClasses");

  return (
    <ul className={CAJA}>
      {estudiantes.map((e) => (
        <li key={e.inscripcionId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <PersonaConFoto nombre={e.nombre} url={e.foto} className="text-body font-medium" />
            {(e.email || e.telefono) && (
              <p className="text-meta mt-1 flex flex-wrap gap-x-4">
                {e.email && <a href={`mailto:${e.email}`} className={CONTACTO}><Mail aria-hidden className="size-4 shrink-0" /><span className="break-all">{e.email}</span></a>}
                {e.telefono && <a href={`tel:${e.telefono.replace(/[^+\d]/g, "")}`} className={CONTACTO}><Phone aria-hidden className="size-4 shrink-0" />{e.telefono}</a>}
              </p>
            )}
          </div>
          <span className="text-meta flex flex-wrap items-center gap-3 tabular-nums">
            {/* Quien sigue activo es lo normal y no se repite en cada fila. */}
            {e.situacion !== "activo" && <StatusBadge status={e.situacion} />}
            {e.tareas > 0 && <span>{t("students.delivered", { n: e.entregadas, total: e.tareas })}</span>}
            {e.asistencia !== null && <span>{t("students.attendance", { n: e.asistencia })}</span>}
            <StatusBadge status={e.estado === "aprobada" || e.estado === "reprobada" ? e.estado : "activa"} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Tareas (con su contador de pendientes y el salto a calificar) o material y anuncios. */
export function ListaPublicaciones({
  publicaciones,
  evaluables,
  claseClave,
  origen,
}: {
  publicaciones: readonly PublicacionDeClase[];
  evaluables: boolean;
  origen: OrigenClase;
  /** Para el enlace al constructor de un examen. */
  claseClave?: string;
}) {
  const t = useTranslations("teacherClasses");
  const lista = publicaciones.filter((p) => (p.tipo === "tarea" || p.tipo === "examen") === evaluables);

  return (
    <ul className={CAJA}>
      {lista.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          {evaluables ? (
            <ClipboardCheck aria-hidden className="size-5 shrink-0 text-tinta-2" />
          ) : p.tipo === "material" ? (
            <Paperclip aria-hidden className="size-5 shrink-0 text-tinta-2" />
          ) : (
            <FileText aria-hidden className="size-5 shrink-0 text-tinta-2" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-body truncate font-medium">{p.titulo}</p>
            {evaluables && (
              <p className="text-meta">
                {[p.vence ? t("tasks.dueOn", { fecha: p.vence }) : t("tasks.noDue"), t("tasks.deliveries", { n: p.entregas })].join(" · ")}
              </p>
            )}
          </div>
          {p.tipo === "examen" && claseClave && (
            <Button asChild size="sm" variant="outline">
              <Link href={`/portal/profesor/clases/${claseClave}/examen/${p.id}`}>
                <ListChecks aria-hidden className="size-4" />
                {t("tasks.examQuestions")}
              </Link>
            </Button>
          )}
          {evaluables && p.sinCalificar > 0 && (
            <>
              <StatusBadge status="pendiente" label={t("tasks.toGrade", { n: p.sinCalificar })} />
              <Button asChild size="sm">
                <Link href={`/portal/profesor/por-calificar?tarea=${p.id}`}>{t("tasks.grade")}</Link>
              </Button>
            </>
          )}
          {p.enlace && (
            <a href={p.enlace} target="_blank" rel="noreferrer" className="text-label inline-flex min-h-11 items-center text-marca-700 hover:underline">
              {t("material.open")}
            </a>
          )}
          <MenuPublicacion p={p} origen={origen} />
        </li>
      ))}
    </ul>
  );
}

export function ListaSesiones({ sesiones }: { sesiones: readonly SesionDeClase[] }) {
  const t = useTranslations("teacherClasses");

  return (
    <ul className={CAJA}>
      {sesiones.map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-body font-medium">{s.fecha}</span>
          <span className="text-meta tabular-nums">
            {t("attendance.summary", { presentes: s.presentes, tardes: s.tardes, ausentes: s.ausentes, total: s.total })}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Notas finales: la nota (con la sugerencia del promedio ya escrita) y dos
 * botones, Aprobar o Reprobar. La nota sugiere, el docente decide: por eso la
 * decisión es un clic explícito y no se deduce del umbral.
 */
export function NotasFinales({
  origen,
  estudiantes,
}: {
  origen: OrigenClase;
  estudiantes: readonly EstudianteDeClase[];
}) {
  return (
    <ul className={CAJA}>
      {estudiantes.map((e) => (
        <FilaNota key={e.inscripcionId} origen={origen} e={e} />
      ))}
    </ul>
  );
}

function FilaNota({ origen, e }: { origen: OrigenClase; e: EstudianteDeClase }) {
  const t = useTranslations("teacherClasses");
  const router = useRouter();
  const avisar = useToast();
  const [nota, setNota] = useState(e.nota !== null ? String(e.nota) : e.propuesta !== null ? String(e.propuesta) : "");
  const [error, setError] = useState<"error" | "motivo_requerido" | "nota_baja" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [pendiente, iniciar] = useTransition();
  const cerrada = e.estado === "aprobada" || e.estado === "reprobada";

  const guardar = (decision: "aprobada" | "reprobada") => {
    setError(null);
    const datos = new FormData();

    datos.set("motivo", motivo);

    datos.set(origen === "g360" ? "id" : "inscripcion", e.inscripcionId);
    datos.set("nota", nota);
    datos.set("decision", decision);
    iniciar(async () => {
      const res = await (origen === "g360" ? calificarInscripcion360 : calificarInscripcionMateria)({ estado: "inicial" }, datos);

      if (res.estado === "ok") {
        avisar({ titulo: t("finals.saved", { nombre: e.nombre }) });
        router.refresh();
      } else {
        setError(res.estado === "motivo_requerido" || res.estado === "nota_baja" ? res.estado : "error");
      }
    });
  };

  const sugerida = nota.trim() !== "" && Number(nota) >= NOTA_APROBADA ? "aprobada" : "reprobada";

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1 basis-40">
        <PersonaConFoto nombre={e.nombre} url={e.foto} className="text-body font-medium" />
        <p className="text-meta">
          {e.propuesta !== null ? t("finals.suggested", { n: e.propuesta }) : t("finals.noSuggestion")}
        </p>
      </div>
      {cerrada && <StatusBadge status={e.estado} />}
      <Input
        aria-label={t("finals.grade", { nombre: e.nombre })}
        type="number"
        min={0}
        max={100}
        step="0.01"
        value={nota}
        onChange={(ev) => setNota(ev.target.value)}
        className="w-24"
      />
      <Button type="button" size="sm" variant={sugerida === "aprobada" ? "default" : "secondary"} disabled={nota.trim() === "" || pendiente} onClick={() => guardar("aprobada")}>
        <Check aria-hidden />
        {t("finals.approve")}
      </Button>
      <Button type="button" size="sm" variant={sugerida === "reprobada" ? "default" : "secondary"} disabled={nota.trim() === "" || pendiente} onClick={() => guardar("reprobada")}>
        <X aria-hidden />
        {t("finals.fail")}
      </Button>
      {(error === "motivo_requerido" || motivo) && (
        <Input aria-label={t("finals.reason")} placeholder={t("finals.reason")} maxLength={500} value={motivo} onChange={(ev) => setMotivo(ev.target.value)} />
      )}
      {error && <p role="alert" className="text-meta w-full">{t(`finals.${error}`)}</p>}
    </li>
  );
}

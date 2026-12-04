"use client";

import { useActionState, useState, useTransition } from "react";
import { Save, UserPlus } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { CLASE_SELECT } from "@/components/habitudes/horario/mi-horario";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import type { HabitudesLiceo, TandaLiceo } from "@/lib/habitudes";
import { buscarMunicipio, MUNICIPIOS_LA_VEGA } from "@/lib/la-vega-geografia";
import { asignarEstudianteLiceoAction, asignarProfesorLiceoAction } from "@/server/habitudes/acciones";
import { guardarLiceoAction, type EstadoLiceo } from "@/server/habitudes/liceos-acciones";

const TANDAS: TandaLiceo[] = ["matutina", "vespertina", "jornada_extendida", "nocturna"];
const CLASE_INPUT = "h-11 text-base sm:text-sm";

/** Crear o editar un liceo. Lo obligatorio (nombre y municipio) a la vista; lo demás en «Más detalles». */
export function PanelLiceo({ liceo, alCerrar }: { liceo: HabitudesLiceo | null; alCerrar: () => void }) {
  const t = useTranslations("habitudes.liceosGestion");
  const router = useRouter();
  const [estado, enviar, enviando] = useActionState<EstadoLiceo, FormData>(async (previo, datos) => {
    const res = await guardarLiceoAction(previo, datos);

    if (res.estado === "ok") {
      alCerrar();
      router.refresh();
    }

    return res;
  }, { estado: "inicial" });

  const campo = (id: string, nombre: keyof HabitudesLiceo, etiqueta: string, max = 160) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input id={id} name={nombre} maxLength={max} defaultValue={(liceo?.[nombre] as string | null) ?? ""} className={CLASE_INPUT} />
    </div>
  );

  return (
    <SidePanelForm
      open
      onOpenChange={(v) => !v && alCerrar()}
      title={liceo ? t("editar") : t("nuevo")}
      description={t("ubicacionAparte")}
      submitLabel={t("guardar")}
      submitIcon={<Save />}
      pending={enviando}
      action={enviar}
      moreDetails={
        <>
          {campo("liceo-codigo", "codigo", t("codigo"), 40)}
          {campo("liceo-distrito", "distrito_educativo", t("distrito"))}
          {campo("liceo-direccion", "direccion", t("direccion"), 240)}
          {campo("liceo-sector", "sector", t("sector"))}
          {campo("liceo-director", "director_nombre", t("director"))}
          {campo("liceo-telefono", "telefono", t("telefono"), 40)}
        </>
      }
    >
      {liceo && <input type="hidden" name="id" value={liceo.id} />}
      <div className="space-y-1.5">
        <Label htmlFor="liceo-nombre">{t("nombre")}</Label>
        <Input id="liceo-nombre" name="nombre" required minLength={3} maxLength={160} defaultValue={liceo?.nombre ?? ""} className={CLASE_INPUT} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="liceo-municipio">{t("municipio")}</Label>
        <select
          id="liceo-municipio"
          name="municipio"
          required
          defaultValue={buscarMunicipio(liceo?.municipio)?.nombre ?? MUNICIPIOS_LA_VEGA[0].nombre}
          className={CLASE_SELECT}
        >
          {MUNICIPIOS_LA_VEGA.map((m) => (
            <option key={m.nombre} value={m.nombre}>
              {m.nombre}
            </option>
          ))}
        </select>
      </div>
      {estado.estado === "error" && (
        <p role="alert" className="text-label text-status-danger-fg">
          {t(`errores.${estado.codigo}`)}
        </p>
      )}
    </SidePanelForm>
  );
}

/** Asignar un profesor al liceo, con su tanda. Así sabe la dirección en qué liceo da clases cada uno. */
export function PanelAsignarProfesor({
  liceo,
  docentes,
  alCerrar,
}: {
  liceo: HabitudesLiceo;
  docentes: { id: string; nombre: string; email: string }[];
  alCerrar: () => void;
}) {
  const t = useTranslations("habitudes.liceosGestion");
  const tHab = useTranslations("habitudes");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);

    setError(null);
    iniciar(async () => {
      const res = await asignarProfesorLiceoAction({
        liceoId: liceo.id,
        profesorId: String(datos.get("profesor_id")),
        tanda: String(datos.get("tanda")),
        // Valor de datos que se guarda en la base, no texto de interfaz: no se traduce.
        materiaTaller: "Liderazgo Habitudes",
      });

      if (!res.ok) return setError(t("errores.error"));
      alCerrar();
      router.refresh();
    });
  };

  return (
    <SidePanelForm
      open
      onOpenChange={(v) => !v && alCerrar()}
      title={t("asignarProfesorEn", { liceo: liceo.nombre })}
      submitLabel={t("asignar")}
      submitIcon={<UserPlus />}
      pending={pendiente}
      onSubmit={enviar}
    >
      <div className="space-y-1.5">
        <Label htmlFor="asig-profesor">{t("profesor")}</Label>
        <select id="asig-profesor" name="profesor_id" required className={CLASE_SELECT}>
          {docentes.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nombre}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="asig-tanda">{t("tanda")}</Label>
        <select id="asig-tanda" name="tanda" defaultValue="matutina" className={CLASE_SELECT}>
          {TANDAS.map((tanda) => (
            <option key={tanda} value={tanda}>
              {tHab(`visitForm.shifts.${tanda}`)}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="text-label text-status-danger-fg">
          {error}
        </p>
      )}
    </SidePanelForm>
  );
}

/** Vincular un estudiante de la Fundación al liceo (antes vivía en «Equipo»). */
export function PanelVincularEstudiante({
  liceo,
  estudiantes,
  alCerrar,
}: {
  liceo: HabitudesLiceo;
  estudiantes: { id: string; nombre: string; matricula: string | null }[];
  alCerrar: () => void;
}) {
  const t = useTranslations("habitudes.liceosGestion");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);

    setError(null);
    iniciar(async () => {
      const res = await asignarEstudianteLiceoAction({
        liceoId: liceo.id,
        estudianteId: String(datos.get("estudiante_id")),
        grado: String(datos.get("grado") ?? "") || undefined,
        seccion: String(datos.get("seccion") ?? "") || undefined,
      });

      if (!res.ok) return setError(t("errores.error"));
      alCerrar();
      router.refresh();
    });
  };

  return (
    <SidePanelForm
      open
      onOpenChange={(v) => !v && alCerrar()}
      title={t("vincularEstudianteEn", { liceo: liceo.nombre })}
      submitLabel={t("vincular")}
      submitIcon={<UserPlus />}
      pending={pendiente}
      onSubmit={enviar}
      moreDetails={
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="vinc-grado">{t("grado")}</Label>
            <Input id="vinc-grado" name="grado" maxLength={40} className={CLASE_INPUT} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vinc-seccion">{t("seccion")}</Label>
            <Input id="vinc-seccion" name="seccion" maxLength={10} className={CLASE_INPUT} />
          </div>
        </div>
      }
    >
      <div className="space-y-1.5">
        <Label htmlFor="vinc-estudiante">{t("estudiante")}</Label>
        <select id="vinc-estudiante" name="estudiante_id" required className={CLASE_SELECT}>
          {estudiantes.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
              {e.matricula ? ` (${e.matricula})` : ""}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="text-label text-status-danger-fg">
          {error}
        </p>
      )}
    </SidePanelForm>
  );
}

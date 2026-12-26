"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { UserPlus } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { SelectBuscable } from "@/components/ui/select-buscable";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { inscribirEstudiante } from "@/server/comida/acciones";
import type { EstudianteParaComer } from "@/server/comida/nucleo";

/** Administración apunta a un becado: se elige de la lista, no se escribe, para que nadie quede dos veces con otro nombre. */
export function AgregarEstudiante({ estudiantes, enEspera }: { estudiantes: readonly EstudianteParaComer[]; /** La lista ya cerró: entra en espera. */ enEspera: boolean }) {
  const t = useTranslations("comida");
  const avisar = useToast();
  const [abierto, setAbierto] = useState(false);
  const [elegido, setElegido] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();

  const cambiar = (abrir: boolean) => {
    setAbierto(abrir);
    setElegido("");
    setError(null);
  };
  const guardar = () => {
    if (!elegido) return setError(t("chooseStudentFirst"));
    setError(null);
    empezar(async () => {
      const { estado } = await inscribirEstudiante(elegido).catch(() => ({ estado: "error" as const }));
      const nombre = estudiantes.find((e) => e.id === elegido)?.nombre ?? "";

      if (estado === "ok" || estado === "espera") {
        cambiar(false);
        avisar({ titulo: t(estado === "ok" ? "addedToList" : "addedToWaitlist", { nombre }) });
      } else setError(t(estado === "duplicado" ? "alreadyOnList" : estado === "fuera_de_hora" ? "listLocked" : "reviewError"));
    });
  };

  return (
    <>
      <Button type="button" onClick={() => cambiar(true)}>
        <UserPlus aria-hidden />
        {t("addStudent")}
      </Button>
      <SidePanelForm
        open={abierto}
        onOpenChange={cambiar}
        title={t("addStudent")}
        description={enEspera ? t("addAfterClose") : undefined}
        icon={UserPlus}
        submitLabel={t(enEspera ? "addToWaitlist" : "addToList")}
        submitIcon={<UserPlus aria-hidden />}
        pending={guardando}
        onSubmit={(e) => {
          e.preventDefault();
          guardar();
        }}
      >
        {/* El hueco es para la lista: con un solo campo la ventana es baja y la cortaba. */}
        <div className="space-y-1.5 sm:min-h-88">
          <Label htmlFor="comida-estudiante">{t("student")}</Label>
          <SelectBuscable
            id="comida-estudiante"
            name="estudiante"
            value={elegido}
            onChange={(id) => {
              setElegido(id);
              setError(null);
            }}
            opciones={estudiantes.map((e) => ({ value: e.id, label: e.nombre }))}
            placeholder={t("chooseStudent")}
            placeholderBuscar={t("searchStudent")}
            sinResultados={t("noStudents")}
          />
        </div>
        {error && (
          <p role="alert" className={ALERTA_RIESGO.contenedor}>
            <span className={ALERTA_RIESGO.texto}>{error}</span>
          </p>
        )}
      </SidePanelForm>
    </>
  );
}

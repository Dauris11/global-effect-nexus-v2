"use client";

import { AlertCircle } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { ALERTA_RIESGO } from "@/lib/paleta";

/*
 * Lo que queda de los diálogos de la Torre de control (regla 15: la torre ya no existe). El equipo de un
 * proyecto (`equipo-proyecto.tsx`) sigue usando el aviso de error y la clase del desplegable; los diálogos
 * de editar, asignar y comentar tareas se fueron con sus pantallas (20 dic 2026).
 */

export const CLASE_SELECT =
  "campo w-full";

type ClaveError =
  | "error"
  | "no_permitido"
  | "no_encontrado"
  | "titulo_vacio"
  | "fin_antes_de_inicio"
  | "invalido"
  | "vacio";

function claveError(valor: string): ClaveError {
  const conocidas: ClaveError[] = [
    "no_permitido",
    "no_encontrado",
    "titulo_vacio",
    "fin_antes_de_inicio",
    "invalido",
    "vacio",
  ];
  return (conocidas as string[]).includes(valor) ? (valor as ClaveError) : "error";
}

export function AvisoError({ clave }: { clave: string }) {
  const t = useTranslations("torre");
  return (
    <p role="alert" className={ALERTA_RIESGO.contenedor}>
      <AlertCircle className={ALERTA_RIESGO.icono} />
      <span className={ALERTA_RIESGO.texto}>{t(`errors.${claveError(clave)}`)}</span>
    </p>
  );
}

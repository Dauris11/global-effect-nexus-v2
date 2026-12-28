import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";

/** Los textos de Habitudes los usan varias pantallas suyas y ninguna otra: se ponen una vez para todas. */
export default async function LayoutHabitudes({ children }: { children: React.ReactNode }) {
  return <TextosDePantalla messages={await mensajesExtra(["habitudes"])}>{children}</TextosDePantalla>;
}

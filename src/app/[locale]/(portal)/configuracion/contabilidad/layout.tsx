import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";

/** Reexporta la pantalla de Contabilidad fuera de su carpeta, así que necesita sus mismos textos. */
export default async function LayoutConfiguracionContable({ children }: { children: React.ReactNode }) {
  return <TextosDePantalla messages={await mensajesExtra(["contab"])}>{children}</TextosDePantalla>;
}

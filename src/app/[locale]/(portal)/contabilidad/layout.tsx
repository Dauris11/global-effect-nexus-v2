import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";

/** Los textos de Contabilidad son más de la mitad de los del portal: solo viajan a quien entra en ella. */
export default async function LayoutContabilidad({ children }: { children: React.ReactNode }) {
  return <TextosDePantalla messages={await mensajesExtra(["contab"])}>{children}</TextosDePantalla>;
}

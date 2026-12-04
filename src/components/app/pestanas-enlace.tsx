import type { LucideIcon } from "@/components/ui/icon";
import { CLASES_LISTA_PESTANAS, CLASES_PESTANA } from "@/components/ui/tabs-clases";
import { Link } from "@/i18n/navigation";

export type PestanaEnlace = { clave: string; href: string; etiqueta: string; icono?: LucideIcon };

/**
 * Pestañas que son ENLACES (cada sección es su URL), con el mismo aspecto que `Tabs` (ronda 4): sustituyen a los
 * selectores de píldora rellena de Materiales, Global Effect 360 y la línea de tiempo. De servidor y sin estado:
 * la activa la dice la página. `data-state="active"` activa exactamente las clases del `TabsTrigger`.
 */
export function PestanasEnlace({ etiqueta, pestanas, actual }: { etiqueta: string; pestanas: readonly PestanaEnlace[]; actual: string }) {
  return (
    <nav aria-label={etiqueta} className={CLASES_LISTA_PESTANAS}>
      {pestanas.map(({ clave, href, etiqueta: texto, icono: Icono }) => {
        const activa = clave === actual;

        return (
          <Link key={clave} href={href} aria-current={activa ? "page" : undefined} data-state={activa ? "active" : "inactive"} className={CLASES_PESTANA}>
            {Icono && <Icono aria-hidden />}
            {texto}
          </Link>
        );
      })}
    </nav>
  );
}

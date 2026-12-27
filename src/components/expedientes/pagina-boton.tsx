import { Link } from "@/i18n/navigation";

/** Flecha de paginación. Sin JavaScript: si está deshabilitada, ni siquiera es un enlace. */
export function PaginaBoton({
  href,
  deshabilitado,
  icono: Icono,
  etiqueta,
}: {
  href: string;
  deshabilitado: boolean;
  icono: React.ComponentType<{ className?: string }>;
  etiqueta: string;
}) {
  if (deshabilitado) {
    return (
      <span className="flex size-11 items-center justify-center rounded-full border border-linea text-tinta-3/50">
        <Icono className="size-4" />
        <span className="sr-only">{etiqueta}</span>
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-label={etiqueta}
      className="flex size-11 items-center justify-center rounded-full border border-linea transition-colors hover:bg-muted"
    >
      <Icono className="size-4" />
    </Link>
  );
}

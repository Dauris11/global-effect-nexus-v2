/**
 * Marcas de las apps de navegación para «Cómo llegar». lucide-react no trae logos de marca (los
 * retiró), por eso van aquí como SVG propios y simplificados. Se pintan con `currentColor` y no con
 * los colores de cada empresa: la regla de color del portal no admite hex sueltos ni matices fuera
 * de la marca, y en una sola tinta la silueta se sigue reconociendo.
 */
type PropsIcono = { className?: string };

/** Google Maps: el pin con su círculo. */
export function IconoGoogleMaps({ className }: PropsIcono) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={className}
      fill="currentColor"
    >
      <path
        fillRule="evenodd"
        d="M12 1.5a7.5 7.5 0 0 0-7.5 7.5c0 5.4 6.2 12.2 6.9 13a.8.8 0 0 0 1.2 0c.7-.8 6.9-7.6 6.9-13A7.5 7.5 0 0 0 12 1.5Zm0 4.4a3.1 3.1 0 1 0 0 6.2 3.1 3.1 0 0 0 0-6.2Z"
      />
    </svg>
  );
}

/** Waze: el globo sonriente con sus dos ruedas. */
export function IconoWaze({ className }: PropsIcono) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6.2 17.6C3.9 16.7 2.6 15 2.4 13.4c1.1-.2 1.6-1 1.7-2.2C4.4 6.8 8 3.5 12.6 3.5c4.8 0 8.9 3.6 8.9 8.2 0 3.3-2.1 5.4-4.4 6.2" />
      <path d="M9.4 18.3h4.4" />
      <circle cx="7.8" cy="19" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="15.4" cy="19" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="10.4" cy="9.6" r=".9" fill="currentColor" stroke="none" />
      <circle cx="15.6" cy="9.6" r=".9" fill="currentColor" stroke="none" />
      <path d="M10 13c.8 1.1 1.8 1.6 3 1.6s2.2-.5 3-1.6" />
    </svg>
  );
}

/** Mapas de Apple: el cuadro de la app con la flecha de navegación. */
export function IconoAppleMaps({ className }: PropsIcono) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinejoin="round"
    >
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
      <path d="M16.6 7.4 8 11.2l3.6 1.2 1.2 3.6 3.8-8.6Z" fill="currentColor" />
    </svg>
  );
}

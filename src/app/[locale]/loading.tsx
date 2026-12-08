import { PantallaArranque } from "@/components/marca/pantalla-arranque";

/**
 * Límite de carga por encima del layout del portal. Sin él, el servidor no mandaba ni un byte hasta tener la
 * sesión, los permisos y los conteos del armazón, y la app instalada se quedaba en negro. Con él, el documento
 * sale al momento con la pantalla de arranque y el portal la reemplaza al llegar. Dentro del portal manda su
 * propio `(portal)/loading.tsx`, así que esto solo se ve al entrar.
 */
export default function CargandoArranque() {
  return <PantallaArranque />;
}

/**
 * Textos de la app de Windows y Mac que cita el manual. Son copia de `desktop/renderer/textos.mjs` porque esa carpeta
 * no viaja a Vercel (`.vercelignore`); `scripts/probar-manual.ts` falla si dejan de coincidir.
 */
export const ETIQUETAS_APP: Record<string, { es: string; en: string }> = {
  registro: { es: "Contabilidad sin internet", en: "Offline accounting" },
  portal: { es: "Portal", en: "Portal" },
  "conexion.en_linea": { es: "Al día", en: "Up to date" },
  "conexion.sin_conexion": { es: "Sin internet", en: "No internet" },
  "filtro.cola": { es: "De esta PC", en: "From this PC" },
  "filtro.catalogo": { es: "Catálogo", en: "Chart of accounts" },
  "filtro.proveedores": { es: "Proveedores", en: "Suppliers" },
  "tipo.factura_borrador": { es: "Factura", en: "Invoice" },
  "tipo.solicitud_pago": { es: "Solicitud de pago", en: "Payment request" },
  "tipo.asiento_borrador": { es: "Asiento", en: "Journal entry" },
  "estado.pendiente": { es: "Por subir", en: "To upload" },
  "estado.atencion": { es: "Requiere atención", en: "Needs attention" },
  "estado.subida": { es: "Subido", en: "Uploaded" },
  billetes: { es: "Billetes y monedas", en: "Bills and coins" },
  foto: { es: "Añadir foto o PDF", en: "Add photo or PDF" },
  guardar: { es: "Guardar", en: "Save" },
  corregir: { es: "Corregir", en: "Correct" },
  descartar: { es: "Descartar", en: "Discard" },
  "version.boton": { es: "Actualizar", en: "Update" },
  "version.instalar": { es: "Reiniciar e instalar", en: "Restart and install" },
  "version.despues": { es: "Después", en: "Later" },
};

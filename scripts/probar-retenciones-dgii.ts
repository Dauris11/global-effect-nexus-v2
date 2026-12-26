// Pruebas del catálogo de retenciones (contabilidad.retencion_factura, 0175) y de su cálculo.
// Lee el catálogo de la base, igual que el formulario de factura y la acción del servidor.
// Uso: npx tsx scripts/probar-retenciones-dgii.ts
import { config } from "dotenv";

config({ path: ".env.local" });

const { pool } = await import("../src/lib/db");
const { retencionesFactura } = await import("../src/server/contabilidad/configuracion/consultas");
const { retencionPorCodigo, retencionesParaProveedor, calcularMontoRetencion } = await import(
  "../src/lib/contabilidad/retenciones-dgii"
);

let fallos = 0;
const prueba = (nombre: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "✓" : "✗"} ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallos++;
};

const catalogo = await retencionesFactura();
const codigos = catalogo.map((r) => r.codigo);

prueba("hay retenciones de ISR e ITBIS", catalogo.some((r) => r.impuesto === "isr") && catalogo.some((r) => r.impuesto === "itbis"));
prueba("la carga inicial trae las 23 del folleto DGII", catalogo.length >= 23, String(catalogo.length));
prueba("códigos únicos", new Set(codigos).size === codigos.length);
prueba("tasas entre 0 y 1", catalogo.every((r) => r.tasa > 0 && r.tasa <= 1));
// La tasa se cambia en Parámetros legales (Contabilidad la pasó a 15 % el 3 dic 2026): se comprueba el cálculo, no la cifra.
const honorarios = catalogo.find((r) => r.codigo === "isr_servicios_profesionales_10")!;
prueba("ISR de honorarios sobre 10,000 con su tasa vigente", calcularMontoRetencion(catalogo, "10000", honorarios.codigo) === (10000 * honorarios.tasa).toFixed(2));
prueba("ISR 2% servicios técnicos sobre 15,500.50 = 310.01", calcularMontoRetencion(catalogo, "15500.50", "isr_servicios_tecnicos_2") === "310.01");
prueba("ITBIS 30% (5.4%) sociedades sobre 10,000 = 540.00", calcularMontoRetencion(catalogo, "10000", "itbis_sociedades_profesionales_30") === "540.00");
prueba("ITBIS 100% (18%) persona física sobre 5,000 = 900.00", calcularMontoRetencion(catalogo, "5000", "itbis_pf_servicios_100") === "900.00");
prueba(
  "sin retención o monto inválido devuelve 0.00",
  calcularMontoRetencion(catalogo, "10000", "") === "0.00" &&
    calcularMontoRetencion(catalogo, "", "isr_alquileres_10") === "0.00" &&
    calcularMontoRetencion(catalogo, "-50", "isr_alquileres_10") === "0.00",
);
prueba(
  "retencionesParaProveedor prioriza las del tipo elegido",
  retencionesParaProveedor(catalogo, "itbis", "juridica")[0].aplicaA !== "fisica" &&
    retencionesParaProveedor(catalogo, "isr", "fisica")[0].aplicaA === "fisica",
);
prueba(
  "retencionPorCodigo encuentra y rechaza",
  retencionPorCodigo(catalogo, "isr_alquileres_10") !== null && retencionPorCodigo(catalogo, "inexistente") === null,
);

// Una desactivada no se ofrece, pero se sigue encontrando (una factura vieja la muestra).
const desactivada = { ...catalogo[0], activo: false };
const conDesactivada = [desactivada, ...catalogo.slice(1)];
prueba(
  "una desactivada no se ofrece pero se sigue encontrando",
  !retencionesParaProveedor(conDesactivada, desactivada.impuesto).some((r) => r.codigo === desactivada.codigo) &&
    retencionPorCodigo(conDesactivada, desactivada.codigo) !== null,
);

await pool.end();

if (fallos) {
  console.error(`\n${fallos} prueba(s) fallaron.`);
  process.exit(1);
}
console.log("\nTodo bien.");

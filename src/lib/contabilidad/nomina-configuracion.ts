/**
 * Configuración de nómina (Etapa #1): lo que comparten la pantalla, el
 * servidor y el cálculo. Las tasas viven en `contabilidad.parametro` con sus
 * vigencias; aquí solo se dice qué claves son y cómo se validan.
 */

/** Tasas de la TSS que se editan en Nómina > Configuración, en el orden de la pantalla. */
export const TASAS_NOMINA = [
  { clave: "tss.afp.empleado.tasa", grupo: "afp", quien: "empleado" },
  { clave: "tss.afp.empleador.tasa", grupo: "afp", quien: "empleador" },
  { clave: "tss.sfs.empleado.tasa", grupo: "sfs", quien: "empleado" },
  { clave: "tss.sfs.empleador.tasa", grupo: "sfs", quien: "empleador" },
  { clave: "tss.srl.empleador.tasa", grupo: "riesgo", quien: "empleador" },
  { clave: "tss.infotep.empleador.tasa", grupo: "infotep", quien: "empleador" },
] as const;

export type ClaveTasaNomina = (typeof TASAS_NOMINA)[number]["clave"];

/**
 * Fracción que usa el cálculo de nómina cuando la tasa no tiene cifra en la
 * base. La pantalla la muestra para que un campo vacío no esconda lo que en
 * realidad se está cobrando.
 */
export const TASA_POR_DEFECTO: Record<ClaveTasaNomina, number> = {
  "tss.afp.empleado.tasa": 0.0287,
  "tss.afp.empleador.tasa": 0.071,
  "tss.sfs.empleado.tasa": 0.0304,
  "tss.sfs.empleador.tasa": 0.0709,
  "tss.srl.empleador.tasa": 0.011,
  "tss.infotep.empleador.tasa": 0.01,
};

export function esClaveTasaNomina(valor: string): valor is ClaveTasaNomina {
  return TASAS_NOMINA.some((t) => t.clave === valor);
}

export const FRECUENCIAS_NOMINA = ["mensual", "quincenal"] as const;
export type FrecuenciaNomina = (typeof FRECUENCIAS_NOMINA)[number];

/** Tramo tal como lo edita la pantalla: montos en pesos y tasa en porcentaje, como texto. */
export type TramoIsrEditable = {
  desde: string;
  /** Vacío en el último tramo: «en adelante». */
  hasta: string;
  tasa: string;
  cuota: string;
  excedente: string;
};

export type ErrorTramos =
  | "sin_tramos"
  | "cifra_invalida"
  | "tasa_fuera_de_rango"
  | "hasta_menor"
  | "tramos_desordenados"
  | "ultimo_abierto";

const DECIMAL = /^\d{1,12}(\.\d{1,4})?$/;

/** Texto decimal positivo («416220.01»), o null si no lo es. Sin separador de miles. */
export function decimalValido(valor: string): string | null {
  const limpio = valor.trim().replace(/,/g, "");
  return DECIMAL.test(limpio) ? limpio : null;
}

/**
 * Reglas de una escala: tramos en orden, cada uno empieza donde terminó el
 * anterior (se tolera el centavo de la tabla de la DGII: 867,123.00 →
 * 867,123.01), solo el último queda abierto y la tasa va de 0 a 100.
 */
export function validarTramos(tramos: readonly TramoIsrEditable[]): ErrorTramos | null {
  if (tramos.length === 0) return "sin_tramos";
  for (let i = 0; i < tramos.length; i++) {
    const t = tramos[i];
    const ultimo = i === tramos.length - 1;
    const desde = decimalValido(t.desde);
    const tasa = decimalValido(t.tasa);
    const cuota = decimalValido(t.cuota);
    const excedente = decimalValido(t.excedente);
    const hastaTexto = t.hasta.trim();
    if (!desde || !tasa || !cuota || !excedente) return "cifra_invalida";
    if (Number(tasa) > 100) return "tasa_fuera_de_rango";
    if (ultimo) {
      if (hastaTexto !== "") return "ultimo_abierto";
    } else {
      const hasta = decimalValido(hastaTexto);
      if (!hasta) return "ultimo_abierto";
      if (Number(hasta) <= Number(desde)) return "hasta_menor";
      const siguiente = decimalValido(tramos[i + 1].desde);
      if (!siguiente) return "cifra_invalida";
      const salto = Number(siguiente) - Number(hasta);
      if (salto < 0 || salto > 0.0100001) return "tramos_desordenados";
    }
  }
  return null;
}

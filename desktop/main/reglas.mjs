/**
 * Lo que se puede comprobar en la PC antes de guardar. No sustituye al servidor, que vuelve a validar todo al subir: sirve
 * para que quien registra sin internet se entere del error en el momento y no horas después.
 */

const BILLETES = {
  DOP: [2000, 1000, 500, 200, 100, 50, 25, 10, 5, 1],
  USD: [100, 50, 20, 10, 5, 1, 0.25, 0.1, 0.05, 0.01],
};
export const denominaciones = (moneda) => BILLETES[moneda] ?? BILLETES.DOP;

const centavos = (v) => Math.round(Number(v) * 100);
const deCentavos = (v) => v / 100;

/** «Hoy» en la Fundación, esté como esté el reloj de zona de la PC. */
export const hoyEnRD = (ahora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santo_Domingo" }).format(ahora);

const TIPOS = ["caja_ingreso", "caja_egreso", "caja_chica_gasto", "factura_borrador"];
const esCaja = (tipo) => tipo !== "factura_borrador";

/**
 * Cada caja como está de verdad en este momento: lo que dijo el portal más lo registrado aquí que él aún no cuenta. Sin
 * esto, dos egresos sin internet podrían gastar el mismo billete.
 */
export function cajasAlMomento(copia, cola, sin = null) {
  const cajas = new Map(copia.cajas.map((c) => [c.id, { ...c, saldo: centavos(c.saldo), billetes: new Map(c.desglose.map((d) => [centavos(d.denominacion), d.cantidad])) }]));
  for (const op of cola) {
    const caja = cajas.get(op.datos.cajaId);
    if (!caja || !esCaja(op.tipo) || op.id === sin || op.incluida || op.estado === "atencion") continue;
    const signo = op.tipo === "caja_ingreso" ? 1 : -1;
    caja.saldo += signo * centavos(op.datos.monto);
    for (const d of op.datos.desglose) caja.billetes.set(centavos(d.denominacion), (caja.billetes.get(centavos(d.denominacion)) ?? 0) + signo * d.cantidad);
  }
  return [...cajas.values()].map(({ billetes, ...c }) => ({
    ...c,
    saldo: deCentavos(c.saldo),
    desglose: [...billetes].map(([d, cantidad]) => ({ denominacion: deCentavos(d), cantidad })).sort((a, b) => b.denominacion - a.denominacion),
  }));
}

/** Deja solo los campos conocidos y devuelve la clave del error, o `null`. */
export function revisar({ tipo, datos }, copia, cola, sin = null) {
  if (!TIPOS.includes(tipo)) return "datos_invalidos";
  if (!copia.usuario.puedeRegistrar) return "no_permitido";
  const fecha = esCaja(tipo) ? datos.fecha : datos.fecha_emision;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha ?? "") || (datos.concepto ?? "").trim().length < 2) return "datos_invalidos";
  if (copia.mesesCerrados.includes(fecha.slice(0, 7))) return "periodo_cerrado";

  if (!esCaja(tipo)) {
    if (!datos.proveedor || !datos.cuenta_gasto_id) return "datos_invalidos";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha_vencimiento ?? "") || datos.fecha_vencimiento < fecha) return "datos_invalidos";
    if (!(Number(datos.subtotal) > 0)) return "monto_invalido";
    if (datos.moneda === "USD" && !(Number(datos.tasa) > 0)) return "tasa_requerida";
    if (datos.ncf && !/^(B\d{10}|E\d{12})$/.test(datos.ncf)) return "ncf_invalido";
    return null;
  }

  const caja = cajasAlMomento(copia, cola, sin).find((c) => c.id === datos.cajaId);
  if (!caja || (caja.tipo === "caja_chica") !== (tipo === "caja_chica_gasto")) return "no_encontrada";
  if (tipo !== "caja_chica_gasto" && !caja.abierta) return "caja_cerrada";
  if (tipo === "caja_chica_gasto" && !caja.desgloseListo) return "desglose_requerido";
  if (!(Number(datos.monto) > 0)) return "datos_invalidos";
  if (tipo !== "caja_chica_gasto" && !datos.cuentaId) return "datos_invalidos";
  if (tipo === "caja_chica_gasto" && (datos.entregadoA ?? "").trim().length < 2) return "entregado_requerido";

  const validas = denominaciones(caja.moneda).map(centavos);
  if (!Array.isArray(datos.desglose) || datos.desglose.some((d) => !validas.includes(centavos(d.denominacion)) || !Number.isInteger(d.cantidad) || d.cantidad < 1)) return "desglose_no_coincide";
  if (datos.desglose.reduce((t, d) => t + centavos(d.denominacion) * d.cantidad, 0) !== centavos(datos.monto)) return "desglose_no_coincide";
  if (tipo === "caja_ingreso") return null;
  if (centavos(caja.saldo) < centavos(datos.monto)) return "saldo_insuficiente";
  const hay = new Map(caja.desglose.map((d) => [centavos(d.denominacion), d.cantidad]));
  return datos.desglose.some((d) => d.cantidad > (hay.get(centavos(d.denominacion)) ?? 0)) ? "denominacion_insuficiente" : null;
}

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

const CLASICOS = ["caja_ingreso", "caja_egreso", "caja_chica_gasto", "factura_borrador"];
/** Lo que esta persona puede registrar. Una copia guardada antes de que hubiera más clases no trae la lista. */
export const permitidos = (copia) => copia.usuario.puede ?? (copia.usuario.puedeRegistrar ? CLASICOS : []);

const MUEVE_CAJA = ["caja_ingreso", "caja_egreso", "caja_chica_gasto", "combustible"];
const esFecha = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f ?? "");
const largo = (v, n) => String(v ?? "").trim().length >= n;

/** Los del portal más los anotados aquí que él aún no cuenta, para poder usarlos ya en una factura. */
export function proveedoresAlMomento(copia, cola) {
  const suyos = new Set(copia.proveedores.map((p) => p.id));
  const nuevos = cola.filter((o) => o.tipo === "proveedor" && !suyos.has(o.id)).map(({ id, datos }) => ({ ...datos, id, dias: Number(datos.condiciones) || 0, actividad: datos.actividad_economica }));
  return [...copia.proveedores, ...nuevos].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/**
 * Cada caja como está de verdad en este momento: lo que dijo el portal más lo registrado aquí que él aún no cuenta. Sin
 * esto, dos egresos sin internet podrían gastar el mismo billete.
 */
export function cajasAlMomento(copia, cola, sin = null) {
  const cajas = new Map(copia.cajas.map((c) => [c.id, { ...c, saldo: centavos(c.saldo), billetes: new Map(c.desglose.map((d) => [centavos(d.denominacion), d.cantidad])) }]));
  for (const op of cola) {
    const caja = cajas.get(op.datos.cajaId);
    if (!caja || !MUEVE_CAJA.includes(op.tipo) || op.id === sin || op.incluida || op.estado === "atencion") continue;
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

/** Devuelve la clave del error, o `null`. */
export function revisar({ tipo, datos }, copia, cola, sin = null) {
  if (!permitidos(copia).includes(tipo)) return "no_permitido";
  return REVISAR[tipo]?.(datos, copia, cola, sin, tipo) ?? null;
}

const cerrado = (fecha, copia) => (!esFecha(fecha) ? "datos_invalidos" : copia.mesesCerrados.includes(fecha.slice(0, 7)) ? "periodo_cerrado" : null);

/** El efectivo que se mueve cuadra con el monto y, si sale, está en la caja. */
function efectivo(datos, caja, sale) {
  const validas = denominaciones(caja.moneda).map(centavos);
  if (!Array.isArray(datos.desglose) || datos.desglose.some((d) => !validas.includes(centavos(d.denominacion)) || !Number.isInteger(d.cantidad) || d.cantidad < 1)) return "desglose_no_coincide";
  if (datos.desglose.reduce((t, d) => t + centavos(d.denominacion) * d.cantidad, 0) !== centavos(datos.monto)) return "desglose_no_coincide";
  if (!sale) return null;
  if (centavos(caja.saldo) < centavos(datos.monto)) return "saldo_insuficiente";
  const hay = new Map(caja.desglose.map((d) => [centavos(d.denominacion), d.cantidad]));
  return datos.desglose.some((d) => d.cantidad > (hay.get(centavos(d.denominacion)) ?? 0)) ? "denominacion_insuficiente" : null;
}

const NCF = /^(B\d{10}|E\d{12})$/;

function deCaja(datos, copia, cola, sin, tipo) {
  const chica = tipo === "caja_chica_gasto";
  if (!largo(datos.concepto, 2)) return "datos_invalidos";
  const mes = cerrado(datos.fecha, copia);
  if (mes) return mes;
  const caja = cajasAlMomento(copia, cola, sin).find((c) => c.id === datos.cajaId);
  if (!caja || (caja.tipo === "caja_chica") !== chica) return "no_encontrada";
  if (!chica && !caja.abierta) return "caja_cerrada";
  if (chica && !caja.desgloseListo) return "desglose_requerido";
  if (!(Number(datos.monto) > 0) || (!chica && !datos.cuentaId)) return "datos_invalidos";
  if (chica && !largo(datos.entregadoA, 2)) return "entregado_requerido";
  return efectivo(datos, caja, tipo !== "caja_ingreso");
}

const REVISAR = {
  caja_ingreso: deCaja,
  caja_egreso: deCaja,
  caja_chica_gasto: deCaja,

  factura_borrador(datos, copia) {
    if (!largo(datos.concepto, 2)) return "datos_invalidos";
    const mes = cerrado(datos.fecha_emision, copia);
    if (mes) return mes;
    if (!datos.proveedor || !datos.cuenta_gasto_id) return "datos_invalidos";
    if (!esFecha(datos.fecha_vencimiento) || datos.fecha_vencimiento < datos.fecha_emision) return "datos_invalidos";
    if (!(Number(datos.subtotal) > 0)) return "monto_invalido";
    if (datos.moneda === "USD" && !(Number(datos.tasa) > 0)) return "tasa_requerida";
    return datos.ncf && !NCF.test(datos.ncf) ? "ncf_invalido" : null;
  },

  solicitud_pago(datos) {
    if (!largo(datos.titulo, 1)) return "datos_invalidos";
    if (!(Number(datos.monto) > 0)) return "monto_invalido";
    return datos.fecha && (!esFecha(datos.fecha) || datos.fecha < hoyEnRD()) ? "fecha_pasada" : null;
  },

  donacion(datos, copia) {
    if (!datos.tercero || !datos.fondo) return "datos_invalidos";
    if (!(Number(datos.monto) > 0)) return "monto_invalido";
    if (datos.moneda === "USD" && !(Number(datos.tasa) > 0)) return "tasa_requerida";
    if (datos.clase === "especie" ? !largo(datos.descripcion, 1) : !datos.bancoId) return "datos_invalidos";
    return cerrado(datos.fecha, copia);
  },

  combustible(datos, copia, cola, sin) {
    if (!datos.chofer) return "chofer_invalido";
    const mes = cerrado(datos.fecha, copia);
    if (mes) return mes;
    if (datos.fecha > hoyEnRD()) return "fecha_invalida";
    if (!(Number(datos.galones) > 0 && Number(datos.galones) < 200)) return "galones_invalidos";
    if (!(Number(datos.monto) > 0)) return "monto_invalido";
    if (datos.odometro && !/^\d{1,7}$/.test(datos.odometro)) return "odometro_invalido";
    if (datos.ncf && !NCF.test(datos.ncf)) return "ncf_invalido";
    if (datos.bancoId) return null;
    const caja = cajasAlMomento(copia, cola, sin).find((c) => c.id === datos.cajaId);
    if (!caja || caja.moneda !== "DOP") return "origen_invalido";
    if (caja.tipo === "caja" && !caja.abierta) return "caja_cerrada";
    if (!caja.desgloseListo) return "desglose_requerido";
    return efectivo(datos, caja, true);
  },

  proveedor(datos, copia, cola, sin) {
    if (!largo(datos.nombre, 1) || !largo(datos.actividad_economica, 1) || !largo(datos.direccion, 1) || !datos.tipo || !datos.proposito) return "datos_invalidos";
    if (!/^\d{1,3}$/.test(datos.condiciones ?? "") || Number(datos.condiciones) > 365) return "datos_invalidos";
    const limpia = (v) => String(v ?? "").replace(/[\s-]/g, "");
    if (!/^(\d{9}|\d{11})$/.test(limpia(datos.identificacion))) return "identificacion_invalida";
    return proveedoresAlMomento(copia, cola).some((p) => p.id !== sin && limpia(p.identificacion) === limpia(datos.identificacion)) ? "identificacion_repetida" : null;
  },

  asiento_borrador(datos, copia) {
    if (!largo(datos.concepto, 3)) return "datos_invalidos";
    const mes = cerrado(datos.fecha, copia);
    if (mes) return mes;
    const lineas = datos.lineas ?? [];
    if (lineas.length < 2) return "pocas_lineas";
    let suma = 0;
    for (const l of lineas) {
      const [debe, haber] = [centavos(l.debe || 0), centavos(l.haber || 0)];
      if (!l.cuenta_id) return "cuenta_requerida";
      if (!(debe >= 0 && haber >= 0)) return "monto_invalido";
      if (debe > 0 === haber > 0) return debe > 0 ? "linea_ambos_lados" : "linea_vacia";
      suma += debe - haber;
    }
    return suma === 0 ? null : "descuadrado";
  },
};

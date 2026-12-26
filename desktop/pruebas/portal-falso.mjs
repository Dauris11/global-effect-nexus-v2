import { randomUUID } from "node:crypto";

/** Un portal de mentira con las mismas respuestas que `/api/escritorio/*`, para probar cortes sin tocar la base real. */
export const CAJA = "11111111-1111-4111-8111-111111111111";
export const CHICA = "22222222-2222-4222-8222-222222222222";

export function portalFalso() {
  const p = {
    red: true,
    persona: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    negar: null,
    /** Corta justo después de registrar: el caso que duplicaría dinero. */
    perderRespuesta: false,
    rechazar: null,
    saldo: 5000,
    movimientos: [],
    vistas: new Map(),
    pedidos: 0,
  };
  const copia = () => ({
    formato: 1,
    usuario: { id: p.persona, nombre: "Contable de prueba", puedeRegistrar: true },
    cajas: [
      { id: CAJA, nombre: "Caja #1", tipo: "caja", moneda: "DOP", saldo: p.saldo, abierta: true, desgloseListo: true, desglose: [{ denominacion: 1000, cantidad: Math.floor(p.saldo / 1000) }] },
      { id: CHICA, nombre: "Caja chica", tipo: "caja_chica", moneda: "DOP", saldo: 1000, abierta: false, desgloseListo: true, desglose: [{ denominacion: 500, cantidad: 2 }] },
    ],
    cuentas: { ingreso: [{ id: "i", nombre: "Aportes", codigo: "4.1" }], egreso: [{ id: "e", nombre: "Servicios", codigo: "5.1" }], gastoCaja: [{ id: "g", nombre: "Limpieza", codigo: "5.2" }], gastoFactura: [{ id: "f", nombre: "Materiales" }] },
    retenciones: [],
    proveedores: [{ id: "p", nombre: "Suplidora del Valle", identificacion: "000", dias: 30 }],
    mesesCerrados: ["2026-01"],
    movimientos: p.movimientos,
    facturas: [],
  });
  p.pedir = async (ruta, { metodo = "GET", cabeceras = {}, cuerpo } = {}) => {
    p.pedidos++;
    if (!p.red) throw new Error("sin red");
    if (p.negar) return { codigo: 401, cabeceras: new Headers(), json: { error: p.negar } };
    if (metodo === "GET") {
      const version = `"${p.persona}-${p.movimientos.length}-${p.saldo}"`;
      return cabeceras["x-version-copia"] === version ? { codigo: 204, cabeceras: new Headers(), json: null } : { codigo: 200, cabeceras: new Headers({ "x-version-copia": version }), json: copia() };
    }
    if (cuerpo.usuarioId !== p.persona) return { codigo: 409, cabeceras: new Headers(), json: { error: "otra_persona" } };
    const respuestas = cuerpo.operaciones.map((o) => {
      if (p.vistas.has(o.id)) return p.vistas.get(o.id);
      if (p.rechazar) return { id: o.id, estado: "rechazada", error: p.rechazar };
      const numero = p.movimientos.length + 100;
      p.saldo += (o.tipo === "caja_ingreso" ? 1 : -1) * Number(o.datos.monto);
      p.movimientos.push({ id: randomUUID(), numero, cajaId: o.datos.cajaId, fecha: o.datos.fecha, tipo: "ingreso", monto: Number(o.datos.monto), concepto: o.datos.concepto, estado: "pendiente" });
      const r = { id: o.id, estado: "aplicada", resultado: { id: o.id, numero } };
      p.vistas.set(o.id, r);
      return r;
    });
    if (p.perderRespuesta) throw new Error("se cortó antes de contestar");
    return { codigo: 200, cabeceras: new Headers(), json: { respuestas } };
  };
  return p;
}

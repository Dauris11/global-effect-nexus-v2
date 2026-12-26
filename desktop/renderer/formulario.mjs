import { el, dinero } from "./app.mjs";
import { t } from "./textos.mjs";

const BILLETES = { DOP: [2000, 1000, 500, 200, 100, 50, 25, 10, 5, 1], USD: [100, 50, 20, 10, 5, 1, 0.25, 0.1, 0.05, 0.01] };
const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santo_Domingo" }).format(new Date());
const masDias = (f, n) => new Date(Date.parse(`${f}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const campo = (etiqueta, control) => el("label", {}, el("span", {}, etiqueta), control);
const lista = (name, opciones, valor, required = true) => {
  const s = el("select", { name, required }, el("option", { value: "" }, required ? t.elige : t.ninguna), ...opciones.map((o) => el("option", { value: o.id ?? o.codigo }, o.nombre)));
  s.value = valor ?? "";
  return s;
};
const entrada = (name, props = {}) => el("input", { name, autocomplete: "off", ...props });

/** Registrar algo nuevo o corregir lo que aún no ha subido. */
export function abrirFormulario(estado, tipo, previa = null) {
  const d = document.querySelector("#formulario");
  const { copia } = estado;
  const v = previa?.datos ?? {};
  const error = el("p", { className: "error", role: "alert", hidden: true });
  const cuerpo = el("div", { className: "campos" });
  const leer = tipo === "factura_borrador" ? factura(cuerpo, copia, v) : caja(cuerpo, copia, tipo, v);
  const guardar = el("button", { type: "submit", className: "principal" }, t.guardar);

  const form = el("form", { method: "dialog", noValidate: false }, el("h2", {}, previa ? `${t.tipo[tipo]} · ${previa.provisional}` : t.tipo[tipo]), cuerpo, error,
    el("div", { className: "pie" }, el("button", { type: "button", className: "suave", onclick: () => d.close() }, t.cancelar), guardar));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    guardar.disabled = true;
    const datos = leer(new FormData(form));
    const r = await (previa ? escritorio.corregir(previa.id, datos) : escritorio.registrar({ tipo, datos })).catch(() => ({ ok: false, error: "error" }));
    guardar.disabled = false;
    if (r.ok) return d.close();
    error.textContent = t.error[r.error] ?? t.error.error;
    error.hidden = false;
  });
  d.replaceChildren(form);
  d.showModal();
}

function caja(cuerpo, copia, tipo, v) {
  const chica = tipo === "caja_chica_gasto";
  const cajas = copia.cajas.filter((c) => (c.tipo === "caja_chica") === chica);
  const [cuentas, etiqueta] = { caja_ingreso: [copia.cuentas.ingreso, t.cuentaIngreso], caja_egreso: [copia.cuentas.egreso, t.cuentaEgreso], caja_chica_gasto: [copia.cuentas.gastoCaja, t.cuentaGasto] }[tipo];
  const elegir = lista("cajaId", cajas, v.cajaId ?? (cajas.length === 1 ? cajas[0].id : ""));
  const conteo = el("fieldset", { className: "billetes" });
  const total = el("output", {});
  const desglose = () => [...conteo.querySelectorAll("input")].map((i) => ({ denominacion: Number(i.dataset.valor), cantidad: Math.trunc(Number(i.value) || 0) })).filter((d) => d.cantidad > 0);
  const suma = () => desglose().reduce((s, d) => s + Math.round(d.denominacion * 100) * d.cantidad, 0) / 100;
  const actual = () => cajas.find((c) => c.id === elegir.value);
  const sumar = () => (total.textContent = `${t.total}: ${dinero(suma(), actual()?.moneda)}`);

  const pintarBilletes = () => {
    const c = actual();
    conteo.hidden = !c;
    if (!c) return;
    const previos = c.id === v.cajaId ? new Map(v.desglose.map((d) => [d.denominacion, d.cantidad])) : new Map();
    const hay = new Map(c.desglose.map((d) => [d.denominacion, d.cantidad]));
    conteo.replaceChildren(el("legend", {}, t.billetes), ...BILLETES[c.moneda].map((b) => {
      const n = entrada("", { type: "number", min: 0, step: 1, placeholder: "0", value: previos.get(b) ?? "", oninput: sumar });
      n.dataset.valor = b;
      return el("label", {}, el("span", {}, dinero(b, c.moneda).replace(/\.00$/, "")), n, tipo !== "caja_ingreso" && el("small", {}, t.hay(hay.get(b) ?? 0)));
    }), total);
    sumar();
  };
  elegir.onchange = pintarBilletes;

  cuerpo.append(
    campo(t.caja, elegir),
    campo(t.fecha, entrada("fecha", { type: "date", required: true, value: v.fecha ?? hoy() })),
    campo(etiqueta, lista("cuentaId", cuentas, v.cuentaId, !chica)),
    ...(chica ? [campo(t.entregadoA, entrada("entregadoA", { required: true, maxLength: 160, value: v.entregadoA ?? "" })), campo(t.comprobante, entrada("comprobante", { maxLength: 40, value: v.comprobante ?? "" }))] : []),
    campo(t.concepto, entrada("concepto", { required: true, minLength: 2, maxLength: 200, value: v.concepto ?? "" })),
    conteo);
  pintarBilletes();
  // El monto sale del conteo: no puede haber uno que no cuadre con el otro.
  return (f) => ({ cajaId: f.get("cajaId"), cuentaId: f.get("cuentaId"), fecha: f.get("fecha"), concepto: f.get("concepto").trim(), monto: suma(), desglose: desglose(), ...(chica && { entregadoA: f.get("entregadoA").trim(), comprobante: f.get("comprobante").trim().toUpperCase() }) });
}

function factura(cuerpo, copia, v) {
  const proveedor = lista("proveedor", copia.proveedores, v.proveedor);
  const emision = entrada("fecha_emision", { type: "date", required: true, value: v.fecha_emision ?? hoy() });
  const vence = entrada("fecha_vencimiento", { type: "date", required: true, value: v.fecha_vencimiento ?? hoy() });
  const moneda = lista("moneda", [{ id: "DOP", nombre: "RD$" }, { id: "USD", nombre: "US$" }], v.moneda ?? "DOP");
  const tasa = campo(t.tasa, entrada("tasa", { type: "number", step: "0.0001", min: 0, value: v.tasa ?? "" }));
  const poner = () => {
    const dias = copia.proveedores.find((p) => p.id === proveedor.value)?.dias ?? 0;
    if (emision.value) vence.value = masDias(emision.value, dias);
  };
  proveedor.onchange = emision.onchange = poner;
  const mostrarTasa = () => (tasa.hidden = moneda.value !== "USD");
  moneda.onchange = mostrarTasa;
  mostrarTasa();
  const de = (impuesto) => copia.retenciones.filter((r) => r.impuesto === impuesto);

  cuerpo.append(
    campo(t.proveedor, proveedor), campo(t.ncf, entrada("ncf", { maxLength: 13, value: v.ncf ?? "" })),
    campo(t.emision, emision), campo(t.vencimiento, vence),
    campo(t.moneda, moneda), tasa,
    campo(t.subtotal, entrada("subtotal", { type: "number", step: "0.01", min: "0.01", required: true, value: v.subtotal ?? "" })),
    campo(t.cuentaFactura, lista("cuenta_gasto_id", copia.cuentas.gastoFactura, v.cuenta_gasto_id)),
    campo(t.isr, lista("tipo_retencion_isr", de("isr"), v.tipo_retencion_isr, false)), campo(t.retItbis, lista("tipo_retencion_itbis", de("itbis"), v.tipo_retencion_itbis, false)),
    campo(t.concepto, entrada("concepto", { required: true, minLength: 2, maxLength: 200, value: v.concepto ?? "" })),
    el("label", { className: "marca" }, entrada("exento_itbis", { type: "checkbox", value: "1", checked: v.exento_itbis === "1" }), el("span", {}, t.exento)),
    el("p", { className: "meta ancho" }, t.borrador));
  return (f) => ({ ...Object.fromEntries([...f].map(([k, x]) => [k, String(x).trim()])), ncf: f.get("ncf").trim().toUpperCase(), exento_itbis: f.get("exento_itbis") ? "1" : "0" });
}

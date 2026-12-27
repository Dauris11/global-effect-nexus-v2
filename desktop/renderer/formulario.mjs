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
  const leer = CAMPOS[tipo](cuerpo, copia, v, tipo);
  const foto = CON_FOTO.includes(tipo) ? campoFoto(cuerpo, v.adjunto) : null;
  const guardar = el("button", { type: "submit", className: "principal" }, t.guardar);

  const form = el("form", { method: "dialog", noValidate: false }, el("h2", {}, previa ? `${t.tipo[tipo]} · ${previa.provisional}` : t.tipo[tipo]), cuerpo, error,
    el("div", { className: "pie" }, el("button", { type: "button", className: "suave", onclick: () => d.close() }, t.cancelar), guardar));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    guardar.disabled = true;
    const datos = leer(new FormData(form));
    const imagen = await foto?.leer().catch(() => "mala");
    const r = imagen === "mala" ? { ok: false, error: "foto_invalida" } : await (previa ? escritorio.corregir(previa.id, datos, imagen) : escritorio.registrar({ tipo, datos, foto: imagen })).catch(() => ({ ok: false, error: "error" }));
    guardar.disabled = false;
    if (r.ok) return d.close();
    error.textContent = t.error[r.error] ?? t.error.error;
    error.hidden = false;
    error.scrollIntoView({ block: "nearest" });
  });
  d.replaceChildren(form);
  d.showModal();
}

/** El conteo de billetes y monedas de una caja. El monto sale de aquí: no puede haber uno que no cuadre con el otro. */
function contador(actual, v, sale) {
  const caja = el("fieldset", { className: "billetes" });
  const total = el("output", {});
  const desglose = () => [...caja.querySelectorAll("input")].map((i) => ({ denominacion: Number(i.dataset.valor), cantidad: Math.trunc(Number(i.value) || 0) })).filter((d) => d.cantidad > 0);
  const suma = () => desglose().reduce((s, d) => s + Math.round(d.denominacion * 100) * d.cantidad, 0) / 100;
  const sumar = () => (total.textContent = `${t.total}: ${dinero(suma(), actual()?.moneda)}`);
  const pintar = () => {
    const c = actual();
    caja.hidden = !c;
    if (!c) return caja.replaceChildren();
    const previos = c.id === v.cajaId ? new Map(v.desglose.map((d) => [d.denominacion, d.cantidad])) : new Map();
    const hay = new Map(c.desglose.map((d) => [d.denominacion, d.cantidad]));
    caja.replaceChildren(el("legend", {}, t.billetes), ...BILLETES[c.moneda].map((b) => {
      const n = entrada("", { type: "number", min: 0, step: 1, placeholder: "0", value: previos.get(b) ?? "", oninput: sumar });
      n.dataset.valor = b;
      return el("label", {}, el("span", {}, dinero(b, c.moneda).replace(/\.00$/, "")), n, sale && el("small", {}, t.hay(hay.get(b) ?? 0)));
    }), total);
    sumar();
  };
  return { caja, desglose, suma, pintar };
}

function caja(cuerpo, copia, v, tipo) {
  const chica = tipo === "caja_chica_gasto";
  const cajas = copia.cajas.filter((c) => (c.tipo === "caja_chica") === chica);
  const [cuentas, etiqueta] = { caja_ingreso: [copia.cuentas.ingreso, t.cuentaIngreso], caja_egreso: [copia.cuentas.egreso, t.cuentaEgreso], caja_chica_gasto: [copia.cuentas.gastoCaja, t.cuentaGasto] }[tipo];
  const elegir = lista("cajaId", cajas, v.cajaId ?? (cajas.length === 1 ? cajas[0].id : ""));
  const conteo = contador(() => cajas.find((c) => c.id === elegir.value), v, tipo !== "caja_ingreso");
  elegir.onchange = conteo.pintar;

  cuerpo.append(
    campo(t.caja, elegir),
    campo(t.fecha, entrada("fecha", { type: "date", required: true, value: v.fecha ?? hoy() })),
    campo(etiqueta, lista("cuentaId", cuentas, v.cuentaId, !chica)),
    ...(chica ? [campo(t.entregadoA, entrada("entregadoA", { required: true, maxLength: 160, value: v.entregadoA ?? "" })), campo(t.comprobante, entrada("comprobante", { maxLength: 40, value: v.comprobante ?? "" }))] : []),
    campo(t.concepto, entrada("concepto", { required: true, minLength: 2, maxLength: 200, value: v.concepto ?? "" })),
    conteo.caja);
  conteo.pintar();
  return (f) => ({ cajaId: f.get("cajaId"), cuentaId: f.get("cuentaId"), fecha: f.get("fecha"), concepto: f.get("concepto").trim(), monto: conteo.suma(), desglose: conteo.desglose(), ...(chica && { entregadoA: f.get("entregadoA").trim(), comprobante: f.get("comprobante").trim().toUpperCase() }) });
}

const numero = (name, valor, props = {}) => entrada(name, { type: "number", step: "0.01", min: "0.01", value: valor ?? "", ...props });
const textos = (f) => Object.fromEntries([...f].filter(([k, x]) => k && typeof x === "string").map(([k, x]) => [k, x.trim()]));
/** Un campo que sale o se esconde; escondido no obliga ni viaja. */
const mostrar = (etiqueta, si) => {
  etiqueta.hidden = !si;
  for (const c of etiqueta.querySelectorAll("input, select")) c.disabled = !si;
};

function solicitud(cuerpo, _copia, v) {
  cuerpo.append(
    campo(t.titulo2, entrada("titulo", { required: true, maxLength: 160, value: v.titulo ?? "" })),
    campo(t.montoUSD, numero("monto", v.monto, { required: true })),
    campo(t.paraCuando, entrada("fecha", { type: "date", min: hoy(), value: v.fecha ?? "" })),
    campo(t.detalle, entrada("detalle", { maxLength: 2000, value: v.detalle ?? "" })),
    el("p", { className: "meta ancho" }, t.notaSolicitud));
  return textos;
}

function donacion(cuerpo, copia, v) {
  const fondos = copia.fondos ?? [];
  const clase = lista("clase", [{ id: "efectivo", nombre: t.efectivo }, { id: "especie", nombre: t.especie }], v.clase ?? "efectivo");
  const moneda = lista("moneda", MONEDAS, v.moneda ?? "DOP");
  const tasa = campo(t.tasa, numero("tasa", v.tasa, { step: "0.0001", min: "0.0001", required: true }));
  const banco = campo(t.banco, lista("bancoId", copia.bancos ?? [], v.bancoId));
  const que = campo(t.queRecibio, entrada("descripcion", { required: true, maxLength: 500, value: v.descripcion ?? "" }));
  const ver = () => (mostrar(tasa, moneda.value === "USD"), mostrar(banco, clase.value !== "especie"), mostrar(que, clase.value === "especie"));
  clase.onchange = moneda.onchange = ver;
  cuerpo.append(
    campo(t.donante, lista("tercero", copia.donantes ?? [], v.tercero)), campo(t.fecha, entrada("fecha", { type: "date", required: true, value: v.fecha ?? hoy() })),
    campo(t.clase, clase), banco, que,
    campo(t.moneda, moneda), tasa, campo(t.monto, numero("monto", v.monto, { required: true })),
    campo(t.fondo, lista("fondo", fondos, v.fondo ?? (fondos.length === 1 ? fondos[0].id : ""))),
    campo(t.notas, entrada("notas", { maxLength: 500, value: v.notas ?? "" })),
    el("p", { className: "meta ancho" }, t.notaDonacion));
  ver();
  return textos;
}

function combustible(cuerpo, copia, v) {
  const cajas = copia.cajas.filter((c) => c.moneda === "DOP");
  const bancos = (copia.bancos ?? []).filter((b) => b.moneda === "DOP");
  const origen = lista("origen", [...cajas, ...bancos.map((b) => ({ id: `banco:${b.id}`, nombre: b.nombre }))], v.bancoId ? `banco:${v.bancoId}` : v.cajaId);
  const conteo = contador(() => cajas.find((c) => c.id === origen.value), v, true);
  const monto = campo(t.monto, numero("monto", v.bancoId ? v.monto : "", { required: true }));
  const esBanco = () => origen.value.startsWith("banco:");
  origen.onchange = () => (conteo.pintar(), mostrar(monto, esBanco()));
  cuerpo.append(
    campo(t.chofer, lista("chofer", copia.choferes ?? [], v.chofer)), campo(t.fecha, entrada("fecha", { type: "date", required: true, max: hoy(), value: v.fecha ?? hoy() })),
    campo(t.galones, numero("galones", v.galones, { step: "0.001", min: "0.001", max: "199.999", required: true })), campo(t.odometro, entrada("odometro", { inputMode: "numeric", pattern: "\\d{1,7}", value: v.odometro ?? "" })),
    campo(t.estacion, entrada("estacion", { maxLength: 120, value: v.estacion ?? "" })), campo(t.ncf, entrada("ncf", { maxLength: 13, value: v.ncf ?? "" })),
    campo(t.pagadoCon, origen), monto, campo(t.nota, entrada("nota", { maxLength: 500, value: v.nota ?? "" })),
    conteo.caja);
  origen.onchange();
  return (f) => {
    const { origen: _o, ...d } = textos(f);
    return { ...d, ncf: d.ncf.toUpperCase(), ...(esBanco() ? { bancoId: origen.value.slice(6), cajaId: "", desglose: [] } : { cajaId: origen.value, bancoId: "", monto: conteo.suma(), desglose: conteo.desglose() }) };
  };
}

function proveedor(cuerpo, _copia, v) {
  const texto = (clave, maxLength, required = false, extra = {}) => entrada(clave, { maxLength, required, value: v[clave] ?? "", ...extra });
  cuerpo.append(
    campo(t.tipoPersona, lista("tipo", [{ id: "juridica", nombre: t.juridica }, { id: "fisica", nombre: t.fisica }], v.tipo ?? "juridica")), campo(t.identificacion, texto("identificacion", 15, true)),
    campo(t.nombre, texto("nombre", 160, true)), campo(t.comercial, texto("nombre_comercial", 160)),
    campo(t.proposito, lista("proposito", [{ id: "gasto", nombre: t.paraGasto }, { id: "estudiantes", nombre: t.paraEstudiantes }], v.proposito)), campo(t.actividad, texto("actividad_economica", 300, true)),
    campo(t.direccion, texto("direccion", 300, true)), campo(t.dias, numero("condiciones", v.condiciones ?? "0", { min: 0, max: 365, step: 1, required: true })),
    campo(t.contacto, texto("contacto", 120)), campo(t.telefono, texto("telefono", 40)), campo(t.correo, texto("email", 120, false, { type: "email" })),
    el("p", { className: "meta ancho" }, t.notaProveedor));
  return textos;
}

function asiento(cuerpo, copia, v) {
  const cuentas = (copia.catalogo ?? []).filter((c) => c.usable).map((c) => ({ id: c.id, nombre: `${c.codigo} · ${c.nombre}` }));
  const tabla = el("div", { className: "lineas" });
  const total = el("output", {});
  const leer = () => [...tabla.children].map((n) => ({ cuenta_id: n.querySelector("select").value, debe: n.querySelector(".debe").value, haber: n.querySelector(".haber").value }));
  const sumar = () => {
    const de = (lado) => leer().reduce((s, l) => s + Math.round(Number(l[lado] || 0) * 100), 0) / 100;
    total.textContent = `${t.debe} ${dinero(de("debe"))} · ${t.haber} ${dinero(de("haber"))}`;
    total.className = de("debe") === de("haber") ? "" : "sale";
  };
  const agregar = (l = {}) => {
    const lado = (clase, etiqueta) => numero("", l[clase], { className: clase, placeholder: etiqueta, ariaLabel: etiqueta, oninput: sumar });
    const cuenta = lista("", cuentas, l.cuenta_id);
    cuenta.ariaLabel = t.cuenta;
    const n = el("div", {}, cuenta, lado("debe", t.debe), lado("haber", t.haber), el("button", { type: "button", className: "suave", ariaLabel: t.quitarLinea, title: t.quitarLinea, onclick: () => (tabla.children.length > 2 && n.remove(), sumar()) }, "✕"));
    tabla.append(n);
  };
  for (const l of v.lineas ?? [{}, {}]) agregar(l);
  cuerpo.append(
    campo(t.fecha, entrada("fecha", { type: "date", required: true, value: v.fecha ?? hoy() })), campo(t.concepto, entrada("concepto", { required: true, minLength: 3, maxLength: 200, value: v.concepto ?? "" })),
    el("div", { className: "ancho asiento" }, tabla, el("div", { className: "resumen" }, el("button", { type: "button", className: "suave", onclick: () => agregar() }, t.otraLinea), total)),
    el("p", { className: "meta ancho" }, t.notaAsiento));
  sumar();
  return (f) => ({ fecha: f.get("fecha"), concepto: f.get("concepto").trim(), lineas: leer() });
}

const MAXIMO = 4 * 1024 * 1024;
/** La foto del recibo. Se encoge aquí: la del teléfono pesa más de lo que admite una petición, y sin internet ocupa disco. */
function campoFoto(cuerpo, previa) {
  const archivo = entrada("", { type: "file", accept: "image/*,application/pdf" });
  const nombre = el("span", { className: "meta" }, previa?.nombre ?? t.sinFoto);
  const quitar = el("button", { type: "button", className: "suave", hidden: !previa }, t.quitarFoto);
  let quitada = false;
  archivo.hidden = true;
  archivo.onchange = () => {
    if (!archivo.files[0]) return;
    [quitada, quitar.hidden, nombre.textContent] = [false, false, archivo.files[0].name];
  };
  quitar.onclick = () => ([archivo.value, quitada, quitar.hidden, nombre.textContent] = ["", true, true, t.sinFoto]);
  cuerpo.append(el("div", { className: "ancho foto" }, archivo, el("button", { type: "button", className: "suave", onclick: () => archivo.click() }, t.foto), nombre, quitar));

  /** `undefined`: como estaba. `null`: sin foto. */
  return { leer: async () => {
    const f = archivo.files[0];
    if (!f) return quitada ? null : undefined;
    if (f.type === "application/pdf") {
      if (f.size > MAXIMO) throw new Error("grande");
      return { bytes: new Uint8Array(await f.arrayBuffer()), mime: f.type, nombre: f.name };
    }
    const imagen = await createImageBitmap(f);
    const escala = Math.min(1, 2000 / Math.max(imagen.width, imagen.height));
    const lienzo = new OffscreenCanvas(Math.round(imagen.width * escala), Math.round(imagen.height * escala));
    const dibujo = lienzo.getContext("2d");
    // Un PNG transparente saldría en negro al pasar a JPEG.
    dibujo.fillStyle = "#fff";
    dibujo.fillRect(0, 0, lienzo.width, lienzo.height);
    dibujo.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const jpeg = await lienzo.convertToBlob({ type: "image/jpeg", quality: 0.82 });
    if (jpeg.size > MAXIMO) throw new Error("grande");
    return { bytes: new Uint8Array(await jpeg.arrayBuffer()), mime: "image/jpeg", nombre: `${f.name.replace(/\.[^.]+$/, "")}.jpg` };
  } };
}

function factura(cuerpo, copia, v) {
  const proveedor = lista("proveedor", copia.proveedores, v.proveedor);
  const emision = entrada("fecha_emision", { type: "date", required: true, value: v.fecha_emision ?? hoy() });
  const vence = entrada("fecha_vencimiento", { type: "date", required: true, value: v.fecha_vencimiento ?? hoy() });
  const moneda = lista("moneda", MONEDAS, v.moneda ?? "DOP");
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
  return (f) => ({ ...textos(f), ncf: f.get("ncf").trim().toUpperCase(), exento_itbis: f.get("exento_itbis") ? "1" : "0" });
}

const MONEDAS = [{ id: "DOP", nombre: "RD$" }, { id: "USD", nombre: "US$" }];
const CON_FOTO = ["caja_chica_gasto", "factura_borrador", "combustible"];
const CAMPOS = { caja_ingreso: caja, caja_egreso: caja, caja_chica_gasto: caja, factura_borrador: factura, solicitud_pago: solicitud, donacion, combustible, proveedor, asiento_borrador: asiento };

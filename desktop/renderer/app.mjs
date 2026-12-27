import { idioma, t } from "./textos.mjs";
import { abrirFormulario } from "./formulario.mjs";

const $ = (s) => document.querySelector(s);
let ultimo = null;
let filtro = "cola";

/** Crea un elemento. El texto entra siempre como texto: un concepto con `<script>` se lee, no se ejecuta. */
export function el(etiqueta, props = {}, ...hijos) {
  const n = Object.assign(document.createElement(etiqueta), props);
  n.append(...hijos.filter((h) => h != null && h !== false));
  return n;
}
export const dinero = (v, moneda = "DOP") => new Intl.NumberFormat(idioma === "en" ? "en-US" : "es-DO", { style: "currency", currency: moneda, currencyDisplay: "narrowSymbol" }).format(v).replace(/^\$/, moneda === "USD" ? "US$" : "RD$");
const dia = (f) => new Intl.DateTimeFormat(idioma, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${f}T00:00:00Z`));

function resumen(e) {
  if (["en_linea", "sin_conexion", "sin_servicio", "comprobando"].includes(e.conexion)) {
    if (e.cuenta.atencion) return ["atencion", t.atencion(e.cuenta.atencion)];
    if (e.conexion === "sin_conexion" || e.conexion === "sin_servicio") return ["sin", [t.conexion[e.conexion], e.cuenta.pendientes && t.porSubir(e.cuenta.pendientes)].filter(Boolean).join(" · ")];
    if (e.cuenta.pendientes) return ["subiendo", t.porSubir(e.cuenta.pendientes)];
  }
  return [e.conexion === "en_linea" ? "bien" : "sin", t.conexion[e.conexion]];
}

function fila({ icono, titulo, detalle, nota, monto, estado, acciones }) {
  return el("li", {},
    el("div", { className: "cuerpo" }, el("p", { className: "nombre" }, titulo), el("p", { className: "meta" }, detalle), nota && el("p", { className: "nota" }, nota)),
    el("strong", { className: icono === "sale" ? "sale" : "" }, monto),
    estado && el("span", { className: `pastilla ${estado}` }, t.estado[estado]),
    acciones && el("div", { className: "botones" }, ...acciones));
}

function filas(e) {
  const caja = new Map(e.copia.cajas.map((c) => [c.id, c]));
  if (filtro === "movimientos") {
    return e.copia.movimientos.map((m) => fila({ icono: m.tipo === "ingreso" ? "" : "sale", titulo: m.concepto, detalle: [`CJ-${m.numero}`, dia(m.fecha), t.mov[m.tipo] ?? m.tipo, caja.get(m.cajaId)?.nombre].filter(Boolean).join(" · "), monto: dinero(m.monto, caja.get(m.cajaId)?.moneda) }));
  }
  if (filtro === "facturas") {
    return e.copia.facturas.map((f) => fila({ titulo: f.proveedor, detalle: [`FP-${f.numero}`, dia(f.fecha), f.ncf, f.concepto].filter(Boolean).join(" · "), monto: dinero(f.total, f.moneda) }));
  }
  return [...e.cola].reverse().map((o) => {
    const factura = o.tipo === "factura_borrador";
    const numero = o.resultado ? `${factura ? "FP" : "CJ"}-${o.resultado.numero}` : o.provisional;
    return fila({
      icono: o.tipo === "caja_ingreso" ? "" : "sale",
      titulo: o.datos.concepto,
      detalle: [numero, dia(o.datos.fecha ?? o.datos.fecha_emision), t.tipo[o.tipo], factura ? e.copia.proveedores.find((p) => p.id === o.datos.proveedor)?.nombre : caja.get(o.datos.cajaId)?.nombre].filter(Boolean).join(" · "),
      nota: o.distinta ? t.distinta : o.error && (t.error[o.error] ?? t.error.error),
      monto: factura ? dinero(Number(o.datos.subtotal), o.datos.moneda) : dinero(o.datos.monto, caja.get(o.datos.cajaId)?.moneda),
      estado: o.estado,
      acciones: o.estado !== "subida" && [
        el("button", { type: "button", className: "suave", onclick: () => abrirFormulario(ultimo, o.tipo, o) }, t.corregir),
        el("button", { type: "button", className: "suave", onclick: () => descartar(o.id) }, t.descartar),
      ],
    });
  });
}

function descartar(id) {
  const d = $("#pregunta");
  d.replaceChildren(
    el("p", {}, t.descartarPregunta),
    el("div", { className: "pie" },
      el("button", { type: "button", className: "suave", onclick: () => d.close() }, t.cancelar),
      el("button", { type: "button", className: "peligro", onclick: () => void escritorio.descartar(id).finally(() => d.close()) }, t.descartar)));
  d.showModal();
}

function pintar(e) {
  ultimo = e;
  document.body.classList.toggle("mac", escritorio.esMac);
  document.body.classList.toggle("oscuro", e.oscuro);
  $("#vistas").replaceChildren(...["portal", "registro"].map((v) => el("button", { type: "button", ariaPressed: String(e.vista === v), onclick: () => escritorio.ver(v) }, t[v])));
  // Un estudiante o un docente también puede usar la app: para quien no lleva contabilidad es solo el portal.
  const soloPortal = e.conexion === "sin_permiso" && e.vista === "portal" && !(e.cuenta.pendientes + e.cuenta.atencion);
  $("#vistas").hidden = $("#estado").hidden = soloPortal;
  const [clase, texto] = resumen(e);
  Object.assign($("#estado"), { className: clase, textContent: e.sincronizando && clase === "subiendo" ? t.subiendo : texto, onclick: () => (e.conexion === "sin_sesion" ? escritorio.ver("portal") : escritorio.sincronizar()) });

  Object.assign($("#nueva"), { hidden: !e.version, textContent: t.version.boton, onclick: () => escritorio.abrirVersion() });

  $("#aviso").hidden = !(e.vista === "portal" && e.conexion === "sin_conexion");
  $("#aviso").replaceChildren(el("span", {}, t.aviso), el("button", { type: "button", onclick: () => escritorio.ver("registro") }, t.seguir));

  const abierto = e.acceso.abierto;
  $("#contenido").hidden = !abierto;
  $("#cerrado").hidden = abierto;
  if (!abierto) {
    if ($("#formulario").open) $("#formulario").close();
    const [titulo, detalle] = t.cerrado[e.acceso.motivo];
    $("#cerrado").replaceChildren(el("h1", {}, titulo), el("p", {}, detalle), e.cuenta.pendientes + e.cuenta.atencion ? el("p", {}, t.faltan(e.cuenta.pendientes + e.cuenta.atencion)) : "", el("button", { type: "button", className: "principal", onclick: () => escritorio.ver("portal") }, t.irPortal));
    return;
  }

  $("#contenido h1").textContent = t.titulo;
  Object.assign($("#completa"), { textContent: t.completa, hidden: e.conexion !== "en_linea", onclick: () => escritorio.completa() });
  $("#cajas").replaceChildren(...e.copia.cajas.map((c) => el("article", {}, el("p", { className: "meta" }, c.nombre), el("strong", {}, dinero(c.saldo, c.moneda)), c.tipo === "caja" && !c.abierta && el("span", { className: "pastilla" }, t.cajaCerrada))));
  $("#acciones").hidden = !e.copia.usuario.puedeRegistrar;
  $("#filtros").replaceChildren(...Object.entries(t.filtro).map(([clave, nombre]) => el("button", { type: "button", role: "tab", ariaSelected: String(filtro === clave), onclick: () => { filtro = clave; pintar(ultimo); } }, clave === "cola" && e.cuenta.pendientes + e.cuenta.atencion ? `${nombre} (${e.cuenta.pendientes + e.cuenta.atencion})` : nombre)));
  const lista = filas(e);
  $("#lista").replaceChildren(...(lista.length ? lista : [el("li", { className: "vacio" }, t.vacio[filtro])]));
}

document.documentElement.lang = idioma;
$("#acciones").replaceChildren(...Object.entries(t.tipo).map(([tipo, nombre]) => el("button", { type: "button", className: "principal", onclick: () => abrirFormulario(ultimo, tipo) }, nombre)));
Object.assign($("#menu"), { hidden: escritorio.esMac, ariaLabel: t.menu, title: t.menu, onclick: () => escritorio.menu() });
$("#menu").append(...[0, 1, 2].map(() => el("i")));

const campo = $("#buscar input");
let buscado = "";
const buscar = (adelante = true) => {
  const texto = campo.value;
  if (!texto) $("#buscar output").textContent = "";
  void escritorio.buscar(texto, texto === buscado, adelante);
  buscado = texto;
};
const cerrarBuscar = () => {
  $("#buscar").hidden = true;
  campo.value = buscado = $("#buscar output").textContent = "";
  void escritorio.buscar("");
};
campo.placeholder = campo.ariaLabel = t.buscar;
campo.oninput = () => buscar();
campo.onkeydown = (e) => e.key === "Enter" && e.shiftKey && (e.preventDefault(), buscar(false));
$("#buscar").onsubmit = (e) => (e.preventDefault(), buscar());
$("#buscar").onkeydown = (e) => e.key === "Escape" && cerrarBuscar();
$("#anterior").onclick = () => buscar(false);
$("#cerrarBuscar").onclick = cerrarBuscar;
for (const [id, nombre] of [["#anterior", t.anterior], ["#siguiente", t.siguiente], ["#cerrarBuscar", t.cerrarBuscar]]) $(id).ariaLabel = $(id).title = nombre;
escritorio.alBuscar(() => {
  $("#buscar").hidden = false;
  campo.focus();
  campo.select();
});
escritorio.alHallar(({ n, de }) => ($("#buscar output").textContent = `${n}/${de}`));

escritorio.alCambiar(pintar);
void escritorio.estado();
// El sistema avisa antes que cualquier reloj: al volver la red se sube en el momento.
addEventListener("online", () => void escritorio.sincronizar());
addEventListener("offline", () => void escritorio.sincronizar());

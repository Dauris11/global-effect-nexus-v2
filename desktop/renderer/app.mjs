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

const PREFIJO = { caja_ingreso: "CJ-", caja_egreso: "CJ-", caja_chica_gasto: "CJ-", factura_borrador: "FP-", solicitud_pago: "#", donacion: "DON-", asiento_borrador: "AS-" };
const SALE = ["caja_egreso", "caja_chica_gasto", "factura_borrador", "solicitud_pago", "combustible"];

const plano = (v) => String(v ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** ¿Alguno de esos datos lleva lo que se escribió? Sin tildes ni mayúsculas. */
const casa = (...valores) => plano(valores.join(" ")).includes(plano($("#filtrar").value.trim()));

function filas(e) {
  const caja = new Map(e.copia.cajas.map((c) => [c.id, c]));
  if (filtro === "movimientos") {
    return e.copia.movimientos.filter((m) => casa(m.concepto, m.numero, m.entregadoA)).map((m) => fila({ icono: m.tipo === "ingreso" ? "" : "sale", titulo: m.concepto, detalle: [`CJ-${m.numero}`, dia(m.fecha), t.mov[m.tipo] ?? m.tipo, caja.get(m.cajaId)?.nombre].filter(Boolean).join(" · "), monto: dinero(m.monto, caja.get(m.cajaId)?.moneda) }));
  }
  if (filtro === "facturas") {
    return e.copia.facturas.filter((f) => casa(f.proveedor, f.concepto, f.ncf, f.numero)).map((f) => fila({ titulo: f.proveedor, detalle: [`FP-${f.numero}`, dia(f.fecha), f.ncf, f.concepto].filter(Boolean).join(" · "), monto: dinero(f.total, f.moneda) }));
  }
  if (filtro === "catalogo") return (e.copia.catalogo ?? []).filter((c) => casa(c.codigo, c.nombre)).map((c) => fila({ titulo: `${c.codigo} · ${c.nombre}`, detalle: c.usable ? "" : t.deGrupo, monto: "" }));
  if (filtro === "proveedores") {
    return e.copia.proveedores.filter((p) => casa(p.nombre, p.identificacion, p.contacto)).map((p) => fila({ titulo: p.nombre, detalle: [p.identificacion, p.contacto, p.telefono, p.email, p.direccion].filter(Boolean).join(" · "), monto: p.dias ? t.credito(p.dias) : t.contado }));
  }
  return [...e.cola].reverse().map((o) => {
    const d = o.datos;
    const numero = o.resultado?.numero ? `${PREFIJO[o.tipo]}${o.resultado.numero}` : o.provisional;
    const nombre = (lista, id) => (lista ?? []).find((x) => x.id === id)?.nombre;
    const cajaOBanco = caja.get(d.cajaId)?.nombre ?? nombre(e.copia.bancos, d.bancoId);
    const [titulo, con, monto] = {
      factura_borrador: () => [d.concepto, nombre(e.copia.proveedores, d.proveedor), dinero(Number(d.subtotal), d.moneda)],
      solicitud_pago: () => [d.titulo, d.detalle, dinero(Number(d.monto), "USD")],
      donacion: () => [nombre(e.copia.donantes, d.tercero) ?? t.tipo.donacion, d.descripcion || cajaOBanco, dinero(Number(d.monto), d.moneda)],
      combustible: () => [[t.tipo.combustible, d.estacion].filter(Boolean).join(" · "), [nombre(e.copia.choferes, d.chofer), cajaOBanco].filter(Boolean).join(" · "), dinero(Number(d.monto))],
      proveedor: () => [d.nombre, d.identificacion, ""],
      asiento_borrador: () => [d.concepto, "", dinero(d.lineas.reduce((s, l) => s + Number(l.debe || 0), 0))],
    }[o.tipo]?.() ?? [d.concepto, cajaOBanco, dinero(d.monto, caja.get(d.cajaId)?.moneda)];
    return fila({
      icono: SALE.includes(o.tipo) ? "sale" : "",
      titulo,
      detalle: [numero, (d.fecha || d.fecha_emision) && dia(d.fecha || d.fecha_emision), t.tipo[o.tipo], con, d.adjunto && t.conFoto].filter(Boolean).join(" · "),
      nota: o.distinta ? t.distinta : o.error && (t.error[o.error] ?? t.error.error),
      monto,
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
  const error = el("p", { className: "error", role: "alert", hidden: true });
  const hacer = async () => {
    const r = await escritorio.descartar(id).catch(() => ({ ok: false, error: "error" }));
    if (r.ok) return d.close();
    [error.textContent, error.hidden] = [t.error[r.error] ?? t.error.error, false];
  };
  d.replaceChildren(
    el("p", {}, t.descartarPregunta), error,
    el("div", { className: "pie" },
      el("button", { type: "button", className: "suave", onclick: () => d.close() }, t.cancelar),
      el("button", { type: "button", className: "peligro", onclick: () => void hacer() }, t.descartar)));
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
  // Una copia guardada por la versión anterior no trae la lista: valen las cuatro de siempre.
  const puede = e.copia.usuario.puede ?? (e.copia.usuario.puedeRegistrar ? ["caja_ingreso", "caja_egreso", "caja_chica_gasto", "factura_borrador"] : []);
  $("#acciones").hidden = !puede.length;
  for (const b of $("#acciones").children) b.hidden = !puede.includes(b.dataset.tipo);
  $("#filtrar").hidden = filtro === "cola";
  $("#filtros").replaceChildren(...Object.entries(t.filtro).map(([clave, nombre]) => el("button", { type: "button", role: "tab", ariaSelected: String(filtro === clave), onclick: () => { filtro = clave; $("#filtrar").value = ""; pintar(ultimo); } }, clave === "cola" && e.cuenta.pendientes + e.cuenta.atencion ? `${nombre} (${e.cuenta.pendientes + e.cuenta.atencion})` : nombre)));
  const lista = filas(e);
  $("#lista").replaceChildren(...(lista.length ? lista : [el("li", { className: "vacio" }, $("#filtrar").value ? t.sinResultados : t.vacio[filtro])]));
}

document.documentElement.lang = idioma;
$("#acciones").replaceChildren(...Object.entries(t.tipo).map(([tipo, nombre]) => {
  const b = el("button", { type: "button", className: "suave", onclick: () => abrirFormulario(ultimo, tipo) }, nombre);
  b.dataset.tipo = tipo;
  return b;
}));
Object.assign($("#filtrar"), { placeholder: t.filtrar, ariaLabel: t.filtrar, oninput: () => pintar(ultimo) });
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

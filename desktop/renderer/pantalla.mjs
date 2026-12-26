import { idioma, t } from "./textos.mjs";

const $ = (s) => document.querySelector(s);
const p = t.pantalla;
let elegida = null;

function boton(f) {
  const b = Object.assign(document.createElement("button"), { type: "button", ariaPressed: "false" });
  const nombre = document.createElement("span");
  // El título de una ventana lo pone cualquier programa: entra siempre como texto.
  nombre.textContent = f.nombre;
  const marco = f.imagen ? Object.assign(document.createElement("img"), { src: f.imagen, alt: "" }) : document.createElement("i");
  b.append(marco, nombre);
  b.onclick = () => {
    elegida = f.id;
    for (const otro of document.querySelectorAll("#fuentes button")) otro.ariaPressed = String(otro === b);
    $("#compartir").disabled = false;
  };
  b.ondblclick = () => pantalla.elegir(f.id);
  return b;
}

document.documentElement.lang = idioma;
$("h1").textContent = p.titulo;
$("#cancelar").textContent = t.cancelar;
$("#compartir").textContent = p.compartir;
$("#cancelar").onclick = () => pantalla.elegir(null);
$("#compartir").onclick = () => pantalla.elegir(elegida);
addEventListener("keydown", (e) => e.key === "Escape" && pantalla.elegir(null));
const fuentes = await pantalla.fuentes();
for (const [nombre, grupo] of [[p.pantallas, fuentes.filter((f) => f.pantalla)], [p.ventanas, fuentes.filter((f) => !f.pantalla)]]) {
  if (!grupo.length) continue;
  const caja = document.createElement("section");
  caja.append(Object.assign(document.createElement("h2"), { textContent: nombre }), ...grupo.map(boton));
  $("#fuentes").append(caja);
}

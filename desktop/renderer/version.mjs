import { idioma, t } from "./textos.mjs";

const $ = (s) => document.querySelector(s);
const v = t.version;
let fijo = {};

function pintar(e) {
  const { fase, avance } = e;
  const bajando = fase === "bajando" || fase === "preparando";
  $("h1").textContent = v.titulo[fase] ?? v.titulo.bajando;
  $("#detalle").textContent = fase === "bajando" ? `${e.version} · ${avance} %` : fase === "lista" ? [v.lista, fijo.mac && v.llavero].filter(Boolean).join(" ") : (v[fase] ?? "");
  const barra = $("progress");
  barra.hidden = !bajando && fase !== "instalando";
  barra.setAttribute("aria-label", v.titulo.bajando);
  // Sin valor la barra se mueve sola: el paso no tiene medida.
  if (fase === "bajando") barra.value = avance;
  else barra.removeAttribute("value");
  $("#despues").textContent = bajando ? v.ocultar : v.despues;
  $("#despues").hidden = fase === "instalando";
  const accion = { lista: v.instalar, manual: v.abrir, error: v.reintentar }[fase];
  $("#hacer").hidden = !accion;
  $("#hacer").textContent = accion ?? "";
  $("#hacer").onclick = () => (fase === "error" ? version.reintentar() : version.instalar());
}

document.documentElement.lang = idioma;
$("#despues").onclick = () => version.cerrar();
addEventListener("keydown", (e) => e.key === "Escape" && version.cerrar());
version.alCambiar(pintar);
fijo = await version.estado();
document.body.classList.toggle("oscuro", fijo.oscuro);
pintar(fijo);

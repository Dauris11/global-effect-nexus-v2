/**
 * Genera las hojas HTML que se entregan fuera del portal, en ~/Downloads (o en la carpeta que se pase):
 *
 *   · Servicios_externos_Portal_GlobalEffect.html — sale de `src/lib/servicios-externos.ts` y `messages/es.json`,
 *     los mismos datos de Configuración › IA y gastos, para que la hoja y la pantalla no se contradigan.
 *   · Voces_de_Elly.html — las muestras de `public/voces`, para oírlas sin entrar al portal.
 *   · Pendientes_Portal_GlobalEffect.html — sale del .txt del mismo nombre en esa carpeta. El .txt no está en el
 *     repositorio porque es público. Si no existe, se omite.
 *
 * Uso: npm run html [-- <carpeta>]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { VOCES_CLOUDFLARE } from "../src/lib/voz.ts";
import { GRUPOS_SERVICIO, PARTES_CLOUDFLARE, PRECIOS_REVISADOS, SERVICIOS_EXTERNOS } from "../src/lib/servicios-externos.ts";

const carpeta = process.argv[2] ?? join(homedir(), "Downloads");
const raiz = join(import.meta.dirname, "..");
const t = JSON.parse(readFileSync(join(raiz, "messages/es.json"), "utf8")).servicios;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const imagen = (ruta) => {
  const ext = ruta.split(".").pop();
  return `data:image/${ext === "svg" ? "svg+xml" : ext};base64,${readFileSync(join(raiz, "public", ruta)).toString("base64")}`;
};
const fecha = (iso) =>
  new Intl.DateTimeFormat("es", { dateStyle: "long", timeZone: "America/Santo_Domingo" }).format(new Date(iso));

const CSS = `*{box-sizing:border-box;margin:0}body{font:16px/1.5 "Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif;color:#171A1D;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
main{max-width:1120px;margin:0 auto;padding:48px 32px 64px}main.angosta{max-width:860px}header img{height:40px;display:block;margin-bottom:28px}h1{font-size:34px;line-height:1.2;letter-spacing:-.02em;text-wrap:balance}
header p{margin-top:8px;color:#4d565e;max-width:65ch}h2{font-size:21px;margin:40px 0 12px;break-after:avoid}h2 span{color:#5d6870;font-weight:500}h3{font-size:16px;margin:24px 0 4px;break-after:avoid}
.r{display:grid;grid-template-columns:auto 1fr;gap:12px 48px;align-items:center;margin:32px 0 8px;padding:28px 32px;border-radius:16px;background:#eef7fa}.r b{display:block;font-size:44px;line-height:1.1;letter-spacing:-.02em;color:#156f8c}.r small{font-size:15px;color:#33464f}.r ul{padding:0;list-style:none}.r li{display:flex;justify-content:space-between;gap:24px;padding:6px 0;border-bottom:1px solid #cfe5ed}.r li:last-child{border:0}
.caja{margin:28px 0 8px;padding:22px 28px;border-radius:16px;background:#eef7fa}.caja h2{margin:0 0 8px}.caja ol{padding-left:22px}.caja li{padding:3px 0}
table{width:100%;border-collapse:collapse;table-layout:fixed}thead th{font-size:13px;color:#4d565e;font-weight:600;text-align:left;padding:8px 12px;border-bottom:2px solid #d3d9df}tbody th,td{padding:12px;text-align:left;border-bottom:1px solid #e4e8eb;font-size:15px}thead th:first-child,tbody th{padding-left:0;width:26%}tbody th{font-weight:600}tr{break-inside:avoid}
.s{display:flex;align-items:center;gap:12px}.l{flex:none;width:42px;height:42px;display:grid;place-items:center;border:1px solid #e4e8eb;border-radius:12px;background:#fff}.l img{object-fit:contain}.c{font-weight:500}
.p{padding:0;list-style:none}.p>li{display:flex;gap:14px;padding:12px 0;border-bottom:1px solid #e4e8eb;break-inside:avoid}.m{flex:none;width:20px;height:20px;margin:2px 0 0;accent-color:#156f8c;cursor:pointer}.hecho strong{color:#4d565e;font-weight:500}
.p strong{font-weight:600}.p p{color:#3c454c}.p ol,.p ul.d{margin-top:4px;padding-left:22px;color:#3c454c}.v{display:inline-block;margin-left:8px;padding:1px 9px;border-radius:99px;font-size:12px;font-weight:600;background:#e3f1f6;color:#0f5a72;white-space:nowrap}.v.a{background:#eceff1;color:#4d565e}
footer{margin-top:36px;font-size:14px;color:#4d565e;max-width:80ch}
@media(max-width:760px){main{padding:28px 18px}h1{font-size:27px}.r{grid-template-columns:1fr;padding:22px}thead{display:none}table,tbody,tr,tbody th,td{display:block;width:100%!important}tr{padding:14px 0;border-bottom:1px solid #d3d9df}tbody th,td{border:0;padding:4px 0}td::before{content:attr(data-t);display:block;font-size:13px;color:#5d6870}.s{margin-bottom:6px}}
@media print{@page{size:letter;margin:14mm}main,main.angosta{padding:0;max-width:none}body{font-size:13px}tbody th,td{font-size:12px;padding:7px 8px}h1{font-size:26px}h2{margin:24px 0 8px}.p>li{padding:7px 0}}`;

function pagina(titulo, bajada, cuerpo, clase = "") {
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)}</title><style>${CSS}</style></head>
<body><main class="${clase}"><header><img src="${imagen("logo.webp")}" alt="Fundación Global Effect"><h1>${esc(titulo)}</h1><p>${esc(bajada)}</p></header>
${cuerpo}</main></body></html>\n`;
}

// ── Servicios ────────────────────────────────────────────────────────────────
const trazo = (d) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#156f8c" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONO = {
  push: trazo('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a2 2 0 0 0 3.4 0"/>'),
  rnc: trazo('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
  mapas: trazo('<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
};
/** No tiene cuenta ni clave que administrar, por eso no sale en la pantalla; en una lista de dependencias sí cuenta. */
const SOLO_EN_LA_HOJA = {
  name: "Google Maps y Google Fonts",
  purpose: "Mapa incrustado y letra de los correos",
  cost: "Gratis con el uso actual",
  missing: "Se usa el otro mapa y la letra del equipo",
};
/**
 * Cómo está cada uno en el portal publicado. Se anota a mano al comprobarlo: esta hoja se genera en una Mac, que no
 * tiene las mismas claves que Vercel. Al cambiar algo, se cambia también la fecha.
 */
const ESTADO_REVISADO = "2027-01-02";
const ESTADO = {
  supabase: "Funciona. Falta contratar el plan Pro",
  vercel: "Funciona. Falta confirmar si sirve el plan gratis",
  cloudflare: "Conectado. Falta el saldo para Claude",
  ionos: "Falta saber quién lo administra y poner los registros",
  resend: "Solo entrega al dueño de la cuenta. Falta verificar el dominio",
  tasareal: "Clave puesta. Falta probarlo",
  google: "Encendido. Falta probarlo con una cuenta",
  github: "Funciona",
  esri: "No necesita clave",
  push: "Claves puestas. Falta probarlo en un teléfono",
  rnc: "No necesita clave",
};
const PARTES = {
  claude: ["Según el uso, con saldo de Cloudflare", "Falta recargar el saldo. Mientras, Elly usa los servicios de prueba (Groq, Gemini y OpenAI)"],
  voz: ["Gratis con el uso actual", "Pase puesto en Vercel. Falta oírla en el portal publicado"],
  video: ["Gratis hasta 1,000 GB al mes. Después, US$0.05 por GB", "Funciona"],
  turn: ["Gratis: comparte los 1,000 GB del video", "Falta crearlo"],
  turnstile: ["Gratis", "Falta crearlo"],
};
const FALTA = [
  "Recargar US$10 en Cloudflare, unos US$10.50 con la comisión, para que Elly responda con Claude.",
  "Oír a Estrella y a Luna en el portal publicado. Después, quitar ElevenLabs, que solo queda de respaldo, y dar de baja la cuenta.",
  "Preguntar a Vercel si la Fundación puede usar el plan gratis. Si no, contratar Pro.",
  "Contratar Supabase Pro.",
  "Confirmar quién administra el dominio y poner en IONOS los registros de Vercel y de Resend.",
];
const fila = (logo, i, estado) =>
  `<tr><th scope="row"><div class="s"><span class="l">${logo}</span>${esc(i.name)}</div></th><td data-t="Para qué se usa">${esc(i.purpose)}</td><td data-t="Costo" class="c">${esc(i.cost)}</td><td data-t="Si falta">${esc(i.missing)}</td><td data-t="Estado">${esc(estado)}</td></tr>`;

function servicios() {
  const fijos = SERVICIOS_EXTERNOS.filter((s) => "mensualUsd" in s);
  const total = fijos.reduce((n, s) => n + s.mensualUsd, 0);
  const secciones = GRUPOS_SERVICIO.map((g) => {
    const filas = SERVICIOS_EXTERNOS.filter((s) => s.grupo === g).map((s) =>
      fila(s.logo ? `<img src="${imagen(`servicios/${s.logo}`)}" alt="" width="24" height="24">` : ICONO[s.clave], t.items[s.clave], ESTADO[s.clave]),
    );
    if (g === "gratis") filas.push(fila(ICONO.mapas, SOLO_EN_LA_HOJA, "No necesita clave"));
    return `<section><h2>${esc(t.groups[g])} <span>${filas.length}</span></h2><table><thead><tr><th>Servicio</th><th>Para qué se usa</th><th>Costo</th><th>Si falta</th><th>Estado</th></tr></thead><tbody>${filas.join("")}</tbody></table></section>`;
  });
  const partes = PARTES_CLOUDFLARE.map((p) => `<tr><th scope="row">${esc(t.partes[p])}</th><td data-t="Costo" class="c">${esc(PARTES[p][0])}</td><td data-t="Estado">${esc(PARTES[p][1])}</td></tr>`);
  // Tras los de pago, que es donde está la fila de Cloudflare.
  secciones.splice(1, 0, `<section><h2>Qué se usa de Cloudflare <span>${partes.length}</span></h2><table><thead><tr><th>Parte</th><th>Costo</th><th>Estado</th></tr></thead><tbody>${partes.join("")}</tbody></table></section>`);
  const lineas = [
    ...fijos.map((s) => [t.items[s.clave].name, `US$${s.mensualUsd}`]),
    ["Dominio globaleffect.org", "Pago anual"],
    ["Cloudflare, por Claude", "Según el uso"],
  ];
  return pagina(
    "Servicios externos del Portal GlobalEffect",
    "De qué servicios de terceros depende el portal, para qué se usa cada uno, cuánto cuesta y cómo está hoy.",
    `<div class="r"><div><small>Costo fijo estimado</small><b>US$${total} al mes</b><small>US$${total * 12} al año</small></div><ul>${lineas.map(([a, b]) => `<li>${esc(a)} <strong>${esc(b)}</strong></li>`).join("")}</ul></div>
<section class="caja"><h2>Qué falta para salir en vivo</h2><ol>${FALTA.map((f) => `<li>${esc(f)}</li>`).join("")}</ol></section>
${secciones.join("\n")}
<footer>Estado revisado el ${fecha(`${ESTADO_REVISADO}T12:00:00Z`)}. Precios publicados por cada proveedor, revisados el ${fecha(`${PRECIOS_REVISADOS}T12:00:00Z`)}, en dólares y sin impuestos. El costo fijo supone un desarrollador en Vercel. El monto real depende del plan que se contrate y del uso. El portal usará portal.globaleffect.org.</footer>`,
  );
}

// ── Voces ────────────────────────────────────────────────────────────────────
function voces() {
  const v = t.voces;
  const fila = (idioma, id, nombre, detalle) =>
    `<tr><th scope="row">${esc(nombre)}</th><td>${esc(detalle)}</td><td><audio controls preload="none" aria-label="${esc(v.oir.replace("{voz}", nombre))}" src="data:audio/mpeg;base64,${readFileSync(join(raiz, `public/voces/${idioma}-${id}.mp3`)).toString("base64")}"></audio></td></tr>`;
  const lista = (idioma) =>
    `<section><h2>${esc(v.idioma[idioma])} <span>${VOCES_CLOUDFLARE[idioma].length}</span></h2><table class="voces"><tbody>${VOCES_CLOUDFLARE[idioma]
      .map((x) => fila(idioma, x.id, x.nombre, `${v.genero[x.genero]} · ${v.acento[x.acento]}`))
      .join("")}</tbody></table></section>`;
  // Que no suenen dos a la vez: comparar es oír una detrás de otra.
  const una = `document.addEventListener("play",e=>document.querySelectorAll("audio").forEach(a=>a!==e.target&&a.pause()),true)`;
  return pagina(
    "Voces para Elly",
    "Todas dicen la misma frase. La voz de cada idioma se cambia en el portal, en Configuración › IA y gastos › Ajustes de Elly.",
    `<style>.voces audio{width:100%;height:44px}.voces td:last-child{width:46%}</style>${lista("es")}${lista("en")}
<footer>Elegidas el 24 de diciembre de 2026: Estrella en español y Luna en inglés. Son voces de Cloudflare, gratis con el uso actual. Género y acento son los que publica Deepgram, su creador.</footer><script>${una}</script>`,
    "angosta",
  ).replace("</title>", `</title><meta name="claude:search" content="Muestras de voz para elegir cómo habla Elly, la asistente del Portal GlobalEffect. Una lista en español y otra en inglés, con género, acento y un reproductor por voz. Todas dicen la misma frase para compararlas.">`);
}

// ── Pendientes ───────────────────────────────────────────────────────────────
/** De mayúsculas a frase, sin perder los nombres propios. */
const minusculas = (s) => s.toLowerCase().replace(/google/g, "Google").replace(/claude/g, "Claude").replace(/cloudflare/g, "Cloudflare").replace(/github/g, "GitHub").replace(/fundación/g, "Fundación");
const RE_NOTA = /\s*\((COMPROBADO|ANOTADO)[^)]*\)/;

/** Une las líneas cortadas a 76 columnas y separa las listas («1.» y «-») del texto corrido. */
function bloques(lineas) {
  const salida = [];
  for (const cruda of lineas) {
    const l = cruda.trim();
    const m = l.match(/^(\d+\.|-) (.*)$/);
    const ultimo = salida.at(-1);
    if (m) {
      const tipo = m[1] === "-" ? "ul" : "ol";
      if (ultimo?.tipo === tipo) ultimo.items.push(m[2]);
      else salida.push({ tipo, items: [m[2]] });
    } else if (/^Qué hacer/.test(l) || !ultimo) salida.push({ tipo: "p", items: [l] });
    // Sangría de 6 o más: continúa el punto de la lista; con menos, es texto nuevo.
    else if (ultimo.tipo !== "p" && !/^ {6}/.test(cruda)) salida.push({ tipo: "p", items: [l] });
    else ultimo.items[ultimo.items.length - 1] += ` ${l}`;
  }
  return salida
    .map((b) => (b.tipo === "p" ? `<p>${esc(b.items[0])}</p>` : `<${b.tipo}${b.tipo === "ul" ? ' class="d"' : ""}>${b.items.map((i) => `<li>${esc(i)}</li>`).join("")}</${b.tipo}>`))
    .join("");
}

function punto(lineas) {
  const hecho = lineas[0].startsWith("[x]");
  let resto = lineas.slice(1);
  let titulo = lineas[0].slice(4);
  // Un título en mayúsculas lleva explicación aparte; si no, las líneas que siguen son la misma frase.
  const conDetalle = /^[A-ZÁÉÍÓÚÑ]{3,}[ (]/.test(titulo) && !/[a-záéíóúñ]{3,}/.test(titulo.split("(")[0]);
  if (!conDetalle) {
    titulo = lineas.map((l, i) => (i ? l.trim() : l.slice(4))).join(" ");
    resto = [];
  } else titulo = titulo[0] + titulo.slice(1).replace(/^[^(]*/, (x) => minusculas(x));
  const nota = titulo.match(RE_NOTA)?.[1];
  titulo = titulo.replace(RE_NOTA, "").replace(/\s+/g, " ").trim();
  const pastilla = nota ? `<span class="v${nota === "ANOTADO" ? " a" : ""}">${nota === "ANOTADO" ? "Anotado" : "Comprobado"}</span>` : "";
  return `<li${hecho ? ' class="hecho"' : ""}><input class="m" type="checkbox"${hecho ? " checked" : ""} aria-label="${esc(titulo)}"><div><strong>${esc(titulo)}</strong>${pastilla}${bloques(resto)}</div></li>`;
}

function tabla(lineas) {
  const guia = lineas.findIndex((l) => /^-{3,}/.test(l));
  const cortes = [...lineas[guia].matchAll(/-+/g)].map((m) => m.index);
  const celdas = (l) => cortes.map((c, i) => l.slice(c, cortes[i + 1]).trim());
  const cab = celdas(lineas[0]);
  const filas = [];
  for (const l of lineas.slice(guia + 1)) {
    if (/^\s/.test(l)) celdas(l).forEach((v, i) => v && (filas.at(-1)[i] += ` ${v}`));
    else filas.push(celdas(l));
  }
  return `<table><thead><tr>${cab.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${filas.map((f) => `<tr>${f.map((v, i) => (i ? `<td data-t="${esc(cab[i])}">${esc(v)}</td>` : `<th scope="row">${esc(v)}</th>`)).join("")}</tr>`).join("")}</tbody></table>`;
}

/**
 * Marcar una casilla se recuerda en el navegador por el texto del punto, así sobrevive a volver a generar la hoja.
 * Lo que el .txt ya da por hecho sale marcado siempre.
 */
const MARCAR = `(()=>{const K="pendientes-portal";let g={};try{g=JSON.parse(localStorage.getItem(K))||{}}catch{}
const ver=()=>document.querySelectorAll("section").forEach(s=>{const n=s.querySelector("h2 span");if(n)n.textContent=s.querySelectorAll(".m:not(:checked)").length});
document.querySelectorAll(".m").forEach(c=>{const k=c.getAttribute("aria-label"),li=c.closest("li"),p=()=>li.classList.toggle("hecho",c.checked);if(!c.defaultChecked&&g[k])c.checked=true;p();
c.addEventListener("change",()=>{if(c.checked)g[k]=1;else delete g[k];try{localStorage.setItem(K,JSON.stringify(g))}catch{}p();ver()})});ver()})()`;

function pendientes(txt) {
  const [cabeza, ...partes] = txt.split(/^={10,}\n(.+)\n={10,}\n/m);
  const secciones = [];
  let caja = "";
  let cierre = "";
  for (let i = 0; i < partes.length; i += 2) {
    const titulo = partes[i].replace(/^(\d+\. )?(.)(.*)$/, (_, n = "", a, b) => n + a + minusculas(b)).replace(/apis/, "API");
    const grupos = partes[i + 1].split(/\n\s*\n/).map((b) => b.split("\n").filter((l) => l.trim())).filter((b) => b.length);
    if (/^por dónde/i.test(titulo)) {
      caja = `<div class="caja"><h2>${esc(titulo)}</h2><ol>${grupos[0].map((l) => `<li>${esc(l.trim().replace(/^\d+\. /, "").replace(/\s{2,}/g, " "))}</li>`).join("")}</ol></div>`;
      cierre = grupos.slice(1).flat().join(" ");
      continue;
    }
    let html = "";
    let abiertos = 0;
    for (const g of grupos) {
      if (g.some((l) => /^-{3,}\s/.test(l))) {
        html += tabla(g);
        continue;
      }
      if (!g[0].startsWith("[")) html += `<h3>${esc(g[0][0] + minusculas(g.shift().slice(1)))}</h3>`;
      const puntos = [];
      for (const l of g) {
        if (/^\[[ x]\]/.test(l)) puntos.push([l]);
        else puntos.at(-1).push(l);
      }
      abiertos += puntos.filter((p) => p[0].startsWith("[ ]")).length;
      html += `<ul class="p">${puntos.map(punto).join("")}</ul>`;
    }
    secciones.push(`<section><h2>${esc(titulo)} <span>${abiertos}</span></h2>${html}</section>`);
  }
  const revisado = cabeza.match(/^Revisado (.+)$/m)?.[1] ?? "";
  return pagina(
    "Lo que falta en el Portal GlobalEffect",
    `Revisado ${revisado}. «Comprobado» se probó ese día; «Anotado» sale de la lista del proyecto y no se volvió a probar. Va por prioridad: lo de arriba, primero.`,
    `${caja}\n${secciones.join("\n")}\n<footer>${esc(cierre)} Lo que marques aquí se guarda en este navegador.</footer>\n<script>${MARCAR}</script>`,
    "angosta",
  );
}

const escribir = (nombre, html) => {
  writeFileSync(join(carpeta, nombre), html);
  console.log(`✓ ${join(carpeta, nombre)}`);
};
escribir("Servicios_externos_Portal_GlobalEffect.html", servicios());
escribir("Voces_de_Elly.html", voces());
const txt = join(carpeta, "Pendientes_Portal_GlobalEffect.txt");
if (existsSync(txt)) escribir("Pendientes_Portal_GlobalEffect.html", pendientes(readFileSync(txt, "utf8")));
else console.log("· Sin Pendientes_Portal_GlobalEffect.txt en la carpeta: esa hoja no se genera");

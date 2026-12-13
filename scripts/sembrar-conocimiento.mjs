// Carga (o recarga) la base de conocimiento de PRODUCCIÓN de Elly AI.
//
// Uso:
//   node --env-file=.env.local scripts/sembrar-conocimiento.mjs --seco
//   node --env-file=.env.local scripts/sembrar-conocimiento.mjs [--quitar-pruebas]
//
//   --seco            hace TODO dentro de la transacción y al final ROLLBACK: dice
//                     cuántos documentos y fragmentos entrarían sin tocar la base.
//   --quitar-pruebas  además borra los documentos «[PRUEBA]…» de la carga de prueba.
//
// Idempotente: cada documento tiene un id fijo derivado de su título, así que volver
// a correrlo reemplaza los fragmentos de ese documento y no los duplica.
import { createHash } from "node:crypto";

import pg from "pg";

import { DOCUMENTOS } from "../db/datos/conocimiento-produccion.mjs";
import { AGENTES_CLAVES, trocear } from "../src/lib/ia-conocimiento.ts";
import { revisarEntrada } from "../src/lib/ia-seguridad.ts";

const SECO = process.argv.includes("--seco");
const QUITAR_PRUEBAS = process.argv.includes("--quitar-pruebas");

// Prefijo distinto al de la carga de prueba («prueba:»): un mismo título en las dos
// cargas no puede chocar de id, y el id de producción no cambia si se renombra un
// documento de prueba.
const idDe = (titulo) => {
  const h = createHash("sha1").update(`produccion:${titulo}`).digest("hex");

  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

// ── 1. Revisión completa ANTES de abrir la base ──────────────────────────────────
// Se juntan todos los rechazos y se muestran de una vez: con un `throw` por documento
// habría que correr el script una vez por cada error.
const errores = [];
const titulos = new Set();
const preparados = [];

for (const d of DOCUMENTOS) {
  if (titulos.has(d.titulo)) errores.push(`«${d.titulo}»: título repetido (el id saldría igual)`);
  titulos.add(d.titulo);

  if (d.titulo.startsWith("[PRUEBA]")) errores.push(`«${d.titulo}»: un documento de producción no lleva «[PRUEBA]»`);

  // El buscador filtra por `$1 = ANY(agentes)`: una clave mal escrita no falla,
  // simplemente deja el documento invisible para todos. Mejor detenerse aquí.
  const desconocidos = (d.agentes ?? []).filter((a) => !AGENTES_CLAVES.includes(a));

  if (!d.agentes?.length) errores.push(`«${d.titulo}»: sin agentes`);
  if (desconocidos.length) errores.push(`«${d.titulo}»: agentes desconocidos ${desconocidos.join(", ")}`);

  // Pasa por la MISMA revisión que el formulario de Configuración › Conocimiento: lo
  // que aquí entrara y allí se rechazara sería un documento que nadie puede editar.
  // Se guarda el texto que devuelve la revisión (normalizado), no el original.
  const limpio = {};

  for (const campo of ["titulo", "fuente", "version", "texto"]) {
    const r = revisarEntrada(String(d[campo] ?? ""));

    if (r.ok) limpio[campo] = r.texto;
    else errores.push(`«${d.titulo}» (${campo}): rechazado por la capa de seguridad, motivo «${r.motivo}»`);
  }

  preparados.push({ ...d, ...limpio, id: idDe(d.titulo) });
}

if (errores.length) {
  console.error(`✗ ${errores.length} problema(s); no se tocó la base:\n  - ${errores.join("\n  - ")}`);
  process.exit(1);
}

console.log(`✓ Revisión de seguridad: ${preparados.length} documentos aceptados`);

// ── 2. Carga en una sola transacción ─────────────────────────────────────────────
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });

await c.connect();
await c.query("BEGIN");

try {
  const ids = preparados.map((d) => d.id);

  // La verificación y el interruptor de activo los maneja Dirección desde la
  // pantalla, por documento. Si se borraran los fragmentos sin más, recargar la base
  // le quitaría la fecha de verificación a todo y volvería a encender lo apagado.
  // - activo: se respeta siempre (apagar un documento es una decisión, no un dato).
  // - verificado_el: se conserva mientras la versión no cambie; un texto con versión
  //   nueva vuelve a pedir revisión, que es justo lo que debe pasar.
  const previas = await c.query(
    `SELECT fuente_id::text AS id, version, max(verificado_el)::text AS verificado_el,
            bool_and(activo) AS activo
       FROM fragmento_conocimiento
      WHERE fuente_tipo = 'documento' AND fuente_id = ANY($1::uuid[])
      GROUP BY fuente_id, version`,
    [ids],
  );
  const verificacionPrevia = new Map(
    previas.rows.filter((f) => f.verificado_el).map((f) => [`${f.id}|${f.version}`, f.verificado_el]),
  );
  const activoPrevio = new Map(previas.rows.map((f) => [f.id, f.activo]));

  // Se borra por id y además por título: el id cubre un documento renombrado a mano
  // desde la pantalla y el título cubre una carga anterior con otro id.
  const propias = await c.query(
    `DELETE FROM fragmento_conocimiento
      WHERE fuente_tipo = 'documento' AND (fuente_id = ANY($1::uuid[]) OR titulo = ANY($2::text[]))`,
    [ids, preparados.map((d) => d.titulo)],
  );

  let pruebas = 0;

  if (QUITAR_PRUEBAS) {
    const r = await c.query(
      "DELETE FROM fragmento_conocimiento WHERE fuente_tipo = 'documento' AND titulo LIKE '[PRUEBA]%'",
    );
    pruebas = r.rowCount;
  }

  let fragmentos = 0;
  let conservadas = 0;
  let apagados = 0;
  const detalle = [];

  for (const d of preparados) {
    const previa = verificacionPrevia.get(`${d.id}|${d.version}`);
    const verificado = previa ?? d.verificado ?? null;

    const activo = activoPrevio.get(d.id) ?? d.activo ?? true;

    if (previa) conservadas++;
    if (!activo) apagados++;

    const trozos = trocear(d.texto);

    for (const [orden, trozo] of trozos.entries()) {
      await c.query(
        `INSERT INTO fragmento_conocimiento
           (fuente_tipo, fuente_id, titulo, fuente, version, contenido, agentes,
            vigente_hasta, verificado_el, activo, orden)
         VALUES ('documento', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [d.id, d.titulo, d.fuente, d.version, trozo, d.agentes, d.vigente ?? null, verificado, activo, orden],
      );
      fragmentos++;
    }

    detalle.push(
      `  ${String(trozos.length).padStart(2)} frag. · ${verificado ? "verificado" : "sin verificar"}${activo ? "" : " · APAGADO"} · ${d.titulo}`,
    );
  }

  const resumen =
    `${preparados.length} documentos, ${fragmentos} fragmentos` +
    ` (reemplaza ${propias.rowCount} fragmentos propios` +
    `${QUITAR_PRUEBAS ? `, quita ${pruebas} de prueba` : ""}` +
    `${conservadas ? `, conserva la verificación de ${conservadas}` : ""}` +
    `${apagados ? `, ${apagados} siguen apagados` : ""})`;

  console.log(detalle.join("\n"));

  if (SECO) {
    await c.query("ROLLBACK");
    console.log(`✓ EN SECO (ROLLBACK, la base no cambió): entrarían ${resumen}`);
  } else {
    await c.query("COMMIT");
    console.log(`✓ Cargados ${resumen}`);
  }
} catch (e) {
  await c.query("ROLLBACK");
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await c.end();
}

// Reinicio de la contabilidad de PRUEBA: vacía lo transaccional (asientos y los
// documentos que los generan) y deja saldos de bancos y cajas en cero.
//
// Uso:
//   node scripts/reiniciar-contabilidad.mjs                       # ensayo (ROLLBACK)
//   node scripts/reiniciar-contabilidad.mjs --confirmar           # aplica (COMMIT)
//   ... --borrar-bitacora-asientos   # además quita de la bitácora las filas de
//                                    # asiento/asiento_linea y recalcula la cadena
//   ... --motivo "texto"             # motivo que queda en la bitácora
//
// Antes de tocar nada escribe un respaldo JSON completo en `.respaldos/`
// (excluido de git): las tablas que se vacían, cajas, saldos bancarios, las
// solicitudes desligadas y la bitácora entera.
//
// Qué NO toca: el catálogo, los maestros (proveedor, tercero, empleado, banco,
// cuenta_bancaria, caja, categoria, centro_costo, fondo, entidad, parametro,
// tasa_cambio, periodo_contable, activo_categoria, articulo, regla_automatica),
// los códigos de transacción, los presupuestos ni `secuencia` (la numeración
// fiscal NCF no se reinicia).
//
// Cómo salta «en contabilidad nada se borra»: dentro de UNA transacción se
// suspenden solo los disparadores de protección/cuadre/bloqueo de las tablas que
// se vacían; el de bitácora sigue activo, así cada fila borrada queda registrada
// (acción «anular»). Al final se reactivan todos y se verifica en pg_trigger.
//
// Con --borrar-bitacora-asientos, la bitácora deja de probar lo que pasó con esos
// asientos: se renumera `orden` sin huecos y se recalculan TODOS los hashes, y la
// fila de constancia del reinicio lo dice. Cualquier sello exportado antes deja de
// coincidir. Antes del COMMIT se exige que verificar_bitacora() no devuelva fallas.
import { config } from "dotenv";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

config({ path: ".env.local", quiet: true });

const argv = process.argv.slice(2);
const CONFIRMAR = argv.includes("--confirmar");
const BORRAR_BITACORA = argv.includes("--borrar-bitacora-asientos");
const iMotivo = argv.indexOf("--motivo");
const MOTIVO = iMotivo >= 0 && argv[iMotivo + 1] ? argv[iMotivo + 1] : "Reinicio de la contabilidad de prueba";
const AGENTE = "reiniciar-contabilidad.mjs";

// Lo transaccional. El orden de borrado se calcula con las FK reales (hijos
// primero); esta lista solo dice QUÉ se vacía.
const A_VACIAR = [
  "asiento", "asiento_linea", "asiento_recurrente",
  "recibo", "recibo_adjunto",
  "factura_proveedor", "factura_adjunto", "cuenta_por_pagar", "pago",
  "movimiento_bancario", "extracto_linea",
  "conciliacion", "conciliacion_linea", "conciliacion_partida",
  "transferencia_interna", "caja_movimiento",
  "arqueo", "arqueo_denominacion",
  "fondo_pasaje", "fondo_pasaje_desglose",
  "nomina", "nomina_linea",
  "donacion", "promesa_donacion", "promesa_cuota", "fondo_liberacion",
  "comprobante_recibido", "comprobante_retencion",
  "declaracion", "obligacion_fiscal",
  "orden_compra", "orden_compra_linea",
  "inventario_movimiento", "conteo_fisico", "conteo_fisico_linea",
  "activo_fijo", "depreciacion_mensual", "depreciacion_linea",
  "cierre_anual", "snapshot_financiero", "alerta", "calculadora_historial",
  "debida_diligencia",
];
const TABLAS_ASIENTO_BITACORA = ["asiento", "asiento_linea"];

const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
await cliente.connect();
const q = async (sql, params) => (await cliente.query(sql, params)).rows;

try {
  await cliente.query("BEGIN");
  // Una sola cadena para todo el módulo: nadie escribe en la bitácora mientras tanto.
  await cliente.query(`SELECT pg_advisory_xact_lock(hashtext('contabilidad.bitacora'))`);
  await cliente.query(`SET LOCAL search_path = pg_catalog, extensions, public`);

  const [usu] = await q(
    `SELECT id::text FROM public.usuario
      WHERE email IN ('sistema@globaleffect.org', 'admin@globaleffect.org')
      ORDER BY (email = 'sistema@globaleffect.org') DESC LIMIT 1`,
  );
  if (!usu) throw new Error("No existe el usuario sistema/admin en public.usuario");
  await cliente.query(
    `SELECT set_config('app.usuario_id', $1, true), set_config('app.ip', 'script', true),
            set_config('app.agente', $2, true), set_config('app.sesion', 'reinicio', true),
            set_config('app.motivo', $3, true)`,
    [usu.id, AGENTE, MOTIVO],
  );

  const existentes = new Set(
    (await q(`SELECT relname FROM pg_class WHERE relnamespace = 'contabilidad'::regnamespace AND relkind = 'r'`))
      .map((r) => r.relname),
  );
  const tablas = A_VACIAR.filter((t) => existentes.has(t));
  const noExisten = A_VACIAR.filter((t) => !existentes.has(t));
  if (noExisten.length) console.log("Tablas de la lista que no existen (se omiten):", noExisten.join(", "));
  const conjunto = new Set(tablas);

  // --- Grafo de FK de todo el esquema que apunta a lo que se vacía ---
  const fks = (await q(
    `SELECT c.conrelid::regclass::text AS hijo, c.confrelid::regclass::text AS padre,
            (SELECT bool_and(NOT a.attnotnull)
               FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)) AS anulable,
            (SELECT array_agg(a.attname::text ORDER BY a.attnum)
               FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)) AS columnas
       FROM pg_constraint c
      WHERE c.contype = 'f'
        AND c.confrelid IN (SELECT oid FROM pg_class WHERE relnamespace = 'contabilidad'::regnamespace)`,
  )).map((f) => ({
    ...f,
    hijoCorto: f.hijo.replace(/^contabilidad\./, ""),
    padre: f.padre.replace(/^contabilidad\./, ""),
    interna: f.hijo.startsWith("contabilidad.") && conjunto.has(f.hijo.replace(/^contabilidad\./, "")),
  }));
  // FK desde fuera del conjunto (otra tabla contable o de public): se desligan.
  const externas = fks.filter((f) => conjunto.has(f.padre) && !f.interna);
  const externasConFilas = [];
  for (const f of externas) {
    const cond = f.columnas.map((c) => `${c} IS NOT NULL`).join(" AND ");
    const [r] = await q(`SELECT count(*)::int AS n FROM ${f.hijo} WHERE ${cond}`);
    if (r.n > 0) {
      if (!f.anulable) throw new Error(`${f.hijo}.${f.columnas} apunta a ${f.padre} y no admite NULL: revisar a mano`);
      externasConFilas.push({ ...f, n: r.n, cond });
    }
  }

  // --- Respaldo completo antes de tocar nada ---
  const respaldo = { creado_en: new Date().toISOString(), motivo: MOTIVO, tablas: {}, desligadas: {} };
  for (const t of [...tablas, "caja", "caja_desglose", "bitacora"]) {
    respaldo.tablas[t] = await q(`SELECT * FROM contabilidad.${t}`);
  }
  respaldo.tablas.cuenta_bancaria_saldos = await q(`SELECT id, saldo_inicial FROM contabilidad.cuenta_bancaria`);
  for (const f of externasConFilas) {
    respaldo.desligadas[`${f.hijo}.${f.columnas.join(",")}`] = await q(`SELECT * FROM ${f.hijo} WHERE ${f.cond}`);
  }
  for (const t of Object.keys(respaldo.tablas).filter((t) => t !== "cuenta_bancaria_saldos")) {
    const [r] = await q(`SELECT count(*)::int AS n FROM contabilidad.${t}`);
    if (r.n !== respaldo.tablas[t].length) throw new Error(`Respaldo incompleto de ${t}`);
  }
  mkdirSync(".respaldos", { recursive: true });
  const archivo = join(".respaldos", `contabilidad-${respaldo.creado_en.replace(/[:.]/g, "-")}${CONFIRMAR ? "" : "-ensayo"}.json`);
  writeFileSync(archivo, JSON.stringify(respaldo));
  console.log(`Respaldo: ${archivo}`);

  const antes = Object.fromEntries(tablas.map((t) => [t, respaldo.tablas[t].length]));

  // --- Ciclos (recibo↔movimiento_bancario, factura↔cuenta_por_pagar…): se
  // rompen anulando la FK anulable que cierra el ciclo (Tarjan por SCC). ---
  const aristas = fks
    .filter((f) => f.interna && conjunto.has(f.padre) && f.hijoCorto !== f.padre)
    .map((f) => ({ ...f, hijo: f.hijoCorto }));
  const adj = new Map(tablas.map((t) => [t, []]));
  for (const f of aristas) adj.get(f.hijo).push(f.padre);
  let idx = 0;
  const pila = [], enPila = new Set(), indice = new Map(), bajo = new Map(), comp = new Map();
  let nComp = 0;
  const visitar = (v) => {
    indice.set(v, idx); bajo.set(v, idx); idx++;
    pila.push(v); enPila.add(v);
    for (const w of adj.get(v)) {
      if (!indice.has(w)) { visitar(w); bajo.set(v, Math.min(bajo.get(v), bajo.get(w))); }
      else if (enPila.has(w)) bajo.set(v, Math.min(bajo.get(v), indice.get(w)));
    }
    if (bajo.get(v) === indice.get(v)) {
      let w;
      do { w = pila.pop(); enPila.delete(w); comp.set(w, nComp); } while (w !== v);
      nComp++;
    }
  };
  for (const t of tablas) if (!indice.has(t)) visitar(t);

  // --- Disparadores a suspender (todos menos bitácora y TRUNCATE) ---
  const trg = await q(
    `SELECT c.relname AS tabla, t.tgname
       FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
      WHERE NOT t.tgisinternal AND c.relnamespace = 'contabilidad'::regnamespace
        AND c.relname = ANY ($1::text[])
        AND t.tgname NOT LIKE 'tg\\_bitacora%' AND t.tgname NOT LIKE 'tg\\_sin\\_truncate%'`,
    [tablas],
  );
  for (const t of trg) await cliente.query(`ALTER TABLE contabilidad.${t.tabla} DISABLE TRIGGER ${t.tgname}`);

  // Algunas FK de ciclo tienen CHECK que impide anularlas (cuenta_por_pagar
  // exige factura_id si viene de factura): se prueba en un savepoint y, si
  // falla, se rompe el ciclo por el otro lado.
  const rotas = new Set();
  for (const f of aristas.filter((a) => comp.get(a.hijo) === comp.get(a.padre))) {
    if (!f.anulable) continue;
    await cliente.query("SAVEPOINT ciclo");
    try {
      await cliente.query(`UPDATE contabilidad.${f.hijo} SET ${f.columnas.map((c) => `${c} = NULL`).join(", ")}`);
      await cliente.query("RELEASE SAVEPOINT ciclo");
      rotas.add(f);
    } catch {
      await cliente.query("ROLLBACK TO SAVEPOINT ciclo");
    }
  }

  // Orden topológico: se borra primero el hijo (Kahn sobre las FK restantes).
  const dependientes = new Map(tablas.map((t) => [t, new Set()]));
  for (const f of aristas) if (!rotas.has(f)) dependientes.get(f.padre).add(f.hijo);
  const orden = [];
  const pendientes = new Set(tablas);
  while (pendientes.size) {
    const listas = [...pendientes].filter((t) => [...dependientes.get(t)].every((h) => !pendientes.has(h)));
    if (!listas.length) throw new Error("No se pudo ordenar el borrado: " + [...pendientes].join(", "));
    for (const t of listas) { orden.push(t); pendientes.delete(t); }
  }

  // --- Desligar lo de fuera que apunta a lo que se vacía ---
  for (const f of externasConFilas) {
    await cliente.query(`UPDATE ${f.hijo} SET ${f.columnas.map((c) => `${c} = NULL`).join(", ")} WHERE ${f.cond}`);
  }

  // --- Borrado, hijos primero ---
  for (const t of orden) await cliente.query(`DELETE FROM contabilidad.${t}`);

  // --- Saldos en cero (los de bancos y cajas son columnas guardadas) ---
  const { rowCount: bancos } = await cliente.query(
    `UPDATE contabilidad.cuenta_bancaria SET saldo_inicial = 0 WHERE saldo_inicial <> 0`,
  );
  // Sin su asiento de apertura una caja no puede seguir abierta ni con billetes.
  const { rowCount: cajas } = await cliente.query(
    `UPDATE contabilidad.caja SET saldo_actual = 0, abierta = false WHERE saldo_actual <> 0 OR abierta`,
  );
  const { rowCount: denominaciones } = await cliente.query(
    `UPDATE contabilidad.caja_desglose SET cantidad = 0, actualizado_en = now() WHERE cantidad <> 0`,
  );

  // --- Reactivar y verificar ---
  for (const t of trg) await cliente.query(`ALTER TABLE contabilidad.${t.tabla} ENABLE TRIGGER ${t.tgname}`);

  // --- Bitácora: quitar las filas de asientos y recalcular la cadena ---
  let bitacoraBorradas = 0;
  if (BORRAR_BITACORA) {
    await cliente.query(`ALTER TABLE contabilidad.bitacora DISABLE TRIGGER tg_bitacora_inmutable`);
    ({ rowCount: bitacoraBorradas } = await cliente.query(
      `DELETE FROM contabilidad.bitacora WHERE tabla = ANY ($1::text[])`,
      [TABLAS_ASIENTO_BITACORA],
    ));
  }

  // Constancia por el canal normal (INSERT; el disparador la encadena). Va antes
  // del recálculo para quedar dentro de la cadena nueva.
  await cliente.query(
    `INSERT INTO contabilidad.bitacora
       (usuario_id, usuario_nombre, usuario_email, usuario_rol, agente, accion, tabla, despues, motivo, hash)
     SELECT u.id, u.nombre, u.email::text, r.nombre, $2, 'anular', 'reinicio_contabilidad', $3::jsonb, $4, ''
       FROM public.usuario u JOIN public.rol r ON r.id = u.rol_id WHERE u.id = $1::uuid`,
    [
      usu.id, AGENTE,
      JSON.stringify({
        filas_borradas: antes,
        desligadas: Object.fromEntries(externasConFilas.map((f) => [`${f.hijoCorto}.${f.columnas.join(",")}`, f.n])),
        bancos_en_cero: bancos, cajas_en_cero: cajas, denominaciones_en_cero: denominaciones,
        bitacora_asientos_borradas: bitacoraBorradas,
        cadena_recalculada: BORRAR_BITACORA,
      }),
      MOTIVO,
    ],
  );

  if (BORRAR_BITACORA) {
    // Dos fases por bitacora_orden_unico; `orden` entra en el hash, así que se
    // renumera antes de recalcular desde la primera fila.
    await cliente.query(`
      UPDATE contabilidad.bitacora b SET orden = -o.n
        FROM (SELECT id, row_number() OVER (ORDER BY orden) AS n FROM contabilidad.bitacora) o
       WHERE o.id = b.id`);
    await cliente.query(`UPDATE contabilidad.bitacora SET orden = -orden`);
    await cliente.query(`
      DO $$
      DECLARE
        r      contabilidad.bitacora%ROWTYPE;
        previo text := NULL;
        nuevo  text;
      BEGIN
        FOR r IN SELECT * FROM contabilidad.bitacora ORDER BY orden LOOP
          nuevo := encode(
            extensions.digest(coalesce(previo, '') || contabilidad._canonica_bitacora(r), 'sha256'),
            'hex');
          UPDATE contabilidad.bitacora SET hash_anterior = previo, hash = nuevo WHERE id = r.id;
          previo := nuevo;
        END LOOP;
      END $$`);
    await cliente.query(`ALTER TABLE contabilidad.bitacora ENABLE TRIGGER tg_bitacora_inmutable`);
  }

  const mal = await q(
    `SELECT c.relname, t.tgname, t.tgenabled FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
      WHERE NOT t.tgisinternal AND c.relnamespace = 'contabilidad'::regnamespace AND t.tgenabled <> 'O'`,
  );
  if (mal.length) throw new Error("Quedaron disparadores sin habilitar: " + JSON.stringify(mal));

  const fallas = await q(`SELECT * FROM contabilidad.verificar_bitacora()`);
  const [cadena] = await q(`SELECT count(*)::int AS n, max(orden)::int AS maximo FROM contabilidad.bitacora`);
  if (BORRAR_BITACORA && (fallas.length || cadena.n !== cadena.maximo)) {
    throw new Error(`Cadena de bitácora inválida: ${fallas.length} fallas, ${cadena.n} filas, orden máx. ${cadena.maximo}`);
  }

  console.log("Filas borradas por tabla:");
  for (const t of orden) if (antes[t]) console.log(`  ${t.padEnd(24)} ${antes[t]}`);
  for (const f of externasConFilas) console.log(`Desligadas ${f.hijo}.${f.columnas.join(",")}: ${f.n}`);
  console.log(`Saldo inicial en 0: ${bancos} cuenta(s) bancaria(s); cajas cerradas y en 0: ${cajas}; denominaciones en 0: ${denominaciones}`);
  console.log(`Disparadores suspendidos y reactivados: ${trg.length} (verificado, todos habilitados)`);
  if (BORRAR_BITACORA) console.log(`Bitácora: ${bitacoraBorradas} filas de asientos borradas; cadena recalculada (${cadena.n} filas)`);
  console.log(`verificar_bitacora(): ${fallas.length} falla(s)`);

  if (CONFIRMAR) {
    await cliente.query("COMMIT");
    console.log("COMMIT: contabilidad reiniciada.");
  } else {
    await cliente.query("ROLLBACK");
    console.log("ENSAYO: ROLLBACK, la base no cambió. Usa --confirmar para aplicar.");
  }
} catch (e) {
  await cliente.query("ROLLBACK");
  console.error("Falló, ROLLBACK:", e.message);
  process.exitCode = 1;
} finally {
  await cliente.end();
}

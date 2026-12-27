// Los registros nuevos de la app sin internet: solicitud de pago, donación, combustible, proveedor, asiento y foto.
// Contra la base, en una transacción que se deshace (incluye la migración 0239). Uso: npx tsx scripts/probar-escritorio-registros-bd.ts
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { pool } = await import("../src/lib/db");
  await pool.query(readFileSync("db/migrations/0239_mas_registros_sin_internet.sql", "utf8"));
  const { aplicarOperacion, TIPOS_OPERACION } = await import("../src/server/escritorio/operaciones");
  const { adjuntoSubido, guardarAdjunto } = await import("../src/server/escritorio/adjuntos");
  const { copiaDeTrabajo } = await import("../src/server/escritorio/copia");
  const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
  const { claveDia } = await import("../src/lib/fechas");
  const { rncValido } = await import("../src/lib/contabilidad/identificacion");

  const crear = async (rol: string) => {
    const { id } = await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz App', id FROM rol WHERE nombre = $1 RETURNING id", [rol]);
    const s = (await usuarioSesionDe(id))!;
    return { ...s, realId: s.id, rolReal: s.rol };
  };
  const yo = await crear("contabilidad");
  const chofer = await crear("chofer");
  const aprueba = await crear("contabilidad");
  const hoy = claveDia();
  const equipo = randomUUID();
  const n = async (sql: string, v: unknown[] = []) => Number((await una(sql, v) as unknown as { n: number }).n);
  const op = (tipo: string, datos: object, id: string = randomUUID()) => ({ id, tipo, registradaEn: new Date().toISOString(), datos });
  const enviar = (o: object, u: typeof yo = yo) => aplicarOperacion(u, { usuarioId: u.id }, equipo, o);
  /** Sube, se repite sin duplicar, y devuelve lo que quedó. */
  const entra = async (o: ReturnType<typeof op>, tabla: string) => {
    const antes = await n(`SELECT count(*) AS n FROM ${tabla}`);
    const r = await enviar(o);
    assert.equal(r.estado, "aplicada", JSON.stringify(r));
    assert.deepEqual(await enviar(o), r, "el reintento devuelve lo mismo");
    assert.equal(await n(`SELECT count(*) AS n FROM ${tabla}`), antes + 1, "una sola vez");
    return (r as { resultado: { id: string; numero?: number } }).resultado;
  };
  const rechaza = async (o: ReturnType<typeof op>, error: string, tabla: string, u = yo) => {
    const antes = [await n(`SELECT count(*) AS n FROM ${tabla}`), await n("SELECT count(*) AS n FROM sync_operacion")];
    assert.deepEqual(await enviar(o, u), { id: o.id, estado: "rechazada", error });
    assert.deepEqual([await n(`SELECT count(*) AS n FROM ${tabla}`), await n("SELECT count(*) AS n FROM sync_operacion")], antes, "sin rastro");
  };
  const cuadre = async (asiento: string) => ({ ...(await una("SELECT sum(debe)::float8 AS debe, sum(haber)::float8 AS haber FROM contabilidad.asiento_linea WHERE asiento_id = $1", [asiento])) });

  // La base exige saber quién escribe en contabilidad, también al preparar los datos de prueba.
  await una("SELECT set_config('app.usuario_id', $1, true)", [yo.id]);

  // --- copia
  const donante = String((await una("INSERT INTO contabilidad.tercero (tipo_persona, tipo_id, identificacion, nombre_razon_social, es_donante, creado_por) VALUES ('fisica', 'cedula', '40200000000', 'Zz Donante', true, $1) RETURNING id", [yo.id])).id);
  const { copia } = await copiaDeTrabajo(yo);
  const c = copia as unknown as Record<string, Record<string, unknown>[]>;
  assert.equal(copia.formato, 1, "las apps ya instaladas siguen entendiendo la copia");
  assert.deepEqual(copia.usuario.puede, [...TIPOS_OPERACION]);
  assert.ok(c.catalogo.length > 100 && c.donantes.some((d) => d.id === donante) && c.choferes.some((x) => x.id === chofer.id));
  assert.deepEqual([...new Set(c.bancos.flatMap(Object.keys))].sort(), ["id", "moneda", "nombre"], "del banco, solo el nombre");
  const campos = new Set<string>();
  JSON.stringify(copia, (k, v) => (campos.add(k), v));
  assert.ok(![...campos].some((k) => /numero_?cuenta|cuenta_?bancaria|salario|sueldo/i.test(k)));
  console.log("✓ la copia trae catálogo, donantes, bancos y choferes, sin números de cuenta ni saldos de banco");

  // --- solicitud de pago
  const sol = await entra(op("solicitud_pago", { titulo: "Zz Reparar aire", detalle: "Aula 4", monto: "250", fecha: "" }), "solicitud");
  const guardada = { ...(await una("SELECT tipo, estado::text, solicitante_id = $2 AS mia FROM solicitud WHERE id = $1", [sol.id, yo.id])) };
  assert.deepEqual(guardada, { tipo: "gasto", estado: "enviada", mia: true });
  assert.equal(await n("SELECT count(*) AS n FROM notificacion WHERE usuario_id = $1 AND titulo LIKE '%Zz Reparar aire'", [aprueba.id]), 1, "se entera quien aprueba, una vez");
  await rechaza(op("solicitud_pago", { titulo: "Zz", monto: "10", fecha: "2020-01-01" }), "fecha_pasada", "solicitud");
  await rechaza(op("solicitud_pago", { titulo: "Zz", monto: "0" }), "datos_invalidos", "solicitud");
  console.log("✓ solicitud de pago: entra enviada, avisa a quien aprueba y no se aprueba sola");

  // --- donación
  const donar = { tercero: donante, fondo: c.fondos[0].id, fecha: hoy, clase: "efectivo", moneda: "DOP", monto: 5000, bancoId: c.bancos[0].id, tratamiento: "exento" };
  const don = await entra(op("donacion", donar), "contabilidad.donacion");
  assert.deepEqual(await cuadre(String((await una("SELECT asiento_id AS id FROM contabilidad.donacion WHERE id = $1", [don.id])).id)), { debe: 5000, haber: 5000 });
  const usd = await entra(op("donacion", { ...donar, moneda: "USD", monto: 100, tasa: "61.5" }), "contabilidad.donacion");
  assert.equal(await n("SELECT monto_dop::float8 AS n FROM contabilidad.donacion WHERE id = $1", [usd.id]), 6150);
  await rechaza(op("donacion", { ...donar, moneda: "USD" }), "tasa_requerida", "contabilidad.donacion");
  await rechaza(op("donacion", { ...donar, tercero: randomUUID() }), "datos_invalidos", "contabilidad.donacion");
  await rechaza(op("donacion", { ...donar, clase: "especie", descripcion: "" }), "datos_invalidos", "contabilidad.donacion");
  await una("SELECT contabilidad.periodo_para('2020-01-15'::date)");
  await una("SELECT set_config('app.usuario_id', $1, true)", [yo.id]);
  await una("UPDATE contabilidad.periodo_contable SET estado = 'cerrado' WHERE anio = 2020 AND mes = 1");
  await rechaza(op("donacion", { ...donar, fecha: "2020-01-15" }), "periodo_cerrado", "contabilidad.donacion");
  console.log("✓ donación: con su asiento cuadrado, en dólares exige la tasa y respeta el mes cerrado");

  // --- combustible
  const chica = String((await una("UPDATE contabilidad.caja SET saldo_actual = 1000, desglose_configurado = true WHERE id = (SELECT id FROM contabilidad.caja WHERE tipo = 'caja_chica' AND estado = 'activa' AND moneda = 'DOP' AND eliminada_en IS NULL LIMIT 1) RETURNING id")).id);
  await una("INSERT INTO contabilidad.caja_desglose (caja_id, denominacion, tipo, cantidad) VALUES ($1, 500, 'billete', 2) ON CONFLICT (caja_id, denominacion) DO UPDATE SET cantidad = 2", [chica]);
  const cargar = { chofer: chofer.id, fecha: hoy, galones: "10", monto: 500, estacion: "Zz", ncf: "B0100000001", cajaId: chica, desglose: [{ denominacion: 500, cantidad: 1 }] };
  const foto = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const conFoto = op("combustible", cargar);
  const subidas: string[] = [];
  const red = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, o?: RequestInit) => {
    subidas.push(String(url));
    assert.equal(new Headers(o?.headers).get("x-upsert"), "true");
    const [, bucket, nombre] = /object\/([^/]+)\/(.+)$/.exec(String(url))!;
    await una("INSERT INTO storage.objects (bucket_id, name, metadata) SELECT $1, $2, '{\"size\": 7}'::jsonb WHERE NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = $1 AND name = $2)", [bucket, nombre]);
    return Response.json({});
  }) as typeof fetch;
  const subida = await guardarAdjunto(yo.id, "combustible", conFoto.id, new Uint8Array(foto));
  assert.deepEqual(await guardarAdjunto(yo.id, "combustible", conFoto.id, new Uint8Array(foto)), subida, "si se perdió la respuesta, se repite sin error");
  assert.equal(new Set(subidas).size, 1);
  assert.deepEqual(await guardarAdjunto(yo.id, "combustible", conFoto.id, new Uint8Array(Buffer.from("<script>"))), { error: "foto_invalida" });
  assert.deepEqual(await guardarAdjunto(yo.id, "caja_ingreso", conFoto.id, new Uint8Array(foto)), { error: "foto_invalida" });
  globalThis.fetch = red;
  const adjunto = { sha256: "sha256" in subida ? subida.sha256 : "", mime: "image/jpeg", nombre: "recibo.jpg" };
  assert.equal(await adjuntoSubido(aprueba.id, "combustible", conFoto.id, adjunto), null, "nadie usa la foto de otra persona");
  await rechaza(op("combustible", { ...cargar, adjunto }), "foto_perdida", "transporte_carga_combustible");
  const carga = await entra({ ...conFoto, datos: { ...cargar, adjunto } }, "transporte_carga_combustible");
  assert.match(String((await una("SELECT recibo_ruta AS r FROM transporte_carga_combustible WHERE id = $1", [carga.id])).r), new RegExp(`^combustible/${yo.id}/${conFoto.id}-`));
  assert.equal(await n("SELECT saldo_actual::float8 AS n FROM contabilidad.caja WHERE id = $1", [chica]), 500);
  await rechaza(op("combustible", { ...cargar, monto: 1000, desglose: [{ denominacion: 500, cantidad: 2 }] }), "saldo_insuficiente", "transporte_carga_combustible");
  await rechaza(op("combustible", { ...cargar, chofer: yo.id }), "chofer_invalido", "transporte_carga_combustible");
  await rechaza(op("combustible", { ...cargar, cajaId: "" }), "origen_invalido", "transporte_carga_combustible");
  const enPesos = c.bancos.find((b) => b.moneda === "DOP")!;
  await entra(op("combustible", { ...cargar, cajaId: "", bancoId: enPesos.id, desglose: [] }), "transporte_carga_combustible");
  console.log("✓ combustible: con foto, desde caja o banco; descuenta los billetes y no gasta los que ya no están");

  // --- proveedor, y la factura que lo usa
  let rnc = "";
  for (let i = 10000000; !rnc; i++) for (let k = 0; k < 10 && !rnc; k++) if (rncValido(`${i}${k}`)) rnc = `${i}${k}`;
  const ficha = { tipo: "juridica", proposito: "gasto", identificacion: rnc, nombre: "Zz Proveedor", actividad_economica: "Venta", direccion: "La Vega", condiciones: "15", numero_cuenta: "999" };
  const nuevo = op("proveedor", ficha);
  assert.equal((await entra(nuevo, "contabilidad.proveedor")).id, nuevo.id, "conserva el identificador de la app");
  const facturar = op("factura_borrador", { proveedor: nuevo.id, fecha_emision: hoy, fecha_vencimiento: hoy, moneda: "DOP", subtotal: "100", cuenta_gasto_id: copia.cuentas.gastoFactura[0].id, concepto: "Zz con proveedor nuevo" });
  await entra(facturar, "contabilidad.factura_proveedor");
  await rechaza(op("proveedor", ficha), "identificacion_repetida", "contabilidad.proveedor");
  await rechaza(op("proveedor", { ...ficha, identificacion: "123" }), "identificacion_invalida", "contabilidad.proveedor");
  console.log("✓ proveedor nuevo: la factura anotada con él lo encuentra, y el repetido se avisa");

  // --- asiento
  const usables = c.catalogo.filter((x) => x.usable);
  const lineas = [{ cuenta_id: usables[0].id, debe: "75.50", haber: "" }, { cuenta_id: usables[1].id, debe: "", haber: "75.50" }];
  const asiento = await entra(op("asiento_borrador", { fecha: hoy, concepto: "Zz ajuste", lineas }), "contabilidad.asiento");
  assert.deepEqual(await cuadre(asiento.id), { debe: 75.5, haber: 75.5 });
  const procesado = await una("SELECT to_jsonb(a) AS a FROM contabilidad.asiento a WHERE id = $1", [asiento.id]) as unknown as { a: Record<string, unknown> };
  assert.ok(!procesado.a.procesado && !procesado.a.procesado_en, "no pasa solo a los libros");
  await rechaza(op("asiento_borrador", { fecha: hoy, concepto: "Zz ajuste", lineas: [lineas[0], { ...lineas[1], haber: "75" }] }), "descuadrado", "contabilidad.asiento");
  await rechaza(op("asiento_borrador", { fecha: hoy, concepto: "Zz ajuste", lineas: [lineas[0], { ...lineas[1], cuenta_id: c.catalogo.find((x) => !x.usable)!.id }] }), "cuenta_no_permitida", "contabilidad.asiento");
  const limitado = { ...yo, excepciones: [{ permiso: "contabilidad.asiento_manual" as const, concedido: false }] } as typeof yo;
  await rechaza(op("asiento_borrador", { fecha: hoy, concepto: "Zz ajuste", lineas }), "no_permitido", "contabilidad.asiento", limitado);
  assert.ok(!(await copiaDeTrabajo(limitado)).copia.usuario.puede.includes("asiento_borrador"));
  console.log("✓ asiento: cuadrado, sin procesar, y solo de quien puede escribirlos");
});
process.exit();

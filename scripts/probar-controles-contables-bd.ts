// Controles de contabilidad: quién ve montos, quién aprueba, y que caja, nómina e inventario no se descuadren. Llama a
// las acciones reales con una sesión prestada, en una transacción que se deshace.
// Uso: npx tsx scripts/probar-controles-contables-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";
import { entrar, formulario, reglas } from "./dobles-de-acciones";

await enPrueba(async (una) => {
  const { claveDia } = await import("../src/lib/fechas");
  const { eventosDeAuditoria } = await import("../src/server/auditoria/consultas");
  const actividad = await import("../src/server/actividad/registro");
  const transporte = await import("../src/server/reportes/transporte");
  const patrocinio = await import("../src/server/patrocinadores/consultas");
  const detalle = await import("../src/server/patrocinadores/detalle");
  const accionesPatrocinio = await import("../src/server/patrocinadores/acciones");
  const { documentoEstudiantesPatrocinador } = await import("../src/server/exportar/documentos/listas");
  const cajas = await import("../src/server/contabilidad/cajas/acciones");
  const proveedores = await import("../src/server/contabilidad/proveedores/acciones");
  const nomina = await import("../src/server/contabilidad/nomina/acciones");
  const inventario = await import("../src/server/contabilidad/inventario/acciones");
  const retenciones = await import("../src/server/contabilidad/retenciones/acciones");
  const dgii = await import("../src/server/contabilidad/dgii/acciones");
  const recibidos = await import("../src/server/contabilidad/comprobantes/recibidos-acciones");
  const config = await import("../src/server/contabilidad/configuracion/acciones");
  const cierre = await import("../src/server/contabilidad/cierre/acciones");

  const hoy = claveDia();
  const regla = reglas(una);
  type Fila = Record<string, unknown>;
  const fila = async (sql: string, v: unknown[] = []) => (await una(sql, v)) as Fila;
  const id = async (sql: string, v: unknown[] = []) => String((await fila(sql, v))?.id ?? assert.fail(`sin datos: ${sql}`));
  const n = async (sql: string, v: unknown[] = []) => Number((await fila(sql, v)).n);
  const crear = (rol: string) =>
    id("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1::text, id FROM rol WHERE nombre = $1 RETURNING id", [rol]);
  const como = (usuario: string) => una("SELECT set_config('app.usuario_id', $1, true)", [usuario]);

  const [ana, beto, dev, owner, estudianteU] = [await crear("contabilidad"), await crear("contabilidad"), await crear("developer"), await crear("owner"), await crear("estudiante")];
  await como(ana);

  // ---------------------------------------------------------------- montos
  await regla("C1 · el detalle de auditoría sale sin montos, y buscarlos no los revela", async () => {
    await una("INSERT INTO audit_log (usuario_id, accion, entidad, datos) VALUES ($1, 'beca.asignada', 'asignacion_beca', '{\"monto\": 987654.21, \"estudiante\": \"zz\"}')", [ana]);
    await una("INSERT INTO audit_log (usuario_id, accion, entidad, datos) VALUES ($1, 'zz.lista', 'zz', '[\"monto\"]')", [ana]);
    const eventos = await eventosDeAuditoria({ usuarioId: ana });
    assert.deepEqual(eventos.find((e) => e.accion === "beca.asignada")?.datos, { estudiante: "zz" });
    assert.ok(eventos.some((e) => e.accion === "zz.lista"), "un detalle que no es objeto no rompe la consulta");
    const buscar = (q: string) => actividad.eventosParaExportar("general", { periodo: "hoy", pestana: "acciones", usuarioId: ana, q });
    assert.equal((await buscar("asignacion_beca")).length, 1);
    assert.ok(!JSON.stringify(await buscar("asignacion_beca")).includes("987654"));
    assert.equal((await buscar("987654.21")).length, 0, "la búsqueda encuentra la fila por su monto");
  });

  await regla("C2 · el reporte de transporte no trae dinero sin permiso contable", async () => {
    const p = { tipo: "anio", desde: "2026-01-01", hasta: "2027-01-01", agrupar: "mes" } as never;
    const [sin, con] = [await transporte.resumenPasaje(p, false), await transporte.resumenPasaje(p, true)];
    assert.equal(sin.monto, null);
    assert.equal(typeof con.monto, "number");
    assert.equal(sin.entregas, con.entregas);
    assert.ok((await transporte.quienesMasUsan(p, false)).every((q) => q.monto === null));
    assert.ok((await transporte.pasajePorLugar(p)).every((l) => !("monto" in l)));
  });

  await regla("C3 · ni el developer ni administración ven aportes, tampoco con «Ver como», y al guardar no los borra", async () => {
    const patrocinador = await id("INSERT INTO patrocinador (nombre, tipo, estado, monto_mensual) VALUES ('Zz Patrocinador', 'persona', 'activo', 250) RETURNING id");
    const otro = await id("INSERT INTO patrocinador (nombre, tipo, estado, monto_mensual) VALUES ('Zz Otro', 'persona', 'activo', 90) RETURNING id");
    const becado = await id("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz Becado', 'becado', 'activo') RETURNING id");
    await una("INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto) VALUES ($1, $2, 175)", [becado, patrocinador]);
    const vistos = async () => [
      (await patrocinio.directorioPatrocinadores({ busqueda: "Zz Patrocinador" }))[0].monto_mensual,
      (await patrocinio.becadosConPatrocinio("Zz Becado"))[0].monto,
      (await patrocinio.patrocinadoresActivos()).find((p) => p.id === patrocinador)?.monto_mensual,
      (await detalle.patrocinadorPorId(patrocinador))?.monto_mensual,
      (await detalle.becadosDelPatrocinador(patrocinador, hoy.slice(0, 7)))[0].monto,
    ];
    const exporta = async () => JSON.stringify(await documentoEstudiantesPatrocinador(patrocinador));

    for (const rol of ["owner", "contabilidad"]) {
      entrar(owner, rol);
      assert.deepEqual(await vistos(), [250, 175, 250, 250, 175], rol);
      assert.ok((await exporta()).includes("175.00"));
    }
    const verComo = () => Object.assign(globalThis, { __sesion: { id: owner, realId: dev, rol: "owner", rolReal: "developer" } });
    // Administración lleva a los patrocinadores sin cifras desde el 27 dic 2026.
    for (const sesion of [() => entrar(dev, "developer"), verComo, () => entrar(owner, "admin")]) {
      sesion();
      assert.deepEqual(await vistos(), [null, null, null, null, null]);
      assert.ok(!/175|Aporte/.test(await exporta()));
    }

    entrar(dev, "developer");
    assert.equal((await accionesPatrocinio.guardarPatrocinador({ estado: "inicial" }, formulario({ id: patrocinador, nombre: "Zz Editado", tipo: "persona", estado: "activo" }))).estado, "ok");
    assert.equal(await n("SELECT monto_mensual::float8 AS n FROM patrocinador WHERE id = $1", [patrocinador]), 250);
    assert.equal((await accionesPatrocinio.asignarBeca({ estado: "inicial" }, formulario({ estudiante: becado, patrocinador: otro }))).estado, "ok");
    assert.equal(await n("SELECT monto::float8 AS n FROM asignacion_beca WHERE estudiante_id = $1 AND estado = 'activo'", [becado]), 175);
    entrar(owner, "owner");
    assert.equal((await accionesPatrocinio.asignarBeca({ estado: "inicial" }, formulario({ estudiante: becado, patrocinador }))).estado, "ok");
    assert.equal(await n("SELECT monto::float8 AS n FROM asignacion_beca WHERE estudiante_id = $1 AND estado = 'activo'", [becado]), 175, "sin decir el monto se hereda");
    await una("UPDATE patrocinador SET estado = 'inactivo' WHERE id = $1", [patrocinador]);
    assert.equal((await accionesPatrocinio.asignarBeca({ estado: "inicial" }, formulario({ estudiante: becado, patrocinador, monto: "5" }))).estado, "no_encontrado");
    assert.equal(await n("SELECT monto::float8 AS n FROM asignacion_beca WHERE estudiante_id = $1 AND estado = 'activo'", [becado]), 175, "un intento fallido no deja sin patrocinador");
    assert.equal((await accionesPatrocinio.guardarPatrocinador({ estado: "inicial" }, formulario({ id: patrocinador, nombre: "Zz Editado", tipo: "persona", estado: "activo", monto: "300" }))).estado, "ok");
    assert.equal(await n("SELECT monto_mensual::float8 AS n FROM patrocinador WHERE id = $1", [patrocinador]), 300);
  });

  // ---------------------------------------------------------------- caja
  const cuentaCaja = await id(
    "INSERT INTO contabilidad.cuenta_contable (codigo, nombre, tipo, padre_id, admite_movimiento, activa) SELECT '1.1.1.98', 'Zz Caja', tipo, padre_id, true, true FROM contabilidad.cuenta_contable WHERE codigo = '1.1.1.1' RETURNING id",
  );
  const nuevaCaja = async (codigo: string, saldo: number, abierta = true, configurada = true, cuenta = cuentaCaja) => {
    const caja = await id(
      "INSERT INTO contabilidad.caja (codigo, nombre, departamento, tipo, responsable_id, supervisor_id, moneda, fondo_fijo, saldo_actual, cuenta_contable_id, abierta, desglose_configurado, creado_por) VALUES ($1, 'Zz Caja', 'Zz', 'caja', $2, $2, 'DOP', $3, $3, $4, $5, $6, $2) RETURNING id",
      [codigo, ana, saldo, cuenta, abierta, configurada],
    );
    if (saldo) await una("INSERT INTO contabilidad.caja_desglose (caja_id, denominacion, tipo, cantidad) VALUES ($1, 1000, 'billete', $2)", [caja, saldo / 1000]);
    return caja;
  };
  const saldo = (caja: string) => n("SELECT saldo_actual::float8 AS n FROM contabilidad.caja WHERE id = $1", [caja]);

  await regla("C4 · con la caja abierta el desglose no cambia el saldo; el inicial y la reapertura sí", async () => {
    entrar(ana, "contabilidad");
    const caja = await nuevaCaja("ZZ1", 3000);
    const conteos = [{ denominacion: 1000, cantidad: 9 }];
    assert.deepEqual(await cajas.guardarDesgloseCajaAction({ cajaId: caja, conteos }), { exito: false, error: "desglose_no_coincide" });
    assert.deepEqual(await cajas.abrirCajaGeneralAction({ cajaId: caja, conteos, actualizarDesglose: true }), { exito: false, error: "desglose_no_coincide" });
    assert.equal(await saldo(caja), 3000);
    assert.equal((await cajas.guardarDesgloseCajaAction({ cajaId: caja, conteos: [{ denominacion: 500, cantidad: 6 }] })).exito, true, "cambiar billetes por el mismo total");
    const sinDesglose = await nuevaCaja("ZZ2", 0, true, false);
    assert.equal((await cajas.guardarDesgloseCajaAction({ cajaId: sinDesglose, conteos })).exito, true);
    assert.equal(await saldo(sinDesglose), 9000);
    const cerrada = await nuevaCaja("ZZ3", 3000, false);
    assert.equal((await cajas.abrirCajaGeneralAction({ cajaId: cerrada, conteos, actualizarDesglose: true })).exito, true);
  });

  await regla("C5 · el cierre de Caja General nace aprobado y no se puede aprobar otra vez", async () => {
    entrar(ana, "contabilidad");
    const caja = await nuevaCaja("ZZ1", 3000);
    const r = await cajas.cuadreYCierreCajaGeneralAction({ cajaId: caja, fecha: hoy, conteos: [{ denominacion: 1000, cantidad: 2 }], justificacion: "Prueba de faltante" } as never);
    assert.equal(r.exito, true, JSON.stringify(r));
    const arqueo = (r as { id: string }).id;
    assert.equal((await fila("SELECT estado FROM contabilidad.arqueo WHERE id = $1", [arqueo])).estado, "aprobado");
    await una("UPDATE contabilidad.arqueo SET estado = 'cerrado' WHERE id = $1", [arqueo]);
    entrar(beto, "contabilidad");
    assert.deepEqual(await cajas.aprobarArqueoAction(arqueo), { exito: false, error: "ya_aprobado" });
    assert.equal(await saldo(caja), 2000, "la diferencia no se aplica dos veces");
    entrar(ana, "contabilidad");
    await una("UPDATE contabilidad.caja SET abierta = true WHERE id = $1", [caja]);
    assert.equal((await cajas.realizarArqueoAction({ cajaId: caja, fecha: hoy, conteos: [{ denominacion: 1000, cantidad: 2 }] })).exito, false);
  });

  // ---------------------------------------------------------------- facturas
  const proveedor = await id("SELECT id FROM contabilidad.proveedor WHERE estado = 'activo' LIMIT 1");
  const gasto = await id("SELECT id FROM contabilidad.cuenta_contable WHERE activa AND admite_movimiento AND codigo LIKE '5.%' ORDER BY codigo LIMIT 1");
  const campos = (extra: Record<string, string> = {}) =>
    formulario({ proveedor, fecha_emision: hoy, fecha_vencimiento: hoy, moneda: "DOP", subtotal: "1000", cuenta_gasto_id: gasto, concepto: "Zz factura", ...extra });
  const guardar = (extra?: Record<string, string>) => proveedores.guardarFactura({ estado: "inicial" } as never, campos(extra)) as Promise<{ estado: string; id?: string }>;
  const aprobar = async (factura: string) => (await proveedores.aprobarFactura({ estado: "inicial" } as never, formulario({ id: factura }))).estado;

  await regla("Elly · deshacer un cambio de patrocinador devuelve el anterior con su monto", async () => {
    const { buscarHerramienta } = await import("../src/server/ia/herramientas");
    const herramienta = buscarHerramienta("asignar_beca_patrocinador")!;
    const nuevo = (nombre: string) => id("INSERT INTO patrocinador (nombre, tipo, estado, monto_mensual) VALUES ($1, 'persona', 'activo', 0) RETURNING id", [nombre]);
    const [a, b] = [await nuevo("Zz A"), await nuevo("Zz B")];
    const becado = await id("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz Becado Elly', 'becado', 'activo') RETURNING id");
    const activa = () => fila("SELECT patrocinador_id, monto::float AS monto FROM asignacion_beca WHERE estudiante_id = $1 AND estado = 'activo'", [becado]);
    entrar(owner, "owner");
    const quien = { id: owner, rol: "owner" } as never;
    const asignar = (patrocinador: string, monto: string) => herramienta.ejecutar(quien, { estudiante_id: becado, patrocinador_id: patrocinador, monto }, { agente: "prueba" });
    const deshacer = (r: { deshacer?: Record<string, unknown> }) => herramienta.deshacer!(quien, { entidad_tipo: "estudiante", entidad_id: becado, deshacer: r.deshacer ?? null });
    const primera = await asignar(a, "100");
    const cambio = await asignar(b, "40");
    assert.equal(cambio.ok, true);
    assert.equal(await deshacer(cambio), true);
    assert.deepEqual(await activa(), { patrocinador_id: a, monto: 100 });
    assert.equal(await deshacer(primera), true, "sin anterior, se queda sin patrocinador");
    assert.equal(await activa(), undefined);
  });

  await regla("C6 · quien cambia los datos de una factura tampoco la aprueba", async () => {
    entrar(ana, "contabilidad");
    const { id: factura, estado } = await guardar();
    assert.equal(estado, "ok");
    assert.equal(await aprobar(factura!), "mismo_usuario", "quien la creó");
    entrar(beto, "contabilidad");
    assert.equal((await guardar({ id: factura!, subtotal: "9000" })).estado, "ok");
    assert.equal(await aprobar(factura!), "mismo_usuario", "quien le cambió el monto");
    assert.equal((await guardar({ id: factura!, subtotal: "9500", aprobar_despues: "1" })).estado, "mismo_usuario", "cambiar y aprobar en el mismo envío");
    entrar(owner, "owner");
    assert.equal((await guardar({ id: factura!, subtotal: "9500", ncf: "B0100000997", aprobar_despues: "1" })).estado, "ok", "completar el NCF y aprobar sin tocar los datos");
  });

  await regla("C6 · si todos los que aprueban la tocaron, la aprueba quien no hizo el último cambio", async () => {
    entrar(ana, "contabilidad");
    const { id: factura } = await guardar();
    entrar(beto, "contabilidad");
    await guardar({ id: factura!, subtotal: "9000" });
    await una(
      "INSERT INTO usuario_permiso (usuario_id, permiso_id, concedido) SELECT u.id, p.id, false FROM usuario u, permiso p WHERE p.codigo = 'contabilidad.aprobar' AND u.id NOT IN ($1, $2) AND u.activo AND EXISTS (SELECT 1 FROM rol_permiso rp WHERE rp.rol_id = u.rol_id AND rp.permiso_id = p.id) ON CONFLICT (usuario_id, permiso_id) DO UPDATE SET concedido = false",
      [ana, beto],
    );
    assert.equal(await aprobar(factura!), "mismo_usuario");
    entrar(ana, "contabilidad");
    assert.equal(await aprobar(factura!), "ok");
  });

  await regla("C7 · la solicitud solo cuenta como segunda mirada si la aprobó otra persona", async () => {
    const pedir = (solicitante: string, monto: number | null = 1_000_000, moneda = "DOP") =>
      id("INSERT INTO solicitud (tipo, titulo, estado, solicitante_id, monto, moneda) VALUES ('MATERIALES', 'Zz pedido', 'enviada', $1, $2, $3) RETURNING id", [solicitante, monto, moneda]);
    entrar(ana, "contabilidad");
    const propia = (await guardar({ solicitud_id: await pedir(ana) })).id!;
    assert.equal(await aprobar(propia), "mismo_usuario", "la pidió ella misma");
    const aceptada = (await guardar({ solicitud_id: await pedir(estudianteU) })).id!;
    assert.equal(await aprobar(aceptada), "mismo_usuario", "«aceptada» la puso ella al registrar");
    const suelta = (await guardar()).id!;
    const ajena = await pedir(estudianteU);
    await una("INSERT INTO solicitud_paso (solicitud_id, estado_anterior, estado_nuevo, usuario_id) VALUES ($1, 'en_revision', 'aprobada', $2)", [ajena, owner]);
    assert.equal((await guardar({ id: suelta, solicitud_id: ajena, aprobar_despues: "1" })).estado, "mismo_usuario", "la solicitud del formulario no cuenta");
    const revisada = (await guardar({ solicitud_id: ajena })).id!;
    assert.equal(await aprobar(revisada), "ok");
    const conPaso = async (monto: number | null, moneda = "DOP", rnc: string | null = null) => {
      const pedida = await pedir(estudianteU, monto, moneda);
      await una("INSERT INTO solicitud_paso (solicitud_id, estado_anterior, estado_nuevo, usuario_id) VALUES ($1, 'en_revision', 'aprobada', $2)", [pedida, owner]);
      await una("UPDATE solicitud SET proveedor_rnc = $2 WHERE id = $1", [pedida, rnc]);
      return aprobar((await guardar({ solicitud_id: pedida })).id!);
    };
    assert.equal(await conPaso(1), "mismo_usuario", "la factura pasa del monto aprobado");
    assert.equal(await conPaso(null), "mismo_usuario", "la solicitud no tenía monto");
    assert.equal(await conPaso(1_000_000, "USD"), "mismo_usuario", "otra moneda");
    assert.equal(await conPaso(1_000_000, "DOP", "999999999"), "mismo_usuario", "otro proveedor");
  });

  await regla("C10 · repetir el NCF de una factura anulada no levanta alerta de doble cobro", async () => {
    entrar(ana, "contabilidad");
    const alertas = () => n("SELECT count(*)::int AS n FROM contabilidad.alerta WHERE tipo = 'factura_duplicada'");
    const antes = await alertas();
    const { id: factura } = await guardar({ ncf: "B0100000998" });
    assert.equal((await guardar({ ncf: "B0100000998" })).estado, "factura_duplicada");
    assert.equal(await alertas(), antes + 1, "si la otra está vigente, sí");
    entrar(beto, "contabilidad");
    assert.equal((await proveedores.anularFactura({ estado: "inicial" } as never, formulario({ id: factura!, motivo: "Prueba de anulación" }))).estado, "ok");
    entrar(ana, "contabilidad");
    await guardar({ ncf: "B0100000998" });
    assert.equal(await alertas(), antes + 1);
  });

  // ---------------------------------------------------------------- nómina
  const nuevaNomina = async (neto: number) => {
    const nom = await id("INSERT INTO contabilidad.nomina (codigo, anio, mes, fecha_corte, fecha_pago, estado, total_devengado, total_neto, creado_por) VALUES ($1, 2026, 12, $2, $2, 'aprobada', $3, $3, $4) RETURNING id", ["ZZ-NOM", hoy, neto, beto]);
    await una("INSERT INTO contabilidad.nomina_linea (nomina_id, empleado_id, centro_costo_id, salario_base, total_devengado, neto_a_pagar) SELECT $1, (SELECT id FROM contabilidad.empleado LIMIT 1), (SELECT id FROM contabilidad.centro_costo LIMIT 1), $2, $2, $2", [nom, neto]);
    return nom;
  };
  const estadoNomina = async (nom: string) => (await fila("SELECT estado FROM contabilidad.nomina WHERE id = $1", [nom])).estado;

  await regla("C8 · la nómina no se paga desde donde no hay dinero, y desde caja descuenta los billetes", async () => {
    entrar(ana, "contabilidad");
    const nom = await nuevaNomina(2000);
    const asientos = () => n("SELECT count(*)::int AS n FROM contabilidad.asiento");
    const antes = await asientos();
    const falla = async (motivo: string, desglose?: { denominacion: number; cantidad: number }[]) => {
      const r = await nomina.pagarNomina(nom, cuentaCaja, desglose);
      assert.equal(r.ok, false, motivo);
      assert.equal(await estadoNomina(nom), "aprobada");
      assert.equal(await asientos(), antes);
      return r as { error: string; desglose?: { monto: number } };
    };
    assert.equal((await falla("cuenta sin banco ni caja")).error, "no_encontrada");
    const cerrada = await nuevaCaja("ZZ1", 5000, false);
    assert.equal((await falla("caja cerrada")).error, "caja_cerrada");
    await una("UPDATE contabilidad.caja SET abierta = true, saldo_actual = 1000 WHERE id = $1", [cerrada]);
    assert.equal((await falla("sin saldo")).error, "saldo_insuficiente");
    await una("UPDATE contabilidad.caja SET saldo_actual = 5000 WHERE id = $1", [cerrada]);
    assert.equal((await falla("sin desglose")).desglose?.monto, 2000);
    assert.equal((await falla("billetes que no hay", [{ denominacion: 2000, cantidad: 1 }])).error, "denominacion_insuficiente");
    const pago = await nomina.pagarNomina(nom, cuentaCaja, [{ denominacion: 1000, cantidad: 2 }]);
    assert.equal(pago.ok, true, JSON.stringify(pago));
    assert.equal(await saldo(cerrada), 3000);
    assert.equal(await n("SELECT sum(denominacion * cantidad)::float8 AS n FROM contabilidad.caja_desglose WHERE caja_id = $1", [cerrada]), 3000);
    assert.equal(await n("SELECT count(*)::int AS n FROM contabilidad.caja_movimiento WHERE caja_id = $1 AND tipo = 'egreso' AND monto = 2000", [cerrada]), 1);
    assert.equal(await asientos(), antes + 1, "un solo asiento");
  });

  await regla("C9 · anular una nómina pide el motivo", async () => {
    entrar(ana, "contabilidad");
    const nom = await nuevaNomina(2000);
    await una("UPDATE contabilidad.nomina SET estado = 'borrador' WHERE id = $1", [nom]);
    await assert.rejects(nomina.anularNomina(nom, "   "));
    await nomina.anularNomina(nom, "Prueba de anulación");
    assert.equal(await estadoNomina(nom), "anulada");
  });

  // ---------------------------------------------------------------- lo demás
  await regla("C13 · solo hay comprobante de retención de una factura aprobada", async () => {
    entrar(ana, "contabilidad");
    const { id: factura } = await guardar();
    await una("UPDATE contabilidad.factura_proveedor SET retencion_isr = 10 WHERE id = $1", [factura]);
    const r = await retenciones.emitirComprobanteRetencion({ facturaId: factura!, fechaEmision: hoy });
    assert.equal(r.ok, false);
    assert.match((r as { error: string }).error, /aprobada/);
  });

  await regla("C14 · una declaración presentada no se vuelve a presentar", async () => {
    entrar(ana, "contabilidad");
    const d = await id("INSERT INTO contabilidad.declaracion (tipo, ejercicio, periodo, estado, generado_por) VALUES ('IT-1', 2099, 1, 'borrador', $1) RETURNING id", [ana]);
    const presentar = (numero: string) => dgii.marcarDeclaracionPresentada({ id: d, numeroAutorizacionDgii: numero, fechaPresentacion: hoy });
    assert.equal((await presentar("ZZ-1")).ok, true);
    assert.equal((await presentar("ZZ-2")).ok, false);
    assert.equal((await fila("SELECT numero_autorizacion_dgii AS n FROM contabilidad.declaracion WHERE id = $1", [d])).n, "ZZ-1");
  });

  await regla("C15 · aplicar un conteo no borra lo que se movió después de contar", async () => {
    entrar(ana, "contabilidad");
    const art = (await inventario.crearArticulo({ codigo: "ZZ-A", nombre: "Zz Artículo", categoria: (await fila("SELECT coalesce((SELECT categoria FROM contabilidad.articulo LIMIT 1), 'oficina') AS c")).c, unidad_medida: "unidad" } as never)).id;
    await una("UPDATE contabilidad.articulo SET stock_actual = 10 WHERE id = $1", [art]);
    const conteo = await inventario.crearConteoFisico({ fecha: hoy, descripcion: "Zz conteo" });
    await una("UPDATE contabilidad.articulo SET stock_actual = 15 WHERE id = $1", [art]);
    const linea = await id("SELECT id FROM contabilidad.conteo_fisico_linea WHERE conteo_id = $1 AND articulo_id = $2", [conteo.id, art]);
    entrar(beto, "contabilidad");
    const r = await inventario.aplicarConteoFisico(conteo.id, [{ lineaId: linea, stockFisico: 8 }]);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(await n("SELECT stock_actual::float8 AS n FROM contabilidad.articulo WHERE id = $1", [art]), 13);
    const k = await fila("SELECT stock_anterior::float8 AS a, stock_posterior::float8 AS d FROM contabilidad.inventario_movimiento WHERE articulo_id = $1", [art]);
    assert.deepEqual([k.a, k.d], [15, 13]);
  });

  await regla("C16 · un comprobante ya revisado no se reescribe, y la revisión queda en la bitácora", async () => {
    entrar(ana, "contabilidad");
    const c = await id("INSERT INTO contabilidad.comprobante_recibido (remitente_id, archivo_url, monto, moneda, fecha_comprobante, concepto, categoria, estado) VALUES ($1, 'zz', 100, 'DOP', $2, 'Zz comprobante', 'otros', 'recibido') RETURNING id", [estudianteU, hoy]);
    assert.equal((await recibidos.validarComprobanteRecibido({ id: c, estado: "validado", monto: 120 })).ok, true);
    const b = await fila("SELECT accion, (antes->>'monto')::float8 AS a, (despues->>'monto')::float8 AS d, campos_cambiados AS c, usuario_id FROM contabilidad.bitacora WHERE registro_id = $1", [c]);
    assert.deepEqual([b.accion, b.a, b.d, b.usuario_id], ["aprobar", 100, 120, ana]);
    assert.ok((b.c as string[]).includes("estado"));
    assert.equal((await recibidos.validarComprobanteRecibido({ id: c, estado: "rechazado", monto: 1 })).ok, false);
    assert.equal(await n("SELECT monto::float8 AS n FROM contabilidad.comprobante_recibido WHERE id = $1", [c]), 120);
  });

  await regla("C17 · no se reabre un mes de un año con cierre anual", async () => {
    entrar(ana, "contabilidad");
    const mes = await id("INSERT INTO contabilidad.periodo_contable (anio, mes, estado) VALUES (2098, 1, 'cerrado') RETURNING id");
    await una("INSERT INTO contabilidad.cierre_anual (ejercicio, fecha_cierre, total_ingresos, total_gastos, superavit_deficit, cerrado_por) VALUES (2098, $1, 0, 0, 0, $2)", [hoy, ana]);
    assert.equal((await config.reabrirPeriodo({ estado: "inicial" }, formulario({ id: mes, motivo: "Prueba de reapertura" }))).estado, "ejercicio_cerrado");
    await assert.rejects(cierre.reabrirPeriodoMensual(mes, "Prueba de reapertura"), /ejercicio_cerrado/);
  });
});
if (!process.exitCode) console.log("✓ Controles contables en orden");

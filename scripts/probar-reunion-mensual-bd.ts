// La reunión mensual configurable y su pase (0243), en una transacción que se deshace: no avisa a nadie.
// Uso: npx tsx scripts/probar-reunion-mensual-bd.ts
import assert from "node:assert/strict";

import { aplicarMigracion, becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  await aplicarMigracion(una);
  const r = await import("../src/server/bienestar/reunion-mensual");
  const { guardarReunionEnBase, avisoDeCambio } = await import("../src/server/bienestar/reunion-mensual-configurar");
  const { fechasDelMes } = await import("../src/server/bienestar/evidencias");
  const { calendarioDelMes } = await import("../src/server/calendario/consultas");
  const { agendaDelEstudiante } = await import("../src/server/estudiantes/agenda");
  const { crearExcusa } = await import("../src/server/bienestar/excusas");
  const { diaEnRD } = await import("../src/lib/fechas");
  const { PERMISOS_POR_ROL, ROLES } = await import("../src/lib/rbac");
  const { codigoDelPase, estadoReunion, fechaValidaParaMes, textoDelPase, ultimoDomingo } = await import("../src/lib/servicio-mensual");

  const hoy = diaEnRD();
  const mas = (n: number) => diaEnRD(new Date(Date.now() + n * 86_400_000));
  const yo = await becadoDePrueba(una, "Zz Ana");
  const otro = await becadoDePrueba(una, "Zz Beto");
  const academia = (await una("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz academia', 'becado', 'academia_liderazgo') RETURNING id")).id as unknown as string;
  const externo = (await una("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz externo', 'externo', 'activo') RETURNING id")).id as unknown as string;
  const docente = (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Docente', id FROM rol WHERE nombre = 'docente' RETURNING id")).id as unknown as string;
  const guardar = (mes: string, cambio: Partial<Parameters<typeof guardarReunionEnBase>[0]>) =>
    guardarReunionEnBase({ mes, sinReunion: false, fecha: null, hora: null, lugar: null, descripcion: null, limite: null, flyerAlt: null, ...cambio }, docente);
  const calendario = (mes: string, usuarioId = docente, rol: "docente" | "estudiante" = "docente") =>
    calendarioDelMes({ usuarioId, rol, imparteDocencia: false, verReuniones: false, atiendeCitas: false, mes }).then((l) => l.filter((e) => e.origen === "reunion_mensual"));

  // 1 · Sin tocar nada, el último domingo; solo desde 2027-01.
  for (const mes of ["2031-02", "2031-03", "2031-08", "2032-02"]) assert.equal((await fechasDelMes(mes))!.reunion_fecha, ultimoDomingo(mes));
  assert.equal((await una("SELECT public.fecha_reunion_mensual('2026-11') AS f")).f, null);
  assert.equal((await calendario("2031-03"))[0].dia, "2031-03-30");
  console.log("✓ 1 · un mes sin cambios es el último domingo");

  // 2 · Mes sin reunión: ni agenda, ni portada, ni falta.
  await guardar("2031-04", { sinReunion: true, fecha: "2031-04-27" });
  assert.equal((await calendario("2031-04")).filter((e) => e.id === "2031-04").length, 0);
  assert.equal((await agendaDelEstudiante(yo.estudiante, "2031-04", yo.usuario)).filter((e) => e.origen === "reunion_mensual").length, 0);
  assert.equal((await r.proximaReunion("2031-04-01"))!.mes, "2031-05", "la portada pasa a la siguiente");
  assert.equal(estadoReunion(null, await r.situacionDeReunion("2031-04")), "no_aplica");
  assert.equal(await r.marcarEnLista(yo.estudiante, "2031-04", true, docente), "aun_no");
  console.log("✓ 2 · un mes sin reunión no sale en ningún sitio");

  // 3 · La de diciembre, el 3 de enero: una vez, en su fecha nueva, junto a la de enero.
  await guardar("2031-12", { fecha: "2032-01-04", lugar: "Salón" });
  const enero = (await agendaDelEstudiante(yo.estudiante, "2032-01", yo.usuario)).filter((e) => e.origen === "reunion_mensual");
  assert.deepEqual(enero.map((e) => [e.id, e.dia]), [["2031-12", "2032-01-04"], ["2032-01", ultimoDomingo("2032-01")]]);
  assert.equal((await agendaDelEstudiante(yo.estudiante, "2031-12", yo.usuario)).filter((e) => e.origen === "reunion_mensual").length, 0);
  assert.equal((await fechasDelMes("2032-02"))!.reunion_fecha, ultimoDomingo("2032-02"), "los demás meses no cambian");
  assert.ok(fechaValidaParaMes("2031-12", "2032-01-04") && !fechaValidaParaMes("2031-12", "2032-02-01") && !fechaValidaParaMes("2031-12", "2031-11-30") && !fechaValidaParaMes("2031-12", "2031-12-32"));
  console.log("✓ 3 · movida al mes siguiente sale una sola vez y no reemplaza la de ese mes");

  // 4 · Portada: el flyer se conserva al editar otra cosa, se puede quitar, y la reunión desaparece al pasar.
  await guardar("2031-05", { fecha: "2031-05-10", hora: "09:00", flyerRuta: "a.png", flyerAlt: "Zz" });
  await guardar("2031-05", { fecha: "2031-05-10", hora: "10:00", flyerAlt: "Zz" });
  const portada = (await r.proximaReunion("2031-05-10"))!;
  assert.ok(portada.flyer?.endsWith("/a.png") && portada.hora === "10:00" && portada.flyer_alt === "Zz", "el mismo día sigue");
  assert.equal((await r.proximaReunion("2031-05-11"))!.mes, "2031-06");
  assert.equal((await guardar("2031-05", { fecha: "2031-05-10", flyerRuta: null })).flyerViejo, "a.png");
  assert.equal((await r.proximaReunion("2031-05-10"))!.flyer, null);
  console.log("✓ 4 · portada: flyer, sin flyer y al día siguiente desaparece");

  // Avisos: mover y cancelar sí; el flyer, lo que ya pasó o guardar igual, no.
  const f = (await fechasDelMes("2031-05"))!;
  assert.equal(avisoDeCambio(f, f, hoy), null);
  assert.equal(avisoDeCambio(f, { ...f, flyer: "x", descripcion: "y" }, hoy), null);
  assert.equal(avisoDeCambio(f, { ...f, reunion_fecha: "2031-05-12" }, hoy)?.clave, "reunionMensualMovida");
  assert.equal(avisoDeCambio(f, { ...f, reunion_hora: "11:00" }, hoy)?.clave, "reunionMensual");
  assert.equal(avisoDeCambio(f, { ...f, sin_reunion: true, reunion_fecha: null }, hoy)?.clave, "reunionMensualCancelada");
  assert.equal(avisoDeCambio(f, { ...f, reunion_fecha: null }, "2031-06-01"), null);
  console.log("✓ avisa solo si cambia cuándo o dónde, o se cancela");

  // Pase y escaneo, con una reunión HOY guardada en un mes de prueba.
  const MES = "2030-05";
  await guardar(MES, { fecha: hoy });
  const pase = (await r.paseDe(yo.estudiante, MES))!;
  assert.equal(await r.paseDe(yo.estudiante, MES), pase, "siempre el mismo");
  assert.notEqual(await r.paseDe(otro.estudiante, MES), pase, "uno por estudiante");
  assert.notEqual(await r.paseDe(yo.estudiante, "2030-06"), pase, "y por reunión");
  assert.equal(await r.paseDe(externo, MES), null);
  assert.equal(codigoDelPase(textoDelPase(pase)), pase);
  assert.equal(codigoDelPase("https://otra.cosa/" + pase), null);
  assert.equal((await r.registrarPase("x".repeat(24), docente)).estado, "desconocido");
  assert.equal((await r.registrarPase((await r.paseDe(yo.estudiante, "2030-06"))!, docente)).estado, "otro_dia");
  await una("INSERT INTO registro_servicio (estudiante_id, mes, hizo_servicio) VALUES ($1, $2, true)", [yo.estudiante, MES]);
  assert.equal((await r.registrarPase(pase, docente)).estado, "ok");
  assert.equal((await r.registrarPase(pase, yo.usuario)).estado, "ya");
  const fila = await una("SELECT hizo_servicio, asistio_reunion, reunion_via, reunion_marcada_por FROM registro_servicio WHERE estudiante_id = $1 AND mes = $2", [yo.estudiante, MES]);
  assert.deepEqual({ ...(fila as object) }, { hizo_servicio: true, asistio_reunion: true, reunion_via: "qr", reunion_marcada_por: docente }, "la segunda lectura no cambia quién lo recibió, ni el servicio");
  assert.equal(await r.marcarEnLista(academia, MES, true, docente), "ok", "sin cuenta, a mano");
  assert.equal(await r.marcarEnLista(externo, MES, true, docente), "no_convocado");
  await guardar("2030-07", { fecha: mas(5) });
  assert.equal(await r.marcarEnLista(yo.estudiante, "2030-07", true, docente), "aun_no", "nadie marca antes de tiempo");
  console.log("✓ pase único, doble lectura, a mano, y nada antes del día");

  await una("UPDATE estudiante SET fecha_ingreso = $2::date WHERE id = ANY($1)", [[yo.estudiante, otro.estudiante, academia], mas(-60)]);

  // 5 · Falta sin excusa; con excusa, no, desde que se envía.
  const deLista = async (id: string) => (await r.listaDeReunion(MES)).find((c) => c.id === id)!;
  assert.equal(await r.situacionDeReunion(MES), "por_celebrar", "hoy todavía no es una falta");
  await guardar(MES, { fecha: mas(-1) });
  assert.equal(await r.situacionDeReunion(MES), "celebrada");
  assert.deepEqual([(await deLista(otro.estudiante)).asistio, (await deLista(otro.estudiante)).excusado], [false, false]);
  await crearExcusa({ estudianteId: otro.estudiante, mes: MES, tipo: "reunion", motivo: "Zz", autorId: otro.usuario, aprobada: false });
  assert.equal((await deLista(otro.estudiante)).excusado, true, "enviada, ya consta");
  assert.ok(!("motivo" in (await deLista(otro.estudiante))), "el motivo no viaja a la lista");
  assert.equal(await r.marcarEnLista(otro.estudiante, MES, true, docente), "ok", "excusado que llega queda presente");
  assert.equal((await deLista(academia)).asistio, true);
  console.log("✓ 5 · falta sin excusa; con excusa consta desde que se envía");

  // La lista de una reunión pasada es la de ese día: quien se gradúa después sigue; quien entró después no aparece.
  const nuevo = await becadoDePrueba(una, "Zz Nuevo");
  assert.equal(await deLista(nuevo.estudiante), undefined, "entró hoy, la reunión fue ayer");
  const falto = await becadoDePrueba(una, "Zz Falto");
  await una("UPDATE estudiante SET fecha_ingreso = $2::date, estado = 'graduado' WHERE id = $1", [falto.estudiante, mas(-60)]);
  await una("DELETE FROM estudiante_etapa WHERE estudiante_id = $1", [falto.estudiante]);
  await una("INSERT INTO estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, fecha_efectiva) VALUES ($1, 'activo', 'graduado', $2::date)", [falto.estudiante, hoy]);
  assert.equal((await deLista(falto.estudiante)).asistio, false, "se graduó hoy: ayer estaba convocado y faltó");
  assert.equal(await r.marcarEnLista(falto.estudiante, MES, true, docente), "ok", "y su marca se puede corregir");
  assert.equal(await r.marcarEnLista(falto.estudiante, MES, false, docente), "ok");

  // Descargar: los mismos datos en los cuatro formatos, sin el motivo de la excusa.
  const { EXPORTACIONES } = await import("../src/server/exportar/catalogo");
  const [{ documentoAPdf }, { documentoADocx }, { documentoAXlsx }, { documentoACsv }] = await Promise.all([import("../src/server/exportar/pdf"), import("../src/server/exportar/docx"), import("../src/server/exportar/xlsx"), import("../src/server/exportar/csv")]);
  const bajar = (mes: string) => EXPORTACIONES["lista-reunion"].construir(new URLSearchParams({ mes }), {} as never);
  await crearExcusa({ estudianteId: falto.estudiante, mes: MES, tipo: "reunion", motivo: "Zz motivo privado", autorId: docente, aprobada: true }).catch(() => null);
  const doc = (await bajar(MES))!;
  const csv = String(documentoACsv(doc));
  assert.match(csv, /Zz Ana.*Presente.*Zz Docente/);
  assert.ok(!csv.includes("motivo privado"));
  for (const pesa of [(await documentoAPdf(doc, "hoy")).length, (await documentoADocx(doc, "hoy")).length, (await documentoAXlsx(doc)).length]) assert.ok(pesa > 1000);
  assert.equal(await bajar("2031-04"), null, "mes sin reunión");
  assert.equal(await bajar("2031-13"), null);
  assert.deepEqual(EXPORTACIONES["lista-reunion"].permisos, ["reuniones.pasar_lista"]);
  console.log("✓ la lista se descarga en PDF, Word, Excel y CSV, y la de una reunión pasada no pierde a nadie");

  // En la ficha del estudiante, también sin cuenta del portal.
  const { seguimientoDelEstudiante } = await import("../src/server/expedientes/seguimiento");
  const suyo = (await seguimientoDelEstudiante(academia)).meses.find((m) => m.mes === MES);
  if (MES <= hoy.slice(0, 7)) assert.deepEqual([suyo?.reunion, suyo?.reunionFecha, suyo?.reunionPor], [true, mas(-1), "Zz Docente"]);
  const viejo = "2020-02";
  await una("INSERT INTO registro_servicio (estudiante_id, mes, asistio_reunion, reunion_marcada_en, reunion_marcada_por) VALUES ($1, $2, true, now(), $3)", [academia, viejo, docente]);
  const antigua = (await seguimientoDelEstudiante(academia)).meses.find((m) => m.mes === viejo)!;
  assert.deepEqual([antigua.reunion, antigua.reunionPor, /^\d{2}:\d{2}$/.test(antigua.reunionHora!)], [true, "Zz Docente", true], "también la de hace años");
  console.log("✓ la asistencia queda en la ficha del estudiante, con hora y quién la registró");

  // 6 · El personal la ve como opcional y nunca está en la lista.
  assert.equal((await calendario("2031-03"))[0].detalle, "opcional");
  assert.equal((await calendario("2031-03", yo.usuario, "estudiante"))[0].detalle, "obligatoria");
  assert.ok(!(await r.listaDeReunion(MES)).some((c) => c.nombre === "Zz Docente" || c.id === externo));
  console.log("✓ 6 · al personal no se le exige");

  // 7 · Permisos: en la base y en el reparto de fábrica, todo el equipo menos el estudiante.
  const conPermiso = (await una("SELECT array_agg(r.nombre ORDER BY r.nombre) AS l FROM rol r JOIN rol_permiso rp ON rp.rol_id = r.id JOIN permiso p ON p.id = rp.permiso_id WHERE p.codigo = 'reuniones.pasar_lista'")).l as unknown as string[];
  assert.deepEqual(conPermiso, ROLES.filter((x) => x !== "estudiante").sort());
  assert.ok(ROLES.every((x) => PERMISOS_POR_ROL[x].includes("reuniones.pasar_lista") === (x !== "estudiante")));
  assert.ok(!PERMISOS_POR_ROL.estudiante.includes("operaciones.escribir"));
  console.log("✓ 7 · un estudiante ni configura ni pasa lista");
});

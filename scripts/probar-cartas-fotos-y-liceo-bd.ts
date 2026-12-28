// La cuarta ronda, el índice de entrada a la Academia, y las cartas con copia y fotos (migración 0249). Todo se deshace y
// la red es falsa: no sale ningún correo ni se guarda ningún archivo.
// Uso: npx tsx --env-file=.env.local scripts/probar-cartas-fotos-y-liceo-bd.ts
import assert from "node:assert/strict";

import sharp from "sharp";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { alPedir, entrar, red, reglas } from "./dobles-de-acciones";

process.env.RESEND_API_KEY = "re_prueba";
process.env.RESEND_FROM = "Portal <portal@prueba.invalid>";
delete process.env.GEMINI_API_KEY;

await enPrueba(async (una) => {
  const regla = reglas(una);
  const { aprobarCarta } = await import("../src/server/correos/acciones");
  const { continuarCarta, recibirCorreo, registrarEstadoEntregaResend } = await import("../src/server/correos/procesar");
  const { vaciarColaCorreo } = await import("../src/server/correos/cola");
  const { guardarCalificacionesDe } = await import("../src/server/universidades/calificaciones-nucleo");
  const { recordLiceoDe } = await import("../src/server/record-liceo/consultas");
  const { herramientasDeComunidad } = (await import("../src/server/ia/herramientas/comunidad")) as unknown as { herramientasDeComunidad?: { nombre: string; ejecutar: (u: unknown, a: unknown) => Promise<{ ok: boolean; texto: string }> }[] };
  const quien = (await una("SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = 'admin' AND u.activo LIMIT 1")).id as unknown as string;
  entrar(quien, "admin");

  const foto = await sharp({ create: { width: 40, height: 30, channels: 3, background: "red" } }).jpeg().withMetadata({ exif: { IFD0: { Copyright: "zz-secreto" } } }).toBuffer();
  const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/>");
  const guardados = new Map<string, Buffer>();
  let enlaces: string[] = [];
  let resend = () => Response.json({ id: "zz-envio" });

  alPedir(({ url, metodo }) => {
    if (url.includes("/emails/receiving/")) return { data: enlaces.map((download_url) => ({ download_url })), has_more: false };
    if (url.startsWith("https://cdn.resend.app/foto")) return new Response(new Uint8Array(foto));
    if (url.startsWith("https://cdn.resend.app/svg")) return new Response(new Uint8Array(svg));
    if (url.startsWith("https://cdn.resend.app/caida")) return new Response("", { status: 500 });
    if (url.includes("/storage/v1/object/documentos/cartas/") && metodo === "GET") return guardados.size === 0 ? new Response("", { status: 404 }) : new Response(new Uint8Array(foto));
    if (url === "https://api.resend.com/emails") return resend();
    return {};
  });
  // Lo que se sube al almacén, para mirar los bytes que de verdad se guardarían.
  const subidas: Buffer[] = [];
  const falsa = globalThis.fetch;
  globalThis.fetch = (async (url: string, o?: RequestInit) => {
    if (o?.method === "POST" && String(url).includes("/object/documentos/cartas/")) subidas.push(Buffer.from(o.body as ArrayBuffer));

    return falsa(url, o);
  }) as typeof fetch;
  const enviados = () => red.filter((p) => p.url === "https://api.resend.com/emails").map((p) => JSON.parse(p.cuerpo));

  // Solo dentro de la transacción: la cola real no se toca ni se manda.
  await una("UPDATE correo_cola SET estado = 'enviado' WHERE estado = 'pendiente'");
  await una("INSERT INTO parametro_institucional (clave, valor) VALUES ('contacto.correo', to_jsonb('fundacion@prueba.invalid'::text)) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor").catch(() => {});

  const carta = async (conAdjuntos = true) => {
    red.length = 0;
    guardados.clear();
    const { estudiante } = await becadoDePrueba(una, "Zz Remitente", false);
    await una("UPDATE estudiante SET email = 'zz-becado@prueba.invalid' WHERE id = $1", [estudiante]);
    const p = (await una("INSERT INTO patrocinador (nombre, tipo, estado, email) VALUES ('Zz Dona', 'otro', 'activo', 'zz-dona@prueba.invalid') RETURNING id")).id;
    await una("INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto, fecha_inicio, estado) VALUES ($1, $2, 1, '2020-01-01', 'activo')", [estudiante, p]);
    const estado = await recibirCorreo({ messageId: `zz-${Math.random()}`, resendEmailId: "zz-recibido", remitente: "Zz <zz-becado@prueba.invalid>", asunto: "Zz", texto: "Gracias.", html: null, recibidoEn: new Date(), autenticacion: "pass", adjuntos: conAdjuntos ? 2 : 0 });
    const fila = (await una("UPDATE correo_patrocinador SET traduccion = 'Thank you.' WHERE estudiante_id = $1 RETURNING id, fotos, motivos", [estudiante])) as unknown as { id: string; fotos: { id: string; ruta: string }[]; motivos: string[] };

    return { estado, ...fila };
  };
  const aprobar = (id: string, modo: string, fotos: string[] = []) => {
    const f = new FormData();
    f.set("carta", id);
    f.set("modo", modo);
    fotos.forEach((x) => f.append("foto", x));

    return aprobarCarta(f);
  };
  const como = (id: string) => una("SELECT c.estado, c.modo_envio, c.fotos, c.estado_entrega, q.destinatario, q.copia, q.id AS cola FROM correo_patrocinador c LEFT JOIN correo_cola q ON q.id = c.correo_cola_id WHERE c.id = $1", [id]) as unknown as Promise<{ estado: string; modo_envio: string; fotos: { aprobada: boolean }[]; estado_entrega: string; destinatario: string; copia: string[] | null; cola: string }>;

  await regla("cuarto período: vale con A+ en una universidad por trimestres y no en una de cuatrimestres", async () => {
    const u = (await una("SELECT u.id, c.id AS carrera FROM universidad u LEFT JOIN carrera c ON c.universidad_id = u.id WHERE u.siglas = 'INTEC' LIMIT 1")) as unknown as { id: string };
    const { estudiante } = await becadoDePrueba(una, "Zz Trimestre", false);
    const carrera = (await una("INSERT INTO carrera (universidad_id, nombre) VALUES ($1, 'Zz Carrera') RETURNING id", [u.id])).id;
    const pensum = (await una("INSERT INTO pensum (carrera_id, version) VALUES ($1, 'zz') RETURNING id", [carrera])).id;
    await una("INSERT INTO pensum_materia (pensum_id, codigo, nombre, creditos, periodo_sugerido) VALUES ($1, 'ZZ101', 'Zz', 4, 1)", [pensum]);
    await una("UPDATE estudiante SET universidad_id = $2, carrera_id = $3, pensum_id = $4 WHERE id = $1", [estudiante, u.id, carrera, pensum]);
    const guardar = () => guardarCalificacionesDe({ usuarioId: quien, estudianteId: estudiante, periodo: { anio: 2026, ronda: 4 }, items: [{ codigo: "ZZ101", letra: "A+", nota: null }] as never });

    assert.equal((await guardar()).estado, "ok");
    assert.equal(Number((await una("SELECT indice_estudiante($1)::float8 AS n", [estudiante])).n), 4);
    await una("UPDATE universidad SET regimen = 'cuatrimestre' WHERE id = $1", [u.id]);
    assert.equal((await guardar()).estado, "periodo_invalido");
  });

  await regla("índice de entrada: se fija al entrar, y corregir, quitar o volver a entrar no lo cambia", async () => {
    const id = (await una("INSERT INTO estudiante (nombre, tipo, estado, promedio_secundaria) VALUES ('Zz Liceo', 'becado', 'postulado', 91.25) RETURNING id")).id as unknown as string;
    const leer = async () => (await una("SELECT promedio_ingreso::float8 AS n FROM estudiante WHERE id = $1", [id])).n as unknown as number | null;

    assert.equal(await leer(), null);
    await una("UPDATE estudiante SET estado = 'academia_liderazgo' WHERE id = $1", [id]);
    assert.equal(await leer(), 91.25);
    await una("UPDATE estudiante SET promedio_secundaria = 94 WHERE id = $1", [id]);
    const record = (await una("INSERT INTO record_liceo (estudiante_id, confirmado_at) VALUES ($1, now() + interval '1 day') RETURNING id", [id])).id;
    await una("INSERT INTO record_liceo_grado (record_id, grado, anio_inicio, anio_fin, centro) VALUES ($1, 5, 2025, 2026, 'Zz')", [record]);
    assert.equal((await recordLiceoDe(id)).esFinal, false);
    await una("INSERT INTO record_liceo_grado (record_id, grado, anio_inicio, anio_fin, centro) VALUES ($1, 6, 2026, 2027, 'Zz')", [record]);
    assert.deepEqual([(await recordLiceoDe(id)).promedioIngreso, (await recordLiceoDe(id)).promedioGlobal, (await recordLiceoDe(id)).esFinal], [91.25, 94, true]);
    await una("UPDATE estudiante SET promedio_secundaria = NULL WHERE id = $1", [id]);
    await una("UPDATE estudiante SET estado = 'postulado' WHERE id = $1", [id]);
    await una("UPDATE estudiante SET estado = 'academia_liderazgo', promedio_secundaria = 80 WHERE id = $1", [id]);
    assert.equal(await leer(), 91.25);
  });

  await regla("sin récord al entrar no se inventa, y lo que llegue después no se toma por el de entrada", async () => {
    const id = (await una("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz Sin', 'becado', 'academia_liderazgo') RETURNING id")).id as unknown as string;
    await una("UPDATE estudiante SET promedio_secundaria = 90 WHERE id = $1", [id]);
    const r = await recordLiceoDe(id);
    assert.deepEqual([r.promedioIngreso, r.pasoPorAcademia, r.esFinal], [null, true, false]);
  });

  await regla("fotos: se guarda la imagen limpia, y lo que no es foto, falla o no es de Resend se avisa", async () => {
    enlaces = ["https://cdn.resend.app/foto1", "https://cdn.resend.app/svg", "https://cdn.resend.app/caida", "https://malo.example/foto", "http://cdn.resend.app/foto"];
    const c = await carta();
    assert.equal(c.estado, "retenido");
    assert.equal(c.fotos.length, 1);
    assert.ok(c.motivos.includes("adjuntos_sin_abrir"));
    assert.ok(!red.some((p) => p.url.includes("malo.example") || p.url.startsWith("http://")));
    assert.ok(foto.includes("zz-secreto"), "la foto de prueba trae datos ocultos");
    assert.equal(subidas.length, 1);
    assert.equal((await sharp(subidas[0]).metadata()).exif, undefined);
    assert.ok(!subidas[0].includes("zz-secreto"));
    assert.match(c.fotos[0].ruta, new RegExp(`^cartas/${c.id}/`));
  });

  await regla("con Resend caído la carta espera igual, y «Volver a revisar» trae las fotos", async () => {
    enlaces = ["https://cdn.resend.app/caida"];
    const c = await carta();
    assert.deepEqual([c.estado, c.fotos.length], ["retenido", 0]);
    enlaces = ["https://cdn.resend.app/foto1"];
    await continuarCarta(c.id);
    const f = (await una("SELECT fotos, motivos FROM correo_patrocinador WHERE id = $1", [c.id])) as unknown as { fotos: unknown[]; motivos: string[] };
    assert.equal(f.fotos.length, 1);
    assert.ok(!f.motivos.includes("adjuntos_sin_abrir"));
  });

  await regla("directa: va al patrocinador, sin copia y solo con la foto marcada", async () => {
    enlaces = ["https://cdn.resend.app/foto1", "https://cdn.resend.app/foto2"];
    const c = await carta();
    guardados.set("hay", foto);
    await aprobar(c.id, "directo", [c.fotos[1].id]);
    const f = await como(c.id);
    const [correo] = enviados();
    assert.deepEqual([f.estado, f.destinatario, f.copia, f.fotos.map((x) => x.aprobada)], ["reenviado", "zz-dona@prueba.invalid", null, [false, true]]);
    assert.deepEqual([correo.to, correo.cc, correo.attachments.length, correo.attachments[0].filename], [["zz-dona@prueba.invalid"], undefined, 1, "foto-1.jpg"]);
    assert.ok(!JSON.stringify(correo).includes("zz-becado@"));
    const { cartasEnviadasRecientes, cartasPorRevisar } = await import("../src/server/correos/consultas");
    const enviada = (await cartasEnviadasRecientes("")).find((x) => x.id === c.id);
    assert.deepEqual([enviada?.fotos, enviada?.modo_envio], [1, "directo"]);
    assert.ok(!(await cartasPorRevisar()).some((x) => x.id === c.id));
  });

  await regla("copia: va a la Fundación con el patrocinador en copia, y nunca enseña el correo del becado", async () => {
    const c = await carta(false);
    await aprobar(c.id, "copia");
    const [correo] = enviados();
    const { parametros } = await import("../src/server/parametros/consultas");
    assert.deepEqual([correo.to, correo.cc, correo.attachments], [[(await parametros())["contacto.correo"]], ["zz-dona@prueba.invalid"], undefined]);
    assert.ok(!JSON.stringify(correo).includes("zz-becado@"));
    assert.equal((await como(c.id)).modo_envio, "copia");

    await registrarEstadoEntregaResend({ resendId: "zz-envio", estado: "rebotado" });
    await registrarEstadoEntregaResend({ resendId: "zz-envio", estado: "entregado" });
    assert.equal((await como(c.id)).estado_entrega, "rebotado");
  });

  await regla("una foto que no es de la carta no deja enviarla", async () => {
    enlaces = ["https://cdn.resend.app/foto1"];
    const c = await carta();
    await aprobar(c.id, "directo", [c.fotos[0].id, "00000000-0000-4000-8000-000000000000"]);
    assert.equal((await como(c.id)).estado, "retenido");
    assert.equal(enviados().length, 0);
  });

  await regla("si la foto no se puede leer la carta no sale sin ella, y el reintento manda lo mismo", async () => {
    enlaces = ["https://cdn.resend.app/foto1"];
    const c = await carta();
    await aprobar(c.id, "directo", [c.fotos[0].id]);
    assert.equal(enviados().length, 0);
    guardados.set("hay", foto);
    resend = () => new Response("", { status: 500 });
    await vaciarColaCorreo();
    resend = () => Response.json({ id: "zz-envio" });
    await vaciarColaCorreo();
    const [a, b] = enviados();
    assert.equal(enviados().length, 2);
    assert.deepEqual(a, b);
  });

  await regla("la carta que vuelve desde el propio portal no entra como nueva", async () => {
    assert.equal(await recibirCorreo({ messageId: "zz-propio", remitente: "Portal <portal@prueba.invalid>", asunto: null, texto: "x", html: null, recibidoEn: new Date(), autenticacion: "pass", adjuntos: 0 }), "propio");
  });

  await regla("Elly no envía una carta con fotos sin que alguien las vea", async () => {
    enlaces = ["https://cdn.resend.app/foto1"];
    const c = await carta();
    const { createHash } = await import("node:crypto");
    const todas = herramientasDeComunidad ?? (Object.values(await import("../src/server/ia/herramientas/comunidad")).flat() as NonNullable<typeof herramientasDeComunidad>);
    const r = await todas.find((h) => h.nombre === "enviar_carta")!.ejecutar({ id: quien }, { carta_id: c.id, huella: createHash("md5").update("Thank you.").digest("hex") });
    assert.equal(r.ok, false);
    assert.equal((await como(c.id)).estado, "retenido");
  });
});

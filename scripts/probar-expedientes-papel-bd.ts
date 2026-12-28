// Pasar expedientes en papel (0244), con fichas inventadas y sin IA ni Storage reales: todo se deshace al terminar.
//   npx tsx scripts/probar-expedientes-papel-bd.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { PDFDocument } from "pdf-lib";

import { alPedir, entrar, formulario, red, reglas } from "./dobles-de-acciones";
import { aplicarMigracion, enPrueba } from "./base-en-transaccion";

const { aplicarDictado, dudasDeForma, leidoDePlano, planoDeFormulario, planoDeLeido } = await import("../src/lib/expediente-papel");
const { confirmarBorrador, descartarBorrador, guardarBorrador, guardarTotalDeGrupo, subirExpedienteEnPapel } = await import("../src/server/expedientes/acciones-borradores");
const { actualizarExpediente, eliminarExpediente } = await import("../src/server/expedientes/acciones");
const { avancePorGrupo, borradoresAbiertos, borradorPorId, originalesDeEstudiante } = await import("../src/server/expedientes/borradores");
const { FAMILIA_FIJA } = await import("../src/lib/expedientes");
const { leerCarpetaEnPapel } = await import("../src/server/ia/ocr-expediente");
const { leerBorrador } = await import("../src/server/expedientes/lectura-borrador");

const PERMISOS = ["expedientes.leer", "expedientes.escribir", "expedientes.eliminar"];
const NO = { revisado: false, otraPersona: false };
const SI = { revisado: true, otraPersona: true };

await enPrueba(async (una) => {
  // El grupo 990 es de mentira: el grupo en curso se sube solo dentro de la transacción.
  await una("INSERT INTO parametro_institucional (clave, valor) VALUES ('becas.grupo_actual', '990') ON CONFLICT (clave) DO UPDATE SET valor = '990'");
  await aplicarMigracion(una, "0244_expedientes_en_papel.sql", "expediente_borrador");
  const regla = reglas(una);
  const admin = (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Admin', id FROM rol WHERE nombre = 'admin' RETURNING id")).id as unknown as string;

  entrar(admin, "admin", PERMISOS);
  alPedir((p) => (p.metodo === "GET" ? new Response("papel", { headers: { "content-type": "image/jpeg" } }) : { Key: "x", signedURL: "/x" }));

  const borrador = async (valores: Record<string, string>, dudosos: string[] = [], estado = "por_revisar") => {
    const id = (await una("INSERT INTO expediente_borrador (grupo, situacion, estado, valores, dudosos, creado_por) VALUES (990, 'activo', $1, $2, $3, $4) RETURNING id", [estado, JSON.stringify(valores), dudosos, admin])).id as unknown as string;

    await una("INSERT INTO expediente_original (borrador_id, ruta, nombre, mime, tamano) VALUES ($1, 'expedientes-papel/zz/' || $2, 'ficha.jpg', 'image/jpeg', 5)", [id, id]);

    return id;
  };
  const ficha = (nombre: string, cedula: string, mas: Record<string, string> = {}) => ({ nombre, cedula, estado: "activo", grupo: "990", ...mas });
  const cuantos = async (nombre: string) => Number((await una("SELECT count(*) AS n FROM estudiante WHERE nombre = $1", [nombre])).n);

  await regla("subir guarda las páginas y deja el expediente en la cola, sin crear estudiante", async () => {
    const datos = formulario({ situacion: "activo", grupo: "990", documento: new File(["%PDF-1.4"], "Zz Ficha.pdf", { type: "application/pdf" }) });
    const r = await subirExpedienteEnPapel(datos);

    assert.equal(r.estado, "ok");
    const [fila] = await borradoresAbiertos({ grupo: 990 });

    assert.deepEqual([fila.estado, fila.paginas, fila.situacion], ["por_leer", 1, "activo"]);
    const ruta = (await una("SELECT ruta FROM expediente_original WHERE borrador_id = $1", [fila.id])).ruta as unknown as string;

    assert.ok(!/zz|ficha/i.test(ruta), "la ruta no dice de quién es");
    assert.equal((await subirExpedienteEnPapel(formulario({ grupo: "990" }))).estado, "invalido");
  });

  await regla("sin permiso no se sube, guarda, confirma ni descarta", async () => {
    const id = await borrador(ficha("Zz Sin Permiso", "001-9900001-1"));

    entrar(admin, "docente", []);
    assert.equal((await subirExpedienteEnPapel(formulario({ situacion: "activo" }))).estado, "no_permitido");
    assert.equal((await guardarBorrador(id, 0, formulario({}))).estado, "no_permitido");
    assert.equal((await confirmarBorrador(id, 0, formulario(ficha("Zz Sin Permiso", "001-9900001-1")), SI)).estado, "no_permitido");
    assert.equal(await descartarBorrador(id), "no_permitido");
    assert.equal(await guardarTotalDeGrupo(990, 5), "no_permitido");
    entrar(admin, "admin", PERMISOS);
  });

  await regla("la lectura llena lo vacío, señala lo dudoso y no pisa lo escrito", async () => {
    const id = await borrador({ telefono: "809-555-0000" }, [], "por_leer");
    const leido = leidoDePlano({ nombre: "Zz Leída", cedula: "001-99", telefono: "8095551111", madre_telefono: "8095552222" }, 70);

    assert.equal(await leerBorrador(id, admin, false, async () => ({ estado: "ok", leido: { ...leido, dudosos: ["nombre"] }, sinLeer: 1 })), "leido");
    const b = (await borradorPorId(id))!;

    assert.equal(b.valores.telefono, "809-555-0000");
    assert.equal(b.motivo, "parcial");
    assert.deepEqual([...b.dudosos].sort(), ["cedula", "madre_nombre", "nombre"]);
    assert.equal(await leerBorrador(id, admin, false, async () => assert.fail("no debe volver a leer")), "ocupado");
  });

  await regla("si la IA falla queda para completar a mano, y se puede confirmar", async () => {
    const id = await borrador({}, [], "por_leer");

    assert.equal(await leerBorrador(id, admin, false, async () => { throw new Error("caída de prueba"); }), "sin_leer");
    const b = (await borradorPorId(id))!;

    assert.deepEqual([b.estado, b.motivo], ["por_revisar", "error"]);
    assert.equal((await confirmarBorrador(id, b.version, formulario(ficha("Zz A Mano", "001-9900002-1")), NO)).estado, "ok");
  });

  await regla("una lectura retomada por otro no guarda el resultado viejo", async () => {
    const id = await borrador({}, [], "por_leer");
    const r = await leerBorrador(id, admin, false, async () => {
      await una("UPDATE expediente_borrador SET leyendo_desde = clock_timestamp() + interval '1 second' WHERE id = $1", [id]);

      return { estado: "ok", leido: leidoDePlano({ nombre: "Zz Vieja" }, 50), sinLeer: 0 };
    });

    assert.equal(r, "ocupado");
    assert.deepEqual((await borradorPorId(id))!.valores, {});
  });

  await regla("confirmar crea el expediente con sus páginas; confirmar dos veces no crea otro", async () => {
    const datos = ficha("Zz Confirmada", "00199000031", { madre_nombre: "Zz Madre", madre_telefono: "809-555-0101", alergias: "Ninguna" });
    const id = await borrador(datos);
    const r = await confirmarBorrador(id, 0, formulario(datos), NO);

    assert.equal(r.estado, "ok");
    const estudiante = r.estado === "ok" ? r.estudianteId : "";
    const e = await una("SELECT cedula, estado, grupo FROM estudiante WHERE id = $1", [estudiante]);

    assert.deepEqual(e, { cedula: "001-9900003-1", estado: "activo", grupo: 990 });
    assert.equal((await originalesDeEstudiante(estudiante)).length, 1);
    assert.deepEqual((await borradorPorId(id))!.valores, {});
    assert.equal((await confirmarBorrador(id, 0, formulario(datos), SI)).estado, "cambio");
    assert.equal(await cuantos("Zz Confirmada"), 1);
  });

  await regla("dos papeles con la misma cédula: el segundo avisa y no se crea ni insistiendo", async () => {
    const a = await borrador(ficha("Zz Repetida", "001-9900004-1"));
    const b = await borrador(ficha("Otra Escritura", "00199000041"));

    assert.equal((await confirmarBorrador(a, 0, formulario(ficha("Zz Repetida", "001-9900004-1")), NO)).estado, "ok");
    const r = await confirmarBorrador(b, 0, formulario(ficha("Otra Escritura", "00199000041")), SI);

    assert.equal(r.estado, "repetido");
    assert.equal(r.estado === "repetido" && r.coincidencias.mismaCedula?.nombre, "Zz Repetida");
    assert.equal(await cuantos("Otra Escritura"), 0);
  });

  await regla("mismo nombre y un dígito distinto: pregunta, y un homónimo de verdad sí entra", async () => {
    const a = await borrador(ficha("Zz Homónima Pérez", "001-9900005-1"));
    const b = await borrador(ficha("Zz Homónima Pérez", "001-9900005-2"));
    const datos = () => formulario(ficha("Zz Homónima Pérez", "001-9900005-2"));

    await confirmarBorrador(a, 0, formulario(ficha("Zz Homónima Pérez", "001-9900005-1")), NO);
    const r = await confirmarBorrador(b, 0, datos(), NO);

    assert.equal(r.estado === "repetido" && r.coincidencias.mismaCedula, null);
    assert.equal((await confirmarBorrador(b, 0, datos(), { revisado: false, otraPersona: true })).estado, "ok");
    assert.equal(await cuantos("Zz Homónima Pérez"), 2);
  });

  await regla("lo dudoso exige mirarlo, salvo que se haya corregido", async () => {
    const id = await borrador(ficha("Zz Dudosa", "001-9900006-1"), ["cedula"]);

    assert.equal((await confirmarBorrador(id, 0, formulario(ficha("Zz Dudosa", "001-9900006-1")), NO)).estado, "falta_revisar");
    const g = await guardarBorrador(id, 0, formulario(ficha("Zz Dudosa", "001-9900006-7")));

    assert.deepEqual(g, { estado: "ok", version: 1 });
    assert.deepEqual((await borradorPorId(id))!.dudosos, []);
    assert.equal((await guardarBorrador(id, 0, formulario({}))).estado, "cambio");
    assert.equal((await confirmarBorrador(id, 1, formulario(ficha("Zz Dudosa", "001-9900006-7")), NO)).estado, "ok");
  });

  await regla("completar el expediente de quien ya está cierra el papel y conserva lo que tenía", async () => {
    const { id: estudiante } = (await una("INSERT INTO estudiante (nombre, cedula, tipo, estado, grupo) VALUES ('Zz Existente', '001-9900007-1', 'becado', 'graduado', 990) RETURNING id")) as unknown as { id: string };
    const id = await borrador(ficha("Zz Existente", "001-9900007-1", { alergias: "Polen" }));
    const r = await actualizarExpediente({ estado: "inicial" } as never, formulario({ id: estudiante, borrador_id: id, nombre: "Zz Existente", cedula: "001-9900007-1", estado: "graduado", grupo: "990", alergias: "Polen" }));

    assert.ok(["guardado", "ok"].includes(r.estado), r.estado);
    assert.equal((await borradorPorId(id))!.estado, "confirmado");
    assert.equal((await originalesDeEstudiante(estudiante)).length, 1);
    assert.equal(await cuantos("Zz Existente"), 1);
  });

  await regla("descartar borra las páginas; eliminar un expediente también borra sus originales", async () => {
    const id = await borrador(ficha("Zz Descartada", "001-9900008-1"));

    red.length = 0;
    assert.equal(await descartarBorrador(id), "ok");
    assert.ok(red.some((p) => p.metodo === "DELETE"), "borra del almacén");
    assert.equal(await descartarBorrador(id), "cambio");

    const otro = await borrador(ficha("Zz Eliminada", "001-9900009-1"));
    const r = await confirmarBorrador(otro, 0, formulario(ficha("Zz Eliminada", "001-9900009-1")), NO);

    assert.equal(r.estado, "ok");
    red.length = 0;
    // Al terminar bien redirige a la lista, y Next lo hace lanzando.
    const e = await eliminarExpediente(...([{ estado: "inicial" }, formulario({ id: r.estado === "ok" ? r.estudianteId : "", confirmacion: "Zz Eliminada", nombre: "Zz Eliminada", motivo: "Prueba de borrado" })] as unknown as Parameters<typeof eliminarExpediente>)).catch((error: Error) => error.message);

    assert.equal(await cuantos("Zz Eliminada"), 0, JSON.stringify(e));
    assert.ok(red.some((p) => p.metodo === "DELETE" && (p.url + p.cuerpo).includes("expedientes-papel/")), "borra los originales");
  });

  await regla("el avance cuenta sin inventar cuántos faltan", async () => {
    const id = await borrador(ficha("Zz Avance", "001-9900010-1"));

    await borrador({}, [], "por_leer");
    const grupo = async () => (await avancePorGrupo()).find((g) => g.grupo === 990)!;

    assert.equal((await grupo()).faltan, null);
    assert.equal(await guardarTotalDeGrupo(990, 5), "ok");
    await confirmarBorrador(id, 0, formulario(ficha("Zz Avance", "001-9900010-1")), NO);
    const g = await grupo();

    assert.deepEqual([g.total, g.enPortal, g.delPapel, g.porLeer, g.faltan], [5, 1, 1, 1, 3]);
    assert.equal(await guardarTotalDeGrupo(990, -1), "invalido");
  });

  await regla("ningún campo del formulario se pierde al guardar y seguir luego", async () => {
    const fuente = ["formulario-expediente", "campos-catalogo"].map((f) => readFileSync(`src/components/expedientes/${f}.tsx`, "utf8")).join("");
    // `programa` y `universidad` son el texto antiguo: solo salen sin catálogo y en solo lectura. `motivo_situacion` se pide al
    // cambiar la situación de un expediente que ya existe, y un borrador todavía no lo es.
    const nombres = [...fuente.matchAll(/(?:name|nombre)="([a-z_]+)"/g)].map((m) => m[1]).filter((n) => !["programa", "universidad", "motivo_situacion"].includes(n));
    const familia = FAMILIA_FIJA.flatMap((p) => ["nombre", "edad", "telefono", "profesion"].map((d) => `${p}_${d}`));
    const todos = [...new Set([...nombres, ...familia])];

    assert.ok(todos.length > 55, String(todos.length));
    assert.deepEqual(todos.filter((n) => !planoDeFormulario(formulario({ [n]: "1" }))[n]), []);
  });

  await regla("un PDF largo se lee por tramos: junta, marca lo que se contradice y dice qué no leyó", async () => {
    const pdf = await PDFDocument.create();

    for (let i = 0; i < 10; i++) pdf.addPage();
    const archivo = new File([new Uint8Array(await pdf.save())], "zz.pdf", { type: "application/pdf" });
    const paginas: number[] = [];
    const respuestas = [
      { nombre: "Zz Tramos", telefono: "809-555-0101", historia_de_vida: "Primera parte.", email: "sin arroba", confianza: 90, dudosos: ["nombre", "inventado"], familiares: { madre: { nombre: "Zz Madre" } } },
      null,
      { nombre: "ZZ TRAMOS", telefono: "809-555-0199", historia_de_vida: "Segunda parte.", confianza: 60, familiares: { madre: { telefono: "8095550102" } } },
    ];
    const r = await leerCarpetaEnPapel([archivo], admin, (async (doc: { base64: string }) => {
      const datos = respuestas[paginas.push((await PDFDocument.load(doc.base64)).getPageCount()) - 1];

      return datos ? { estado: "ok", datos, modelo: "prueba" } : { estado: "error" };
    }) as never);

    assert.deepEqual([...paginas].sort(), [2, 4, 4]);
    assert.ok(r.estado === "ok");
    assert.equal(r.sinLeer, 1);
    assert.equal(r.leido.valores.historia_de_vida, "Primera parte.\nSegunda parte.");
    assert.deepEqual(r.leido.familiares.madre, { nombre: "Zz Madre", edad: null, telefono: "8095550102", profesion: null });
    assert.deepEqual([...(r.leido.dudosos ?? [])].sort(), ["email", "nombre", "telefono"]);
    assert.equal(r.leido.confianza, 60);
    assert.equal((await una("SELECT datos_extraidos AS datos FROM extraccion_ocr WHERE creado_por_id = $1 ORDER BY created_at DESC LIMIT 1", [admin])).datos, null);
  });

  await regla("el dictado corrige lo corto y lo dudoso, no una historia ya escrita", async () => {
    const { plano, cambiados } = aplicarDictado({ telefono: "809", historia_de_vida: "Larga" }, { telefono: "809-555-0102", historia_de_vida: "Resumen" }, []);

    assert.deepEqual([plano.telefono, plano.historia_de_vida, cambiados], ["809-555-0102", "Larga", ["telefono"]]);
    assert.deepEqual(planoDeLeido(leidoDePlano({ nombre: "Zz", madre_edad: "40", camas: "2" }, 1)), { nombre: "Zz", madre_edad: "40", camas: "2" });
    assert.deepEqual(dudasDeForma({ cedula: "001-9900001-1", telefono: "809-555-0102" }), []);
  });
});

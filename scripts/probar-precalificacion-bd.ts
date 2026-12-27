// Precalificación y nivel de la entrevista (0246), con estudiantes inventados: todo se deshace al terminar.
//   npx tsx scripts/probar-precalificacion-bd.ts
import assert from "node:assert/strict";

import { alPedir, entrar, formulario, red, reglas } from "./dobles-de-acciones";
import { aplicarMigracion, enPrueba } from "./base-en-transaccion";

const { nombresDeLista, promedioCompleto } = await import("../src/lib/precalificacion");
const { anotarEstudiantes, noAprobarPrecalificacion, revisarPrecalificacion, subirRecord } = await import("../src/server/habitudes/precalificacion-acciones");
const { leerPrecalificacion, listarPrecalificaciones, precalificacionPorId } = await import("../src/server/habitudes/precalificacion");
const { cambiarNivelAction, decidirEntrevistaAction, guardarReclutadoHabitudesAction, responderGuiaAction } = await import("../src/server/habitudes/reclutamiento-acciones");
const { cargarCandidatos } = await import("../src/server/habitudes/reclutamiento-nucleo");
const { proveedorHabitudes } = await import("../src/server/prioridades/providers/habitudes");
const { HERRAMIENTAS } = await import("../src/server/ia/herramientas");

type Fila = Record<string, unknown>;
const PROFESOR = ["expedientes.postular", "habitudes.evidencias.subir", "ia.usar"];
const DIRECTOR = [...PROFESOR, "habitudes.supervisar"];
const grado = (n: number, notas: (number | null)[]) => ({ grado: n, anioInicio: 2024, centro: "Zz Liceo", notas: notas.map((nota, i) => ({ materia: `Materia ${i + 1}`, esModulo: false, nota })) });

await enPrueba(async (una) => {
  await aplicarMigracion(una, "0246_precalificacion_y_nivel.sql", "precalificacion");
  const regla = reglas(una);
  const id = async (sql: string, v: unknown[] = []) => (await una(sql, v)).id as unknown as string;
  const persona = (rol: string) => id("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1, id FROM rol WHERE nombre = $1 RETURNING id", [rol]);
  const ana = await persona("habitudes");
  const beto = await persona("habitudes");
  const dir = await persona("dir_habitudes");
  const liceo = await id("INSERT INTO habitudes_liceo (nombre, activo) VALUES ('Zz Liceo de Ana', true) RETURNING id");
  const ajeno = await id("INSERT INTO habitudes_liceo (nombre, activo) VALUES ('Zz Liceo de Beto', true) RETURNING id");

  await una("INSERT INTO habitudes_liceo_profesor (liceo_id, profesor_id, activo) VALUES ($1, $2, true)", [liceo, ana]);
  await una("INSERT INTO habitudes_liceo_profesor (liceo_id, profesor_id, activo) VALUES ($1, $2, true)", [ajeno, beto]);

  const comoAna = () => entrar(ana, "habitudes", PROFESOR);
  const comoBeto = () => entrar(beto, "habitudes", PROFESOR);
  const comoDir = () => entrar(dir, "dir_habitudes", DIRECTOR);
  const qAna = { usuarioId: ana, esDirector: false };
  const ARCHIVOS = [{ id: "a1", ruta: "precalificacion/zz-a1.jpg", nombre: "record.jpg", mime: "image/jpeg", tamano: 10, leido: false }];
  const crear = (estado = "por_revisar", grados: unknown[] = [], archivos: unknown[] = [], nombre: string | null = "Zz Estudiante Inventado") =>
    id("INSERT INTO precalificacion (profesor_id, liceo_id, nombre, estado, grados, archivos) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb) RETURNING id", [ana, liceo, nombre, estado, JSON.stringify(grados), JSON.stringify(archivos)]);
  const quedan = async (pre: string) => Number((await una("SELECT count(*)::int AS n FROM precalificacion WHERE id = $1", [pre])).n);
  const cambios = (grados: unknown, nombre = "Zz Estudiante Inventado") => ({ nombre, grado: "5to", seccion: "A", grados });
  const ficha = (pre: string, extra: Record<string, string> = {}) =>
    formulario({
      precalificacion_id: pre, liceo_id: ajeno, nombre: "Zz Estudiante Inventado", fecha_nacimiento: "2009-05-10", telefono: "809-555-0101", historia_de_vida: "Zz", con_quien_vive: "Abuela",
      contacto_emergencia_nombre: "Zz Abuela", contacto_emergencia_telefono: "809-555-0102", ingreso_padres: "10_20", ...extra,
    });
  const entrevistar = (pre: string, extra = {}) => guardarReclutadoHabitudesAction({ estado: "inicial" }, ficha(pre, extra));

  await regla("la lista pegada se limpia y un promedio a medias no se da", async () => {
    assert.deepEqual(nombresDeLista("1. Zz Uno\n2) Zz  Dos\n\n- Zz Tres\nZz Uno"), ["Zz Uno", "Zz Dos", "Zz Tres"]);
    assert.equal(promedioCompleto([grado(4, [90, 80])]), 85);
    assert.equal(promedioCompleto([grado(4, [90, null])]), null);
  });

  await regla("el profesor anota solo en sus liceos y repetir la lista no duplica", async () => {
    comoAna();
    assert.equal((await anotarEstudiantes(formulario({ liceo_id: ajeno, nombres: "Zz Uno" }))).estado, "no_permitido");
    assert.deepEqual(await anotarEstudiantes(formulario({ liceo_id: liceo, nombres: "Zz Uno\nZz Dos" })), { estado: "ok", cuantos: 2, repetidos: 0 });
    assert.deepEqual(await anotarEstudiantes(formulario({ liceo_id: liceo, nombres: "zz uno\nZz Tres" })), { estado: "ok", cuantos: 1, repetidos: 1 });
  });

  await regla("subir un récord: el tipo sale de los bytes, y va a la cola de su liceo", async () => {
    comoAna();
    assert.equal((await subirRecord(formulario({ liceo_id: liceo, fotos: new File(["no soy una foto"], "x.jpg", { type: "image/jpeg" }) }))).estado, "tipo_no_admitido");
    const foto = new File([new Uint8Array([0xff, 0xd8, 0xff, 1, 2])], "record.jpg", { type: "image/jpeg" });

    assert.equal((await subirRecord(formulario({ liceo_id: ajeno, fotos: foto }))).estado, "no_permitido");
    const r = await subirRecord(formulario({ liceo_id: liceo, fotos: foto }));

    assert.equal(r.estado, "ok");
    const fila = await una("SELECT estado, archivos FROM precalificacion WHERE id = $1", ["id" in r ? r.id : ""]) as Fila;

    assert.equal(fila.estado, "por_leer");
    assert.doesNotMatch(JSON.stringify(fila.archivos), /Zz/);
  });

  await regla("la lectura llena lo vacío, no pisa el nombre escrito y avisa si es otro", async () => {
    const leer = async () => ({ estado: "ok" as const, estudiante: "Otra Persona Distinta", grados: [grado(5, [95, 91])] });
    const con = await crear("por_leer", [grado(4, [88])], ARCHIVOS);

    alPedir(() => new Response("x"));
    assert.equal(await leerPrecalificacion({ usuarioId: beto, esDirector: false }, con, false, leer), "ocupado");
    assert.equal(await leerPrecalificacion(qAna, con, false, leer), "leido");
    const p = (await precalificacionPorId(qAna, con))!;

    assert.deepEqual([p.nombre, p.motivo, p.estado, p.grados.length, p.archivos[0].leido], ["Zz Estudiante Inventado", "nombre_distinto", "por_revisar", 2, true]);
    assert.equal(await leerPrecalificacion(qAna, con, false, leer), "ocupado", "no se lee ni se paga dos veces");
    const sin = await crear("por_leer", [], ARCHIVOS, null);

    await leerPrecalificacion(qAna, sin, false, leer);
    assert.equal((await precalificacionPorId(qAna, sin))!.nombre, "Otra Persona Distinta");
    alPedir(() => ({}));
  });

  await regla("el récord de una tanda se junta con el nombre anotado; con dos iguales no se toca ninguno", async () => {
    const lectura = (estudiante: string) => async () => ({ estado: "ok" as const, estudiante, grados: [grado(5, [95])] });
    const lista = await crear("por_revisar", [], [], "Zz José Peña");
    const record = await crear("por_leer", [], ARCHIVOS, null);

    await una("UPDATE precalificacion SET seccion = 'B' WHERE id = $1", [lista]);
    alPedir(() => new Response("x"));
    await leerPrecalificacion(qAna, record, false, lectura("PENA JOSE ZZ"));
    assert.deepEqual([await quedan(lista), await quedan(record)], [0, 1]);
    assert.equal((await precalificacionPorId(qAna, record))!.seccion, "B");

    const [h1, h2] = [await crear("por_revisar", [], [], "Zz Homonimo"), await crear("por_revisar", [], [], "Zz Homonimo")];
    const suyo = await crear("por_leer", [], ARCHIVOS, null);

    await leerPrecalificacion(qAna, suyo, false, lectura("Zz Homonimo"));
    assert.deepEqual([await quedan(h1), await quedan(h2)], [1, 1]);

    const aMano = await crear("por_revisar", [], [], "Zz A Mano");
    const sinLeer = await crear("por_revisar", [], ARCHIVOS, null);

    comoAna();
    assert.equal((await revisarPrecalificacion(sinLeer, 0, cambios([grado(5, [95])], "zz a mano"))).estado, "ok");
    assert.equal(await quedan(aMano), 0);
    const otro = await crear("por_revisar", [], [], "Zz A Mano");

    assert.equal((await revisarPrecalificacion(sinLeer, 1, cambios([grado(5, [95])], "zz a mano"))).estado, "ok");
    assert.equal(await quedan(otro), 1, "guardar otra vez no se lleva a un homónimo anotado después");
    alPedir(() => ({}));
  });

  await regla("sin saldo de IA queda por revisar a mano y se puede volver a intentar", async () => {
    const pre = await crear("por_leer", [], ARCHIVOS);

    alPedir(() => new Response("x"));
    assert.equal(await leerPrecalificacion(qAna, pre, false, async () => ({ estado: "sin_clave" })), "sin_leer");
    assert.equal((await precalificacionPorId(qAna, pre))!.motivo, "sin_clave");
    assert.equal(await leerPrecalificacion(qAna, pre, true, async () => ({ estado: "ok", estudiante: null, grados: [grado(5, [90])] })), "leido");
    alPedir(() => ({}));
  });

  await regla("cada profesor ve lo suyo; el director, todo", async () => {
    const pre = await crear();
    const ve = async (usuarioId: string, esDirector: boolean) => (await listarPrecalificaciones({ usuarioId, esDirector })).some((p) => p.id === pre);

    assert.deepEqual([await ve(ana, false), await ve(beto, false), await ve(dir, true)], [true, false, true]);
    comoBeto();
    assert.equal((await revisarPrecalificacion(pre, 0, cambios([grado(5, [90])]), true)).estado, "no_permitido");
    assert.equal((await noAprobarPrecalificacion(pre)).estado, "no_encontrado");
    assert.equal(await quedan(pre), 1);
  });

  await regla("aprobar pide nombre y récord completo; una versión vieja no pisa la nueva", async () => {
    const pre = await crear();

    comoAna();
    assert.equal((await revisarPrecalificacion(pre, 0, cambios([], ""), true)).estado, "sin_nombre");
    assert.equal((await revisarPrecalificacion(pre, 0, cambios([]), true)).estado, "sin_grados");
    assert.equal((await revisarPrecalificacion(pre, 0, cambios([grado(5, [90, null])]), true)).estado, "nota_invalida");
    assert.deepEqual(await revisarPrecalificacion(pre, 0, cambios([grado(5, [90, null])])), { estado: "ok", version: 1 });
    assert.equal((await revisarPrecalificacion(pre, 0, cambios([grado(5, [70])]))).estado, "cambio");
    assert.deepEqual(await revisarPrecalificacion(pre, 1, cambios([grado(5, [70])]), true), { estado: "ok", version: 2 });
    assert.equal((await precalificacionPorId(qAna, pre))!.estado, "aprobado", "por debajo del mínimo decide la persona");
  });

  await regla("no aprobar borra archivos y fila; si Storage falla, no dice que borró", async () => {
    const pre = await crear("por_revisar", [grado(5, [60])], ARCHIVOS);

    comoAna();
    alPedir((p) => (p.metodo === "DELETE" ? new Response("{}", { status: 500 }) : {}));
    assert.equal((await noAprobarPrecalificacion(pre)).estado, "archivos");
    assert.equal(await quedan(pre), 1);
    alPedir((p) => (p.metodo === "DELETE" ? new Response('{"statusCode":"404","error":"not_found"}', { status: 400 }) : {}));
    assert.equal((await noAprobarPrecalificacion(pre)).estado, "ok", "un archivo que ya no estaba cuenta como borrado");
    assert.equal(await quedan(pre), 0);
    assert.ok(red.some((p) => p.metodo === "DELETE" && p.url.includes("zz-a1.jpg")));
    const huella = await una("SELECT datos::text AS datos FROM audit_log WHERE entidad_id::text = $1 AND accion = 'precalificacion.no_aprobada'", [pre]) as Fila | undefined;

    assert.ok(huella, "queda constancia");
    assert.doesNotMatch(String(huella.datos), /Inventado|60/);
    alPedir(() => ({}));
  });

  await regla("sin precalificación aprobada no hay ficha ni entrevista con Elly", async () => {
    comoAna();
    const sinAprobar = await crear();

    assert.equal((await entrevistar("")).estado, "sin_precalificacion");
    assert.equal((await entrevistar(sinAprobar)).estado, "sin_precalificacion");
    assert.equal((await responderGuiaAction(null, [])).estado, "no_permitido");
    assert.equal((await responderGuiaAction(null, [], sinAprobar)).estado, "no_permitido");
    const aprobada = await crear("aprobado", [grado(5, [95])]);

    assert.equal((await responderGuiaAction(null, [], aprobada)).estado, "vacia", "aprobada, sí deja seguir");
    comoBeto();
    assert.equal((await entrevistar(aprobada)).estado, "sin_precalificacion");
  });

  await regla("la entrevista se lleva notas y archivos una sola vez, aunque la guarde el director", async () => {
    const pre = await crear("aprobado", [grado(4, [90, 92]), grado(5, [94])], ARCHIVOS);

    comoDir();
    const r = await entrevistar(pre);

    assert.equal(r.estado, "ok");
    const e = await una("SELECT estado::text, liceo_id, reclutado_por, promedio_secundaria::float8 AS p FROM estudiante WHERE id = $1", [r.id]) as Fila;

    assert.deepEqual(e, { estado: "entrevistado", liceo_id: liceo, reclutado_por: ana, p: 92 });
    assert.deepEqual(await una("SELECT ruta, pendiente, tipo FROM archivo_academico WHERE estudiante_id = $1", [r.id]), { ruta: ARCHIVOS[0].ruta, pendiente: false, tipo: "record_notas" });
    assert.equal(Number((await una("SELECT count(*)::int AS n FROM record_liceo_nota n JOIN record_liceo_grado g ON g.id = n.grado_id JOIN record_liceo r ON r.id = g.record_id WHERE r.estudiante_id = $1", [r.id])).n), 3);
    assert.equal(await quedan(pre), 0);
    assert.equal((await entrevistar(pre)).estado, "sin_precalificacion", "el segundo guardado no crea otra ficha");
    const [c] = await cargarCandidatos({ usuarioId: ana, nombre: "Zz", esDirector: false }, r.id);

    assert.deepEqual([c.ficha.ingreso_padres, c.promedio_liceo], ["10_20", 92]);
    assert.equal((await entrevistar(await crear("aprobado", [grado(5, [95])]), { ingreso_padres: "25000" })).estado, "invalido");
  });

  await regla("aprobar la entrevista exige nivel y motivo, y no se filtra a la lista, al camino ni al aviso", async () => {
    comoAna();
    const est = (await entrevistar(await crear("aprobado", [grado(5, [95])]))).id!;

    assert.equal((await decidirEntrevistaAction(est, "aprobar")).estado, "nivel_requerido");
    assert.equal((await decidirEntrevistaAction(est, "aprobar", null, "", { nivel: "B4", motivo: "x" })).estado, "nivel_requerido");
    assert.equal((await decidirEntrevistaAction(est, "aprobar", null, "", { nivel: "B2", motivo: " " })).estado, "nivel_requerido");
    assert.equal((await decidirEntrevistaAction(est, "aprobar", null, "", { nivel: "B2", motivo: "ZzMotivoReservado" })).estado, "ok");
    assert.deepEqual(await una("SELECT nivel, nivel_motivo, nivel_por, ingreso_padres FROM perfil_socioeconomico WHERE estudiante_id = $1", [est]), { nivel: "B2", nivel_motivo: "ZzMotivoReservado", nivel_por: ana, ingreso_padres: "10_20" });
    const fuera = await una(
      `SELECT (SELECT string_agg(e::text, '') FROM estudiante e WHERE id = $1) || coalesce((SELECT string_agg(x::text, '') FROM estudiante_etapa x WHERE estudiante_id = $1), '') || coalesce((SELECT string_agg(datos::text, '') FROM audit_log WHERE entidad_id::text = $1::text), '')
              || coalesce((SELECT string_agg(n::text, '') FROM notificacion n WHERE n.enlace LIKE '%' || $1::text), '') AS todo`,
      [est],
    ) as Fila;

    assert.doesNotMatch(String(fuera.todo), /ZzMotivoReservado|"nivel"/);
    assert.doesNotMatch(JSON.stringify(await cargarCandidatos({ usuarioId: ana, nombre: "Zz", esDirector: false }, est)), /ZzMotivoReservado/);

    assert.equal((await cambiarNivelAction(est, "B1", "otro")).estado, "ok");
    comoBeto();
    assert.equal((await cambiarNivelAction(est, "B3", "ajeno")).estado, "no_encontrado");
    assert.equal((await una("SELECT nivel FROM perfil_socioeconomico WHERE estudiante_id = $1", [est])).nivel, "B1");
  });

  await regla("no calificar no pide nivel, y una ficha anterior se sigue editando igual", async () => {
    comoAna();
    const est = (await entrevistar(await crear("aprobado", [grado(5, [95])]))).id!;

    assert.equal((await decidirEntrevistaAction(est, "descalificar", "condicion_vida", "nota")).estado, "ok");
    const vieja = await id("INSERT INTO estudiante (nombre, estado, reclutado_por, liceo_id) VALUES ('Zz Ficha Vieja', 'reclutado', $1, $2) RETURNING id", [ana, liceo]);

    assert.equal((await guardarReclutadoHabitudesAction({ estado: "inicial" }, formulario({ id: vieja, liceo_id: liceo, nombre: "Zz Ficha Corregida" }))).estado, "ok");
  });

  await regla("Inicio cuenta sin nombres y Elly enseña solo lo que esa persona ve", async () => {
    await crear("aprobado", [grado(5, [95])]);
    await crear("por_revisar", [], ARCHIVOS);
    await crear();
    const items = (await proveedorHabitudes.getItems({ usuario: { id: ana, rol: "habitudes" }, userId: ana, rol: "habitudes", hoy: "2026-12-27" } as never)).filter((i) => i.tipo === "precalificacion_pendiente");

    assert.deepEqual(items.map((i) => i.titulo).sort(), ["Entrevistar a 1 estudiante precalificado", "Revisar 1 récord de notas"]);
    const h = HERRAMIENTAS.find((x) => x.nombre === "ver_precalificacion")!;
    const ver = async (u: string) => (await h.ejecutar({ id: u, nombre: "Zz", rol: "habitudes", permisosRol: PROFESOR } as never, {}, { agente: "prueba" })).texto;

    assert.match(await ver(ana), /Zz Estudiante Inventado/);
    assert.match(await ver(beto), /No hay estudiantes/);
  });
});

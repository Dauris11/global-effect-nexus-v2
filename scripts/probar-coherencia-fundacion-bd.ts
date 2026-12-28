// Cuatro reglas que se contradecían (27 dic 2026): 360 es de la Fundación, la Academia conserva sus fechas, el liceo y el
// profesor son uno solo, y quien sale pierde patrocinio, cupo de 360 y listas. En una transacción que se deshace.
// Uso: npx tsx --env-file=.env.local scripts/probar-coherencia-fundacion-bd.ts
import assert from "node:assert/strict";

import { entrar, formulario, reglas } from "./dobles-de-acciones";
import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const regla = reglas(una);
  const { consultar } = await import("../src/lib/db");
  const { diaEnRD } = await import("../src/lib/fechas");
  const { becadosBajoMinimo360, cumplimiento360 } = await import("../src/server/global360/minimo");
  const { eleccionesDeLaVentana } = await import("../src/server/global360/prematricula-admin");
  const { recordatoriosDeAhora } = await import("../src/server/push/recordatorios");
  const { quitarseDeMateria } = await import("../src/server/estudiantes/acciones-matricula");
  const { retirarPrematricula } = await import("../src/server/global360/acciones");
  const expedientes = await import("../src/server/expedientes/acciones");
  const { obtenerExpediente } = await import("../src/server/expedientes/consultas");
  const { seguimientoDelEstudiante } = await import("../src/server/expedientes/seguimiento");
  const { listaDeReunion } = await import("../src/server/bienestar/reunion-mensual");
  const { becadosConPatrocinio } = await import("../src/server/patrocinadores/consultas");
  const { loQuePierdeAlSalir } = await import("../src/server/expedientes/salida-acciones");

  const id = async (sql: string, v: unknown[] = []) => String((await una(sql, v)).id);
  const mas = (n: number) => diaEnRD(new Date(Date.now() + n * 86_400_000));
  const inicial = { estado: "inicial" } as never;
  const persona = (rol: string, nombre = `Zz ${rol}`) => id("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', $2, id FROM rol WHERE nombre = $1 RETURNING id", [rol, nombre]);
  const admin = await persona("admin");
  const TODO = ["expedientes.leer", "expedientes.escribir", "patrocinadores.leer", "patrocinadores.escribir"];
  const comoAdmin = (permisos = TODO) => entrar(admin, "admin", permisos);
  const avisos = async (estudiante: string) =>
    (await consultar<{ n: number }>("SELECT count(*)::int AS n FROM notificacion WHERE usuario_id = $1 AND enlace LIKE '%' || $2 || '%' AND titulo LIKE 'Patrocinio cerrado%'", [admin, estudiante]))[0].n;

  // ── 1 · Global Effect 360 ───────────────────────────────────────────────
  await una("UPDATE ventana_prematricula SET activa = false");
  await una("UPDATE materia_360 SET activa = false");
  const [c1, c2] = [await id("INSERT INTO materia_360 (nombre, activa) VALUES ('Zz Excel', true) RETURNING id"), await id("INSERT INTO materia_360 (nombre, activa) VALUES ('Zz Fe', true) RETURNING id")];
  const periodo = await id("INSERT INTO periodo (nombre, fecha_inicio, fecha_fin, estado) VALUES ('Zz periodo', $1, $2, 'planificado') RETURNING id", [mas(-10), mas(60)]);
  const abrir = (ronda: number) => una("INSERT INTO ventana_prematricula (periodo_id, ronda, abre, cierra, activa) VALUES ($1, $2, now() - interval '1 day', now() + interval '20 hours', true)", [periodo, ronda]);
  const ana = await becadoDePrueba(una, "Zz Ana");
  await una("UPDATE estudiante SET universidad = 'UCATECI' WHERE id = $1", [ana.estudiante]);
  const deCarrera: string[] = [];
  for (const n of ["Zz Cálculo", "Zz Física"]) {
    const m = await id("INSERT INTO materia (nombre, periodo_id, estado) VALUES ($1, $2, 'activa') RETURNING id", [n, periodo]);
    await una("INSERT INTO inscripcion (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'activa')", [ana.estudiante, m, periodo]);
    deCarrera.push(m);
  }
  const toma = (clase: string, ronda: number, estado = "prematriculada") =>
    una("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, ronda, estado) VALUES ($1, $2, $3, $4, $5)", [ana.estudiante, clase, periodo, ronda, estado]);
  const falta = async () => (await becadosBajoMinimo360(periodo)).find((b) => b.id === ana.estudiante);
  const recordada = async () => (await recordatoriosDeAhora(10 * 60)).some((r) => r.usuario_id === ana.usuario && /tu clase de Global Effect 360 de Zz/.test(r.mensaje));

  await regla("1 · dos materias de la carrera no cumplen el mínimo de 360, y se le recuerda", async () => {
    await abrir(1);
    const c = await cumplimiento360(ana.estudiante, true);
    assert.deepEqual([c.periodoNombre, c.tomadas, c.minimo, c.cumplido], ["Zz periodo", 0, 2, false]);
    assert.equal((await falta())?.tomadas, 0);
    assert.ok(await recordada(), "sale el recordatorio");
    await toma(c1, 1);
    assert.ok(!(await recordada()), "con su clase de la tanda ya no");
  });
  await regla("1 · puede soltar una materia de la carrera sin que 360 lo impida", async () => {
    await abrir(1);
    entrar(ana.usuario, "estudiante");
    assert.equal((await quitarseDeMateria(inicial, formulario({ materia: deCarrera[0], materiaId: deCarrera[0], materia_id: deCarrera[0] }))).estado, "ok");
  });
  await regla("1 · con la carrera llena, tampoco puede soltar 360 una vez empezado el período", async () => {
    await abrir(1);
    await toma(c1, 1);
    entrar(ana.usuario, "estudiante");
    assert.equal((await retirarPrematricula(inicial, formulario({ materia: c1, materiaId: c1, materia_id: c1 }))).estado, "minimo_clases");
  });
  await regla("1 · eligió la tanda 1: en la ventana de la tanda 2 sigue faltando", async () => {
    await toma(c1, 1);
    const eligio = async (ronda: 1 | 2) => (await eleccionesDeLaVentana({ periodo_id: periodo, ronda })).find((e) => e.id === ana.estudiante)?.eligio;
    assert.deepEqual([await eligio(1), await eligio(2)], [true, false]);
    await abrir(2);
    assert.ok(await recordada());
  });
  await regla("1 · quien aprobó todo el programa no sale ni se le recuerda; con una por tomar se le pide una", async () => {
    const viejo = await id("INSERT INTO periodo (nombre, fecha_inicio, fecha_fin, estado) VALUES ('Zz viejo', '2020-01-01', '2020-04-01', 'cerrado') RETURNING id");
    const aprobo = (c: string, ronda: number) => una("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, ronda, estado) VALUES ($1, $2, $3, $4, 'aprobada')", [ana.estudiante, c, viejo, ronda]);
    await abrir(1);
    await aprobo(c1, 1);
    assert.equal((await falta())?.minimo, 1);
    await aprobo(c2, 2);
    assert.equal(await falta(), undefined);
    assert.equal((await cumplimiento360(ana.estudiante, true)).aplica, false);
    assert.ok(!(await recordada()));
  });

  // ── 2 · Academia de Liderazgo ───────────────────────────────────────────
  const uni = await una("SELECT p.id AS pensum, c.id AS carrera, c.universidad_id AS uni FROM pensum p JOIN carrera c ON c.id = p.carrera_id LIMIT 1") as unknown as { pensum: string; carrera: string; uni: string };
  await regla("2 · al activarlo, sus meses de Academia y su falta a la reunión siguen a la vista, sin falta de servicio", async () => {
    comoAdmin();
    const e = await id("INSERT INTO estudiante (nombre, tipo, estado, fecha_ingreso) VALUES ('Zz Academia', 'becado', 'academia_liderazgo', $1) RETURNING id", [mas(-150)]);
    const r = await expedientes.activarDesdeAcademiaAction(inicial, formulario({ estudiante: e, decision: "aprobar", universidad_id: uni.uni, carrera_id: uni.carrera, pensum_id: uni.pensum, matricula: "ZZ-1", fecha_ingreso: mas(0) }));
    assert.equal(r.estado, "ok");
    const f = (await obtenerExpediente(e))!;
    assert.deepEqual([f.fecha_ingreso, f.fecha_academia], [mas(0), mas(-150)]);
    const meses = (await seguimientoDelEstudiante(e)).meses;
    const deAntes = meses.filter((m) => m.mes < mas(0).slice(0, 7));
    assert.ok(deAntes.length >= 4, `meses de Academia a la vista: ${deAntes.length}`);
    assert.ok(deAntes.every((m) => !m.servicioAplica), "en la Academia no se pide servicio");
    assert.equal(meses[0].servicioAplica, true, "de activo sí");
    assert.ok((await listaDeReunion(mas(-60).slice(0, 7))).some((x) => x.id === e), "sigue en la lista de esa reunión");
  });

  await regla("2 · el servicio se perdona en la Academia, y solo a quien estaba en ella", async () => {
    const { condicionEnLaFundacion } = await import("../src/server/estudiantes/portal");
    const mes = mas(0).slice(0, 7);
    const otra = await id("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz Otra', 'becado', 'academia_liderazgo') RETURNING id");
    await una("INSERT INTO registro_servicio (estudiante_id, mes, hizo_servicio) VALUES ($1, $3, false), ($2, $3, false)", [ana.estudiante, otra, mes]);
    await una("INSERT INTO estudiante_etapa (estudiante_id, estado_nuevo, fecha_efectiva) VALUES ($1, 'academia_liderazgo', $2)", [otra, mas(0)]);
    const excusado = async (e: string) => (await condicionEnLaFundacion(e)).find((c) => c.mes === mes)?.servicio_excusado;
    assert.deepEqual([await excusado(ana.estudiante), await excusado(otra)], [false, true]);
    // El reporte cuenta el mismo mes como exigido a la activa y no a quien estaba en la Academia.
    const { clasesYServiciosPorEstudiante } = await import("../src/server/reportes/becas");
    const filas = await clasesYServiciosPorEstudiante({ desde: `${mes}-01`, hasta: mas(1) } as never);
    assert.deepEqual([ana.estudiante, otra].map((e) => filas.find((f) => f.id === e)?.mesesServicio), [1, 0]);
  });
  await regla("2 · activado con una fecha anterior a su ficha, cuenta como activo desde esa fecha", async () => {
    comoAdmin();
    const { sqlEstadoEnFecha } = await import("../src/server/expedientes/estado-en-fecha");
    const activar = (e: string, matricula: string) =>
      expedientes.activarDesdeAcademiaAction(inicial, formulario({ estudiante: e, decision: "aprobar", universidad_id: uni.uni, carrera_id: uni.carrera, pensum_id: uni.pensum, matricula, fecha_ingreso: mas(-17) }));
    const hoyEs = async (e: string) => (await una(`SELECT ${sqlEstadoEnFecha("$1::uuid", "$2::date")} AS s`, [e, mas(0)])).s;
    const sinFecha = await id("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz Sin fecha', 'becado', 'academia_liderazgo') RETURNING id");
    assert.equal((await activar(sinFecha, "ZZ-2")).estado, "ok");
    assert.equal(await hoyEs(sinFecha), "activo");
    const fechada = await id("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz Fechada', 'becado', 'academia_liderazgo') RETURNING id");
    await una("INSERT INTO estudiante_etapa (estudiante_id, estado_nuevo, fecha_efectiva) VALUES ($1, 'academia_liderazgo', $2)", [fechada, mas(-3)]);
    assert.equal((await activar(fechada, "ZZ-3")).estado, "ok");
    assert.equal(await hoyEs(fechada), "activo");
  });

  // ── 3 · Liceo y profesor ────────────────────────────────────────────────
  const [l1, l2] = [await id("INSERT INTO habitudes_liceo (nombre, activo) VALUES ('Zz Liceo Uno', true) RETURNING id"), await id("INSERT INTO habitudes_liceo (nombre, activo) VALUES ('Zz Liceo Dos', true) RETURNING id")];
  const profe = await persona("habitudes", "Zz Profe");
  const ficha = () =>
    id("INSERT INTO estudiante (nombre, tipo, estado, liceo_id, centro_educativo, facilitador_habitudes) VALUES ('Zz Ficha', 'becado', 'postulado', $1, 'Otro centro', 'Alguien') RETURNING id", [l1]);
  const guardar = (e: string, campos: Record<string, string>) => expedientes.actualizarExpediente(inicial, formulario({ id: e, estudiante: e, nombre: "Zz Ficha", estado: "postulado", centro_educativo: "Otro centro", facilitador_habitudes: "Alguien", ...campos }));
  const leer = (e: string) => una("SELECT liceo_id, centro_educativo, reclutado_por, facilitador_habitudes FROM estudiante WHERE id = $1", [e]) as Promise<Record<string, unknown>>;

  await regla("3 · guardar otra cosa no toca el texto a mano, ni aunque el campo no llegue", async () => {
    comoAdmin();
    const e = await ficha();
    assert.equal((await guardar(e, { liceo_id: l1 })).estado, "ok");
    assert.deepEqual(await leer(e), { liceo_id: l1, centro_educativo: "Otro centro", reclutado_por: null, facilitador_habitudes: "Alguien" });
    assert.equal((await expedientes.actualizarExpediente(inicial, formulario({ id: e, estudiante: e, nombre: "Zz Ficha", estado: "postulado" }))).estado, "ok");
    assert.equal((await leer(e)).centro_educativo, "Otro centro");
  });
  await regla("3 · elegir otro liceo y profesor deja un solo dato, también en la lista de Habitudes", async () => {
    comoAdmin();
    const e = await ficha();
    await una("INSERT INTO habitudes_liceo_estudiante (liceo_id, estudiante_id, activo) VALUES ($1, $3, true), ($2, $3, false)", [l1, l2, e]);
    assert.equal((await guardar(e, { liceo_id: l2, reclutado_por: profe })).estado, "ok");
    assert.deepEqual(await leer(e), { liceo_id: l2, centro_educativo: "Zz Liceo Dos", reclutado_por: profe, facilitador_habitudes: "Zz Profe" });
    assert.equal((await una("SELECT string_agg(liceo_id::text, ',') AS l FROM habitudes_liceo_estudiante WHERE estudiante_id = $1 AND activo", [e])).l, l2);
  });
  await regla("3 · confirmar el de la lista resuelve la diferencia; uno que no es profesor se rechaza", async () => {
    comoAdmin();
    const e = await ficha();
    assert.equal((await guardar(e, { liceo_id: l1, confirmar_liceo: "1" })).estado, "ok");
    assert.equal((await leer(e)).centro_educativo, "Zz Liceo Uno");
    assert.equal((await guardar(e, { reclutado_por: ana.usuario })).estado, "origen_invalido");
    assert.equal((await leer(e)).reclutado_por, null);
  });

  // ── 4 · Patrocinio al salir ─────────────────────────────────────────────
  const patrocinado = async () => {
    const { estudiante } = await becadoDePrueba(una, "Zz Patrocinado");
    const p = await id("INSERT INTO patrocinador (nombre, tipo, estado) VALUES ('Zz Patro', 'otro', 'activo') RETURNING id");
    await una("INSERT INTO asignacion_beca (estudiante_id, patrocinador_id, monto, fecha_inicio, estado) VALUES ($1, $2, 1, $3, 'activo')", [estudiante, p, mas(-30)]);
    await una("UPDATE estudiante SET patrocinador_id = $2 WHERE id = $1", [estudiante, p]);
    return estudiante;
  };
  const beca = (e: string) => una("SELECT a.estado::text AS estado, a.fecha_fin::text AS fin, e.patrocinador_id FROM asignacion_beca a JOIN estudiante e ON e.id = a.estudiante_id WHERE e.id = $1", [e]) as Promise<Record<string, unknown>>;
  const salir = (e: string, extra: Record<string, string> = {}) => expedientes.cambiarSituacionExpediente(inicial, formulario({ estudiante: e, nuevo_estado: "graduado", motivo: "Zz", ...extra }));

  const enClase = async (e: string, clase: string, ronda: number, estado: string, nota: number | null = null) =>
    id("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, ronda, estado, nota) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id", [e, clase, periodo, ronda, estado, nota]);
  const clases = async (e: string) => (await consultar<{ s: string }>("SELECT estado || ':' || coalesce(nota::int::text, '-') AS s FROM inscripcion_360 WHERE estudiante_id = $1 ORDER BY ronda", [e])).map((f) => f.s);

  await regla("4 · al salir se cierra el patrocinio, se liberan sus clases abiertas y se avisa una vez, solo a Administración", async () => {
    comoAdmin(["expedientes.leer", "expedientes.escribir"]);
    const e = await patrocinado();
    await enClase(e, c1, 1, "aprobada", 90);
    await enClase(e, c2, 2, "cursando");
    await una("INSERT INTO inscripcion (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'activa')", [e, deCarrera[0], periodo]);
    const total = async () => (await consultar<{ n: number }>("SELECT count(*)::int AS n FROM notificacion n JOIN usuario u ON u.id = n.usuario_id JOIN rol r ON r.id = u.rol_id WHERE r.nombre NOT IN ('admin', 'owner')", []))[0].n;
    const antes = await total();
    assert.deepEqual(await loQuePierdeAlSalir(e, "graduado"), { patrocinador: "Zz Patro", clases: 2, decide: false });
    assert.equal((await salir(e, { fecha: mas(-60) })).estado, "ok");
    assert.deepEqual(await beca(e), { estado: "finalizado", fin: mas(-30), patrocinador_id: null });
    assert.deepEqual(await clases(e), ["aprobada:90", "retirada:-"]);
    assert.equal((await una("SELECT estado FROM inscripcion WHERE estudiante_id = $1", [e])).estado, "retirada");
    assert.equal(await avisos(e), 1);
    assert.equal(await total(), antes, "nadie fuera de Administración");
    assert.equal((await becadosConPatrocinio("Zz Patrocinado")).some((b) => b.estudiante_id === e), false);
  });
  await regla("4 · igual desde el formulario y al no aprobar la Academia; volver a guardar a quien ya salió no toca nada", async () => {
    comoAdmin();
    const e = await patrocinado();
    await enClase(e, c1, 1, "prematriculada");
    assert.equal((await guardar(e, { nombre: "Zz Patrocinado", estado: "inactivo", motivo_situacion: "Zz" })).estado, "ok");
    assert.deepEqual([(await beca(e)).estado, await clases(e), await avisos(e)], ["finalizado", ["retirada:-"], 1]);
    const a = await patrocinado();
    await una("UPDATE estudiante SET estado = 'academia_liderazgo' WHERE id = $1", [a]);
    assert.equal((await expedientes.activarDesdeAcademiaAction(inicial, formulario({ estudiante: a, decision: "rechazar", motivo: "Zz" }))).estado, "ok");
    assert.deepEqual([(await beca(a)).estado, await avisos(a)], ["finalizado", 1]);
    const viejo = await patrocinado();
    await una("UPDATE estudiante SET estado = 'retirado' WHERE id = $1", [viejo]);
    assert.equal((await guardar(viejo, { nombre: "Zz Patrocinado", estado: "retirado" })).estado, "ok");
    assert.equal((await guardar(viejo, { nombre: "Zz Patrocinado", estado: "inactivo", motivo_situacion: "Zz" })).estado, "ok");
    assert.deepEqual([(await beca(viejo)).estado, await avisos(viejo)], ["activo", 0]);
  });
  await regla("4 · a quien salió no se le asigna otra beca", async () => {
    comoAdmin();
    const { asignarBeca } = await import("../src/server/patrocinadores/acciones");
    const e = await patrocinado();
    const p = (await beca(e)).patrocinador_id as string;
    await salir(e);
    assert.equal((await asignarBeca(inicial, formulario({ estudiante: e, patrocinador: p }))).estado, "no_encontrado");
  });

  // ── 5 · Docente: listas y nota final ────────────────────────────────────
  const docente = await persona("docente", "Zz Docente");
  const conTarea = async () => {
    await una("UPDATE materia_360 SET docente_id = $2, cupo_maximo = 1 WHERE id = $1", [c1, docente]);
    const { estudiante } = await becadoDePrueba(una, "Zz Alumno");
    const ins = await enClase(estudiante, c1, 1, "cursando");
    const tarea = await id("INSERT INTO asignacion (titulo, tipo, materia_360_id, periodo_id, puntaje_maximo, peso) VALUES ('Zz Tarea', 'tarea', $1, $2, 100, 1) RETURNING id", [c1, periodo]);
    const entrega = await id("INSERT INTO entrega_estudiante (asignacion_id, estudiante_id, estado, fecha_entrega) VALUES ($1, $2, 'entregado', now()) RETURNING id", [tarea, estudiante]);
    return { estudiante, ins, entrega };
  };
  const { inscritosDeClase360, entregasPorRevisar, entregasDelDocente } = await import("../src/server/profesor/consultas");
  const { clasesDelDocente, estudiantesParaAsistencia } = await import("../src/server/profesor/clases");

  await regla("5 · quien sale deja la lista, la asistencia y «Por calificar» del docente, y su cupo queda libre", async () => {
    const { estudiante } = await conTarea();
    const ve = async () => {
      const clase = (await clasesDelDocente(docente)).find((c) => c.id === c1)!;
      return [(await inscritosDeClase360(c1)).length, (await estudiantesParaAsistencia(clase)).length, (await entregasPorRevisar(docente)).length, (await entregasDelDocente(docente)).length, clase.estudiantes, clase.sin_calificar];
    };
    assert.deepEqual(await ve(), [1, 1, 1, 1, 1, 1]);
    comoAdmin();
    assert.equal((await salir(estudiante, { nuevo_estado: "suspendido" })).estado, "ok");
    assert.deepEqual(await ve(), [0, 0, 0, 0, 0, 0]);
    const otro = await becadoDePrueba(una, "Zz Siguiente");
    entrar(admin, "admin", ["academico.escribir"]);
    const { inscribirLote360 } = await import("../src/server/global360/inscripcion-lote");
    await inscribirLote360(c1, periodo, 1, [otro.estudiante]);
    assert.deepEqual(await clases(otro.estudiante), ["cursando:-"], "ocupa el único cupo, que quedó libre");
  });
  await regla("5 · la nota final la pone el docente y no cambia con el acumulado, ni al revés", async () => {
    const { ins, entrega } = await conTarea();
    const { calificarInscripcion360, revisarEntrega } = await import("../src/server/profesor/acciones");
    const corregir = (n: string) => revisarEntrega(inicial, formulario({ id: entrega, calificacion: n, nota: n }));
    const lee = async () => { const f = (await inscritosDeClase360(c1)).find((i) => i.id === ins)!; return [f.notaPropuesta, f.nota]; };
    entrar(docente, "docente", ["docencia.impartir", "calificaciones.registrar"]);
    assert.equal((await corregir("70")).estado, "ok");
    assert.deepEqual(await lee(), [70, null]);
    assert.equal((await calificarInscripcion360(inicial, formulario({ id: ins, nota: "83.33", decision: "aprobada" }))).estado, "ok");
    assert.deepEqual(await lee(), [70, 83.33]);
    assert.equal((await corregir("60")).estado, "ok");
    assert.deepEqual(await lee(), [60, 83.33]);
  });

  // ── 6 · Externos de 360 ─────────────────────────────────────────────────
  await regla("6 · a un externo no se le exige el mínimo", async () => {
    const x = await id("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz Externo', 'externo', 'activo') RETURNING id");
    await enClase(x, c1, 1, "prematriculada");
    assert.equal((await becadosBajoMinimo360(periodo)).some((b) => b.id === x), false);
    assert.equal((await cumplimiento360(x, false)).aplica, false);
  });
});

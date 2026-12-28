// Seguimiento de profesores de Habitudes y filtros de Expedientes por quien trajo al estudiante. Todo se deshace.
// Uso: npx tsx --env-file=.env.local scripts/probar-profesores-habitudes-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";
import { reglas } from "./dobles-de-acciones";

const { consultar } = await import("../src/lib/db");
const { alcanceReclutamiento, puedeSeguirProfesores, puedeVerReclutamiento } = await import("../src/lib/profesores-habitudes");
const { leerConsultaExpedientes, enlaceExpedientes, hayFiltros, SIN_PROFESOR } = await import("../src/lib/filtros-expedientes");
const { listaExpedientes, contarExpedientes, conteosPorEstado, universidadesConConteo } = await import("../src/server/expedientes/consultas");
const { estudiantesDeProfesor, origenesDeExpedientes, profesorHabitudes, profesoresHabitudes, visitasDeProfesor } = await import("../src/server/habitudes/profesores");
const { documentoListaExpedientes } = await import("../src/server/exportar/documentos/listas");
const { HERRAMIENTAS } = await import("../src/server/ia/herramientas");
const { nombreNivel } = await import("../src/lib/reclutamiento");

await enPrueba(async (una) => {
  const regla = reglas(una);
  const id = async (sql: string, v: unknown[] = []) => (await una(sql, v)).id as unknown as string;
  const persona = (rol: string, nombre: string, activo = true) =>
    id("INSERT INTO usuario (email, nombre, activo, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', $2, $3, id FROM rol WHERE nombre = $1 RETURNING id", [rol, nombre, activo]);
  const ana = await persona("habitudes", "Zz Ana");
  const beto = await persona("habitudes", "Zz Beto", false);
  const nueva = await persona("habitudes", "Zz Nueva");
  const admin = await persona("admin", "Zz Admin");
  const liceo = await id("INSERT INTO habitudes_liceo (nombre, activo) VALUES ('Zz Liceo', true) RETURNING id");
  const estudiante = (nombre: string, estado: string, de: string | null, l: string | null = null) =>
    id("INSERT INTO estudiante (nombre, estado, reclutado_por, liceo_id) VALUES ($1, $2::estado_estudiante, $3, $4) RETURNING id", [nombre, estado, de, l]);

  await una("INSERT INTO habitudes_liceo_profesor (liceo_id, profesor_id, activo) VALUES ($1, $2, true)", [liceo, ana]);
  const uno = await estudiante("Zz Uno", "reclutado", ana, liceo);
  await estudiante("Zz Dos", "activo", ana);
  await estudiante("Zz Tres", "graduado", ana);
  await estudiante("Zz Cuatro", "postulado", beto);
  const libre = await estudiante("Zz Libre", "activo", null);
  // Ficha anterior: el liceo solo está en su inscripción.
  await una("INSERT INTO habitudes_liceo_estudiante (liceo_id, estudiante_id, activo) VALUES ($1, $2, true)", [liceo, libre]);
  await una("INSERT INTO perfil_socioeconomico (estudiante_id, nivel, nivel_motivo) VALUES ($1, 'B1', 'ZzReservado') ON CONFLICT (estudiante_id) DO UPDATE SET nivel = 'B1', nivel_motivo = 'ZzReservado'", [uno]);
  for (const estado of ["por_revisar", "aprobado"]) await una("INSERT INTO precalificacion (profesor_id, liceo_id, nombre, estado) VALUES ($1, $2, 'ZzMenor', $3)", [ana, liceo, estado]);
  for (const estado of ["completada", "borrador"]) await una("INSERT INTO habitudes_visita_evidencia (liceo_id, facilitador_id, fecha_visita, tema_impartido, estudiantes_impactados, estado) VALUES ($1, $2, '2026-12-01', 'Zz Tema', 5, $3)", [liceo, ana, estado]);

  await regla("con los permisos de la base: entran dueños, developer, administración y dirección; el profesor no", async () => {
    const filas = await consultar<{ rol: string; permisos: string[] }>("SELECT r.nombre AS rol, array_agg(p.codigo::text) AS permisos FROM rol r JOIN rol_permiso rp ON rp.rol_id = r.id JOIN permiso p ON p.id = rp.permiso_id GROUP BY r.nombre");
    const entran = filas.filter((f) => puedeSeguirProfesores({ rol: f.rol, rolReal: f.rol, permisosRol: f.permisos } as never)).map((f) => f.rol).sort();

    assert.deepEqual(entran, ["admin", "developer", "dir_habitudes", "owner"]);

    const de = (rol: string) => ({ rol, rolReal: rol, permisosRol: filas.find((f) => f.rol === rol)?.permisos ?? [] }) as never;
    assert.deepEqual(filas.map((f) => f.rol).filter((r) => puedeVerReclutamiento(de(r))).sort(), ["admin", "developer", "dir_habitudes", "habitudes", "owner"]);
    assert.deepEqual(alcanceReclutamiento(de("admin")), { veTodo: true, soloLectura: true }, "administración mira todo y no toca nada");
    assert.deepEqual(alcanceReclutamiento(de("habitudes")), { veTodo: false, soloLectura: false }, "el profesor, solo los suyos");
    assert.deepEqual(alcanceReclutamiento(de("dir_habitudes")), { veTodo: true, soloLectura: false });
  });

  await regla("cada profesor con sus cifras; el inactivo con estudiantes y el nuevo sin nada también salen", async () => {
    const todos = await profesoresHabitudes();
    const a = todos.find((p) => p.id === ana)!;

    assert.deepEqual([a.liceos.map((l) => l.nombre), a.precalificacion, a.por_entrevistar, a.estudiantes, a.en_proceso, a.becados, a.ultima_visita], [["Zz Liceo"], 1, 1, 3, 1, 1, "2026-12-01"]);
    assert.equal(todos.find((p) => p.id === beto)?.activo, false);
    assert.equal(todos.find((p) => p.id === nueva)?.estudiantes, 0);
    assert.ok(!todos.some((p) => p.id === admin));
    assert.equal(await profesorHabitudes("no-es-un-id"), null);
    assert.equal(await profesorHabitudes(admin), null);
  });

  await regla("su detalle trae solo lo suyo, en cualquier situación, y sin borradores", async () => {
    const suyos = await estudiantesDeProfesor(ana);

    assert.deepEqual(suyos.map((e) => e.nombre).sort(), ["Zz Dos", "Zz Tres", "Zz Uno"]);
    assert.deepEqual(nombreNivel(suyos.find((e) => e.id === uno)!.nivel!), { nivel: "V1", critico: "si" });
    assert.equal((await visitasDeProfesor(ana)).length, 1);
  });

  await regla("Expedientes filtra por profesor, sin profesor y liceo, y lista, conteo y exportación coinciden", async () => {
    const nombres = async (f: object) => (await listaExpedientes({ busqueda: "Zz", porPagina: 50, ...f })).map((e) => e.nombre).sort();

    for (const [f, esperados] of [
      [{ profesor: ana }, ["Zz Dos", "Zz Tres", "Zz Uno"]],
      [{ profesor: beto }, ["Zz Cuatro"]],
      [{ profesor: SIN_PROFESOR }, ["Zz Libre"]],
      [{ liceo }, ["Zz Libre", "Zz Uno"]],
      [{ profesor: ana, liceo }, ["Zz Uno"]],
    ] as const) {
      const con = { busqueda: "Zz", ...f };

      assert.deepEqual(await nombres(f), esperados);
      assert.equal(await contarExpedientes(con), esperados.length);
      assert.equal(Object.values(await conteosPorEstado(con)).reduce((a, b) => a + b, 0), esperados.length);
      await universidadesConConteo(con);
      const doc = JSON.stringify(await documentoListaExpedientes(new URLSearchParams({ q: "Zz", ...f } as Record<string, string>)));

      assert.ok(esperados.every((n) => doc.includes(n)) && doc.includes(`${esperados.length} expediente`), doc.slice(0, 300));
      assert.ok(!doc.includes("ZzReservado") && !doc.includes("V1"));
    }
    assert.equal((await listaExpedientes({ busqueda: "Zz", profesor: ana, porPagina: 2, pagina: 2 })).length, 1);
    const o = await origenesDeExpedientes();

    assert.ok(o.profesores.some((p) => p.value === beto) && !o.profesores.some((p) => p.value === nueva) && o.liceos.some((l) => l.value === liceo));
  });

  await regla("un id mal escrito en la URL se ignora y uno bueno se conserva en los enlaces", async () => {
    const mala = leerConsultaExpedientes({ profesor: "x' OR 1=1", liceo: "zz" });

    assert.deepEqual([mala.profesor, mala.liceo, hayFiltros(mala)], [null, null, false]);
    const buena = leerConsultaExpedientes({ profesor: SIN_PROFESOR, liceo });

    assert.equal(enlaceExpedientes(buena, { pagina: 2 }), `/estudiantes/expedientes?profesor=sin&liceo=${liceo}&pagina=2`);
  });

  await regla("Elly da cifras y situación, sin niveles ni nombres en precalificación", async () => {
    const h = HERRAMIENTAS.find((x) => x.nombre === "ver_profesores_habitudes")!;
    const texto = (await h.ejecutar({ id: admin, rol: "admin" } as never, { profesor_id: ana }, {} as never)).texto;

    assert.ok(texto.includes("Zz Uno") && !texto.includes("ZzMenor") && !texto.includes("ZzReservado") && !/"nivel|V1|B1/.test(texto));
  });
});

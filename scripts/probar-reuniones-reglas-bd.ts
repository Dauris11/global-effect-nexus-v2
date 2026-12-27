// Quién gestiona una reunión, de qué estado a cuál puede pasar, el aviso al cambiarla de hora, el pase de video de un
// invitado y qué ve cada quien en el calendario, en Inicio y en la línea de tiempo de un proyecto. En una transacción que
// se deshace, sin red y sin despacho.
// Uso: npx tsx scripts/probar-reuniones-reglas-bd.ts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { alPedir, entrar, formulario, galletas, red, reglas, salir } from "./dobles-de-acciones";

process.env.SFU_APP_ID = "zz-app";
process.env.SFU_APP_SECRET = "zz-secreto";

await enPrueba(async (una) => {
  const fila = async (sql: string, v: unknown[] = []) => (await una(sql, v)) as unknown as Record<string, string | null>;
  const id = async (sql: string, v: unknown[] = []) => String((await fila(sql, v)).id);
  const regla = reglas(una);

  const { cambiarEstadoLlamadaAction, cancelarReunionAction, guardarMinutaReunionAction } = await import("../src/server/reuniones/acciones");
  const { moverEntrada } = await import("../src/server/calendario/acciones");
  const { reunionDeSala } = await import("../src/server/reuniones/sala");
  const { calendarioDelMes } = await import("../src/server/calendario/consultas");
  const { familiaOperaciones } = await import("../src/server/calendario/gantt");
  const { proyectoParaGantt } = await import("../src/server/operaciones/gantt-consultas");
  const { agendaDeHoy } = await import("../src/server/prioridades/inicio");
  const { despedir } = await import("../src/server/reuniones/invitados");
  const { POST } = await import("../src/app/api/reuniones/[id]/sfu/route");

  const persona = (rol: string) => id("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1, id FROM rol WHERE nombre = $1 RETURNING id", [rol]);
  const [organiza, coordina, dirige] = [await persona("docente"), await persona("dir_habitudes"), await persona("admin")];
  const alumno = await becadoDePrueba(una, "Zz Alumno");
  const reunion = async (estado = "programada", convocados: string[] = [], fecha = "2031-03-10") => {
    const r = await id("INSERT INTO reunion (titulo, tipo, modalidad, plataforma, fecha, hora_inicio, hora_fin, organizador_usuario_id, estado) VALUES ('Zz Reunión', 'general', 'virtual', 'nativa', $3::date, '10:00', '11:00', $1, $2) RETURNING id", [organiza, estado, fecha]);
    for (const c of [organiza, ...convocados]) await una("INSERT INTO reunion_participante (reunion_id, usuario_id, rol_en_reunion) VALUES ($1, $2, 'participante')", [r, c]);
    await una("INSERT INTO reunion_participante (reunion_id, estudiante_id, rol_en_reunion) VALUES ($1, $2, 'participante')", [r, alumno.estudiante]);
    return r;
  };
  const leer = (r: string) => fila("SELECT estado, to_char(fecha, 'YYYY-MM-DD') AS fecha, to_char(hora_inicio, 'HH24:MI') AS inicio, to_char(hora_fin, 'HH24:MI') AS fin, conclusiones_o_minuta AS minuta FROM reunion WHERE id = $1", [r]);
  const avisos = async (u: string) => Number((await fila("SELECT count(*)::text AS n FROM notificacion WHERE usuario_id = $1 AND tipo = 'reunion'", [u])).n);
  const GESTIONA = ["reuniones.leer", "reuniones.gestionar"];
  const cancelar = async (r: string) => (await cancelarReunionAction({}, formulario({ reunion_id: r }))).error;
  const minuta = async (r: string, realizada = false) => (await guardarMinutaReunionAction({}, formulario({ reunion_id: r, minuta: "Zz acuerdos", marcar_realizada: String(realizada) }))).error;
  const mover = async (r: string, dia: string, hora = "") => (await moverEntrada({ estado: "inicial" }, formulario({ origen: "reunion", id: r, dia, hora }))).estado;

  await regla("Gestionar sin «ver todas» alcanza solo a las reuniones donde está convocado", async () => {
    const [ajena, suya] = [await reunion(), await reunion("programada", [coordina])];
    entrar(coordina, "dir_habitudes", GESTIONA);
    const yo = { id: coordina, rol: "dir_habitudes" as const, permisosRol: GESTIONA as never };
    assert.equal(await reunionDeSala(ajena, yo), null);
    assert.equal((await reunionDeSala(suya, yo))?.dirige, true);
    assert.ok(await cancelar(ajena));
    assert.ok(await minuta(ajena));
    assert.ok((await cambiarEstadoLlamadaAction(ajena, "en_curso")).error);
    assert.notEqual(await mover(ajena, "2031-03-11"), "ok");
    const { estado, fecha, minuta: texto } = await leer(ajena);
    assert.deepEqual([estado, fecha, texto], ["programada", "2031-03-10", null]);
    assert.equal(await mover(suya, "2031-03-11"), "ok");
    assert.equal(await cancelar(suya), undefined);
    entrar(dirige, "admin", [...GESTIONA, "reuniones.ver_todas"]);
    assert.equal(await cancelar(ajena), undefined, "con «ver todas» gestiona cualquiera");
  });

  await regla("Un convocado que no gestiona la ve, pero no la dirige", async () => {
    const r = await reunion("programada", [coordina]);
    entrar(coordina, "dir_habitudes", ["reuniones.leer"]);
    assert.equal((await reunionDeSala(r, { id: coordina, rol: "dir_habitudes", permisosRol: ["reuniones.leer"] }))?.dirige, false);
    assert.equal(await cancelar(r), "sin_permiso_cancelar");
    assert.equal(await minuta(r), "sin_permiso_minuta");
    assert.equal(await mover(r, "2031-03-11"), "no_permitido");
  });

  await regla("Cada estado solo pasa a los que le siguen", async () => {
    entrar(organiza, "docente");
    const [hecha, cancelada, reprogramada, sinIniciar] = [await reunion("realizada"), await reunion("cancelada"), await reunion("reprogramada"), await reunion()];
    const antes = await avisos(alumno.usuario);
    assert.equal(await cancelar(hecha), "ya_cambio");
    assert.equal((await cambiarEstadoLlamadaAction(hecha, "en_curso")).error, "ya_cambio");
    assert.equal(await minuta(cancelada, true), "ya_cambio");
    assert.equal((await cambiarEstadoLlamadaAction(cancelada, "realizada")).error, "ya_cambio");
    assert.deepEqual([(await leer(hecha)).estado, (await leer(cancelada)).estado], ["realizada", "cancelada"]);
    assert.equal(await avisos(alumno.usuario), antes, "lo que no cambia no avisa");
    assert.equal(await minuta(hecha), undefined, "la minuta de una hecha se corrige");
    assert.equal((await cambiarEstadoLlamadaAction(reprogramada, "en_curso")).exito, true);
    assert.equal(await avisos(alumno.usuario), antes + 1);
    assert.equal((await cambiarEstadoLlamadaAction(reprogramada, "en_curso")).exito, true, "repetirlo no es un error");
    assert.equal(await avisos(alumno.usuario), antes + 1, "ni vuelve a avisar");
    assert.equal((await cambiarEstadoLlamadaAction(sinIniciar, "realizada")).exito, true, "a la sala se entra sin «Iniciar»: terminar vale igual");
    assert.equal(await cancelar(await reunion("reprogramada")), undefined);
  });

  await regla("Mover una reunión avisa a los convocados con la fecha nueva", async () => {
    const r = await reunion("programada", [coordina]);
    entrar(organiza, "docente");
    assert.equal(await mover(r, "2031-03-12", "15:00"), "ok");
    const f = await leer(r);
    assert.deepEqual([f.fecha, f.inicio, f.fin], ["2031-03-12", "15:00", "16:00"]);
    for (const u of [coordina, alumno.usuario]) {
      const n = await fila("SELECT titulo, mensaje FROM notificacion WHERE usuario_id = $1", [u]);
      assert.ok(n?.titulo?.includes("reprogramada") && n.mensaje?.includes("15:00"), JSON.stringify(n));
    }
    assert.equal(await avisos(organiza), 0, "a quien la mueve, no");
    assert.equal(await mover(r, "2031-03-12", "15:00"), "ok");
    assert.equal(await avisos(coordina), 1, "dejarla donde estaba no avisa");
  });

  await regla("Solo se mueve lo que está por hacerse", async () => {
    entrar(organiza, "docente");
    for (const estado of ["realizada", "cancelada", "en_curso"]) {
      const r = await reunion(estado);
      assert.equal(await mover(r, "2031-03-12"), "solo_lectura", estado);
      assert.equal((await leer(r)).fecha, "2031-03-10");
    }
  });

  const hoy = String((await fila("SELECT (now() AT TIME ZONE 'America/Santo_Domingo')::date::text AS id")).id);

  await regla("El estudiante convocado ve su reunión de hoy en Inicio", async () => {
    const r = await reunion("programada", [], hoy);
    await una("UPDATE reunion SET hora_inicio = '00:00', hora_fin = '00:30' WHERE id = $1", [r]);
    assert.ok((await agendaDeHoy({ id: alumno.usuario, rol: "estudiante" } as never)).some((e) => e.id === r));
  });

  await regla("Lo del personal no sale en el calendario ni en el Inicio del estudiante", async () => {
    await una("UPDATE evento SET fecha = fecha - 400 WHERE fecha BETWEEN $1::date AND $1::date + 1", [hoy]);
    const evento = (audiencia: string) => id("INSERT INTO evento (titulo, tipo, fecha, hora_inicio, audiencia) VALUES ('Zz evento', 'administrativo', $1::date, '00:00', $2) RETURNING id", [hoy, audiencia]);
    const [personal, todos] = [await evento("personal"), await evento("todos")];
    const tarea = await id("INSERT INTO tarea (titulo, visibilidad) VALUES ('Zz tarea', 'asignados') RETURNING id");
    const deTarea = await evento("todos");
    await una("UPDATE evento SET tarea_id = $2 WHERE id = $1", [deTarea, tarea]);
    const ve = async (usuarioId: string, rol: "estudiante" | "admin") => {
      const mes = await calendarioDelMes({ usuarioId, rol, imparteDocencia: false, verReuniones: false, atiendeCitas: false, mes: hoy.slice(0, 7) });
      const inicio = await agendaDeHoy({ id: usuarioId, rol } as never);
      return [personal, todos, deTarea].map((e) => [mes.some((x) => x.id === e), inicio.some((x) => x.id === e)]);
    };
    assert.deepEqual(await ve(alumno.usuario, "estudiante"), [[false, false], [true, true], [false, false]]);
    assert.deepEqual(await ve(dirige, "admin"), [[true, true], [true, true], [false, false]]);
  });

  await regla("La línea de tiempo enseña una tarea reservada solo a quien la tiene o coordina", async () => {
    const proyecto = await id("INSERT INTO proyecto (nombre, estado) VALUES ('Zz Proyecto', 'en_curso') RETURNING id");
    const tarea = (visibilidad: string, limite: string | null = "2031-03-10") => id("INSERT INTO tarea (titulo, proyecto_id, visibilidad, fecha_inicio, fecha_limite) VALUES ('Zz tarea', $1, $2, '2031-03-01', $3::date) RETURNING id", [proyecto, visibilidad, limite]);
    const [abierta, reservada] = [await tarea("todos"), await tarea("asignados")];
    await una("INSERT INTO tarea_dependencia (tarea_origen_id, tarea_destino_id) VALUES ($1, $2)", [reservada, abierta]);
    await una("INSERT INTO tarea_asignado (tarea_id, usuario_id) VALUES ($1, $2)", [reservada, coordina]);
    const ve = async (usuarioId: string, puedeTodo: boolean) => {
      const quien = { usuarioId, puedeTodo };
      const p = (await proyectoParaGantt(proyecto, quien))!.tareas;
      const g = (await familiaOperaciones("2031-01-01", "2031-12-31", quien)).barras;
      const deps = [p.find((t) => t.id === abierta)!, g.find((b) => b.id === abierta)!].map((t) => t.dependencias_ids?.length);
      return [p.some((t) => t.id === reservada), g.some((b) => b.id === reservada), ...deps];
    };
    assert.deepEqual(await ve(organiza, false), [false, false, 0, 0]);
    assert.deepEqual(await ve(coordina, false), [true, true, 1, 1]);
    assert.deepEqual(await ve(dirige, true), [true, true, 1, 1]);
    assert.equal((await familiaOperaciones("2031-01-01", "2031-12-31")).barras.some((b) => b.id === reservada), false, "sin decir quién mira, solo lo de todos");
    const sinFecha = async () => (await familiaOperaciones("2031-01-01", "2031-12-31", { usuarioId: organiza, puedeTodo: false })).sinFechas;
    const antes = await sinFecha();
    await tarea("asignados", null);
    assert.equal(await sinFecha(), antes);
  });

  await regla("El pase de video de un invitado vale mientras siga admitido, y al sacarlo se cierran sus pistas", async () => {
    // Una copia temporal con la columna de la migración: la tabla de verdad no se toca.
    await una("CREATE TEMP TABLE reunion_invitado (LIKE public.reunion_invitado INCLUDING DEFAULTS) ON COMMIT DROP");
    await una("ALTER TABLE pg_temp.reunion_invitado ADD COLUMN IF NOT EXISTS sfu_sesiones text[]");
    const r = await reunion("en_curso");
    const secreto = "zz-secreto-de-navegador";
    const invitado = await id("INSERT INTO reunion_invitado (reunion_id, nombre, secreto_hash, estado) VALUES ($1, 'Zz Invitado', $2, 'admitido') RETURNING id", [r, createHash("sha256").update(secreto).digest("hex")]);
    let n = 0;
    alPedir((p) =>
      p.url.endsWith("sessions/new") ? Response.json({ sessionId: `zz-sesion-${++n}` }, { status: 201 })
      : p.metodo === "GET" ? { tracks: [{ location: "remote", mid: "3", status: "active" }, { location: "local", mid: "4", status: "inactive" }], dataChannels: [] }
      : {});
    const pedir = async (cuerpo: object) => {
      const res = await POST(new Request("http://zz", { method: "POST", body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id: r }) });
      return { estado: res.status, ...((await res.json()) as { sesion?: string; dueno?: string; ver?: string; segunda?: string }) };
    };
    salir();
    galletas({ [`ge_sala_${r}`]: `${invitado}.${secreto}` });
    const primera = await pedir({ op: "sesion" });
    const segunda = await pedir({ op: "sesion", sesion: primera.sesion, pase: primera.segunda });
    const suscribir = (s: typeof primera) => pedir({ op: "suscribir", sesion: s.sesion, pase: s.dueno, pistas: [{ sesion: primera.sesion, ver: primera.ver, nombre: "audio-zz" }] });
    assert.deepEqual([(await suscribir(primera)).estado, (await suscribir(segunda)).estado], [200, 200]);

    entrar(organiza, "docente");
    galletas({});
    const cuenta = await pedir({ op: "sesion" });
    assert.ok(cuenta.segunda, "una cuenta conserva su segundo pase");
    red.length = 0;
    assert.equal(await despedir(r, invitado, organiza), true);
    const cierres = red.filter((p) => p.url.endsWith("/tracks/close"));
    assert.deepEqual(cierres.map((p) => p.url.split("/").at(-3)).sort(), [primera.sesion, segunda.sesion].sort());
    assert.deepEqual(JSON.parse(cierres[0].cuerpo), { tracks: [{ mid: "3" }], force: true });

    salir();
    galletas({ [`ge_sala_${r}`]: `${invitado}.${secreto}` });
    assert.deepEqual([(await suscribir(primera)).estado, (await suscribir(segunda)).estado], [403, 403]);
    assert.equal((await pedir({ op: "sesion", sesion: primera.sesion, pase: primera.segunda })).estado, 404);
    galletas({});
    assert.equal((await suscribir(cuenta)).estado, 200, "a los demás no les cambia nada");
  });
});

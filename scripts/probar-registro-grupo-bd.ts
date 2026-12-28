// Registro de estudiantes por grupo (0245), con personas inventadas: todo se deshace al terminar.
//   npx tsx scripts/probar-registro-grupo-bd.ts
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";

import { entrar, formulario, reglas } from "./dobles-de-acciones";
import { aplicarMigracion, enPrueba } from "./base-en-transaccion";

const { claveDia } = await import("../src/lib/fechas");
const { tokenDeRuta, validarRegistro } = await import("../src/lib/registro-grupo");
const { enTransaccion } = await import("../src/lib/db");
const { abrirEnlace, aprobarRegistro, cerrarEnlace, rechazarRegistro } = await import("../src/server/registro/acciones");
const { grupoDelEnlace, solicitudDeIdentidad, solicitudesPorAtender } = await import("../src/server/registro/consultas");
const { guardarSolicitud } = await import("../src/server/registro/nucleo");
const { activarDesdeAcademiaAction, cambiarSituacionExpediente } = await import("../src/server/expedientes/acciones");
const { avancePorGrupo } = await import("../src/server/expedientes/borradores");
const { motivoSinAcceso } = await import("../src/server/auth/sin-acceso");
const { condicionEnLaFundacion, estudianteDeUsuario, notasDelEstudiante } = await import("../src/server/estudiantes/portal");
const { agendaDelEstudiante } = await import("../src/server/estudiantes/agenda");
const { clasesDelEstudiante } = await import("../src/server/estudiantes/clases");
const { tareasDelEstudiante } = await import("../src/server/estudiantes/tareas");
const { cumplimiento360 } = await import("../src/server/global360/minimo");
const { avanceEn360 } = await import("../src/server/global360/consultas");
const { recordNativoDelEstudiante } = await import("../src/server/universidades/consultas");
const { indiceDelEstudiante } = await import("../src/server/academico/indice");
const { evidenciasDelEstudiante } = await import("../src/server/bienestar/evidencias");
const { excusasDelEstudiante } = await import("../src/server/bienestar/excusas");
const { sancionesDelEstudiante } = await import("../src/server/sanciones/consultas");
const { comidaDeHoy } = await import("../src/server/estudiantes/beca");
const { obtenerInscripcionesRecurrentesEstudiante, viviendaEstudiante } = await import("../src/server/transporte/consultas");
const { catalogoMatricula360 } = await import("../src/server/moodle/consultas");
const { topeCreditosDelEstudiante } = await import("../src/server/universidades/reglas");
const { solicitudesDe } = await import("../src/server/solicitudes/consultas");
const { inscribirmeAComida } = await import("../src/server/comida/acciones");
const { proveedorEstudiante } = await import("../src/server/prioridades/providers/estudiante");

const PERMISOS = ["expedientes.leer", "expedientes.escribir", "usuarios.administrar"];

await enPrueba(async (una) => {
  await aplicarMigracion(una, "0245_registro_por_grupo.sql", "registro_solicitud");
  const regla = reglas(una);
  const admin = (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Admin', id FROM rol WHERE nombre = 'admin' RETURNING id")).id as unknown as string;

  entrar(admin, "admin", PERMISOS);
  await una("INSERT INTO registro_enlace (grupo, token, situacion) VALUES (991, $1, 'academia_liderazgo')", [randomBytes(24).toString("base64url")]);

  const pedir = async (nombre: string, cedula: string, id = randomUUID()) => {
    // La cuenta apunta a una identidad de Supabase Auth: se crea aquí dentro y se deshace con todo lo demás.
    await una("INSERT INTO auth.users (id, email, aud, role) VALUES ($1, $2, 'authenticated', 'authenticated') ON CONFLICT (id) DO NOTHING", [id, `zz-${id}@prueba.invalid`]);
    const ok = await enTransaccion((c) => guardarSolicitud(c, 991, { id, email: `zz-${id}@prueba.invalid` }, { nombre, cedula }));

    return { ok, id, solicitud: (await una("SELECT id FROM registro_solicitud WHERE auth_user_id = $1", [id]))?.id as unknown as string };
  };
  const estudiante = async (nombre: string, cedula: string | null, estado = "academia_liderazgo") =>
    (await una("INSERT INTO estudiante (nombre, cedula, tipo, estado) VALUES ($1, $2, 'becado', $3::estado_estudiante) RETURNING id", [nombre, cedula, estado])).id as unknown as string;
  const cuentaDe = async (id: string) => (await una("SELECT u.id, u.activo, r.nombre AS rol FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.auth_user_id = $1", [id])) as unknown as { id: string; activo: boolean; rol: string } | undefined;
  const dueno = async (e: string) => (await una("SELECT usuario_id FROM estudiante WHERE id = $1", [e])).usuario_id as unknown as string | null;

  await regla("nombre completo y cédula se comprueban; un pasaporte también vale", async () => {
    assert.deepEqual(validarRegistro("  Zz   Prueba ", "00199110011"), { nombre: "Zz Prueba", cedula: "001-9911001-1" });
    assert.equal(validarRegistro("Zulema", "00199110011"), "nombre");
    assert.equal(validarRegistro("<b>Zz</b> Prueba", "00199110011"), "nombre");
    assert.equal(validarRegistro("Zz Prueba", "0019911"), "cedula");
    assert.deepEqual(validarRegistro("Zz Prueba", "ab123456"), { nombre: "Zz Prueba", cedula: "AB123456" });
    const token = "a".repeat(32);

    assert.equal(tokenDeRuta(`/en/registro/${token}`), token);
    for (const mala of [`/registro/${token}/x`, `//sitio.com/registro/${token}`, `https://x.com/registro/${token}`, null]) assert.equal(tokenDeRuta(mala), null);
  });

  // Los grupos de esta prueba son de mentira y altos: el ciclo en curso se sube solo dentro de la transacción.
  await una("INSERT INTO parametro_institucional (clave, valor) VALUES ('becas.grupo_actual', '991') ON CONFLICT (clave) DO UPDATE SET valor = '991'");
  await regla("un grupo que todavía no existe no se abre", async () => {
    assert.equal(await abrirEnlace(992, "activo"), "grupo_invalido");
  });
  await una("UPDATE parametro_institucional SET valor = '999' WHERE clave = 'becas.grupo_actual'");
  await regla("el enlace se abre, se cambia y se cierra; el viejo deja de servir", async () => {
    const token = async () => (await una("SELECT token FROM registro_enlace WHERE grupo = 992")).token as unknown as string;

    assert.equal(await abrirEnlace(992, "activo"), "ok");
    const viejo = await token();

    assert.equal(await grupoDelEnlace(viejo), 992);
    await abrirEnlace(992, "activo");
    assert.equal(await grupoDelEnlace(viejo), null);
    await cerrarEnlace(992);
    assert.equal(await grupoDelEnlace(await token()), null);
    assert.equal(await abrirEnlace(992, "graduado"), "invalido");
  });

  await regla("sin los dos permisos no se abre, aprueba ni rechaza", async () => {
    const p = await pedir("Zz Sin Permiso", "001-9911002-1");

    entrar(admin, "admin", ["expedientes.escribir"]);
    assert.equal(await abrirEnlace(993, "activo"), "no_permitido");
    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "ninguno" }), "no_permitido");
    assert.equal(await rechazarRegistro(p.solicitud), "no_permitido");
    entrar(admin, "admin", PERMISOS);
    assert.equal(await cuentaDe(p.id), undefined);
  });

  await regla("registrarse no da acceso; se puede corregir hasta que se aprueba", async () => {
    const p = await pedir("Zz Espera Uno", "001-9911003-1");

    assert.equal(await cuentaDe(p.id), undefined);
    assert.equal(await motivoSinAcceso(p.id), "pendingApproval");
    await pedir("Zz Espera Dos", "001-9911003-2", p.id);
    assert.equal((await solicitudDeIdentidad(p.id))?.nombre, "Zz Espera Dos");
    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "ninguno" }), "ok");
    assert.equal((await pedir("Zz Cambiada", "001-9911003-3", p.id)).ok, false);
  });

  await regla("misma cédula: se propone su expediente y al aprobar entra con él", async () => {
    const e = await estudiante("Zulema Zz Distinta", "00199110041");
    const p = await pedir("Zz Conocida Pérez", "001-9911004-1");
    const s = (await solicitudesPorAtender()).find((x) => x.id === p.solicitud)!;

    assert.deepEqual(s.candidatos.map((c) => [c.id, c.mismaCedula, c.impide]), [[e, true, null]]);
    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "nuevo" }), "cedula_repetida");
    assert.equal(await cuentaDe(p.id), undefined, "si no se puede, tampoco queda la cuenta");
    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "existente", estudianteId: e, cedulaDistinta: false }), "ok");
    const u = (await cuentaDe(p.id))!;

    assert.deepEqual([u.activo, u.rol, await dueno(e)], [true, "estudiante", u.id]);
    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "existente", estudianteId: e, cedulaDistinta: false }), "cambio");
  });

  await regla("cédula distinta exige confirmarlo; la del expediente no cambia", async () => {
    const e = await estudiante("Zz Otra Cédula Peña", "001-9911005-1");
    const p = await pedir("Zz Otra Cédula Peña", "001-9911005-2");

    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "existente", estudianteId: e, cedulaDistinta: false }), "cedula_distinta");
    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "existente", estudianteId: e, cedulaDistinta: true }), "ok");
    assert.equal((await una("SELECT cedula FROM estudiante WHERE id = $1", [e])).cedula, "001-9911005-1");
  });

  await regla("no se toma el expediente de quien ya tiene cuenta ni de quien está suspendido", async () => {
    const e = await estudiante("Zz Ocupada", "001-9911006-1");
    const a = await pedir("Zz Ocupada Uno", "001-9911006-1");
    const b = await pedir("Zz Ocupada Dos", "001-9911006-1");

    assert.ok((await solicitudesPorAtender()).find((x) => x.id === a.solicitud)!.repetida);
    assert.equal(await aprobarRegistro(a.solicitud, { tipo: "existente", estudianteId: e, cedulaDistinta: false }), "ok");
    assert.equal(await aprobarRegistro(b.solicitud, { tipo: "existente", estudianteId: e, cedulaDistinta: true }), "no_disponible");
    const s = await estudiante("Zz Suspendida", "001-9911007-1", "suspendido");
    const c = await pedir("Zz Suspendida", "001-9911007-1");

    assert.equal((await solicitudesPorAtender()).find((x) => x.id === c.solicitud)!.candidatos[0].impide, "situacion");
    assert.equal(await aprobarRegistro(c.solicitud, { tipo: "existente", estudianteId: s, cedulaDistinta: false }), "no_disponible");
    assert.equal(await cuentaDe(c.id), undefined);
  });

  await regla("sin expediente: crea uno incompleto con la situación del grupo", async () => {
    const p = await pedir("Zz Nueva Ficticia", "001-9911008-1");

    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "nuevo" }), "ok");
    const e = await una("SELECT nombre, cedula, estado, grupo, usuario_id FROM estudiante WHERE cedula = '001-9911008-1'");

    assert.deepEqual({ ...e }, { nombre: "Zz Nueva Ficticia", cedula: "001-9911008-1", estado: "academia_liderazgo", grupo: 991, usuario_id: (await cuentaDe(p.id))!.id });
    const g = (await avancePorGrupo()).find((x) => x.grupo === 991)!;

    assert.deepEqual([g.conCuenta, g.porAprobar], [1, 0]);
  });

  await regla("aprobada sin expediente: sigue en la lista hasta elegirlo, sin crear otra cuenta", async () => {
    const p = await pedir("Zz Luego Peralta", "001-9911009-1");

    await aprobarRegistro(p.solicitud, { tipo: "ninguno" });
    assert.ok((await solicitudesPorAtender()).find((x) => x.id === p.solicitud)?.aprobada);
    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "ninguno" }), "cambio");
    const e = await estudiante("Zz Luego Peralta", null);

    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "existente", estudianteId: e, cedulaDistinta: false }), "ok");
    assert.equal((await una("SELECT cedula FROM estudiante WHERE id = $1", [e])).cedula, "001-9911009-1", "llena la cédula que faltaba");
    assert.equal((await solicitudesPorAtender()).some((x) => x.id === p.solicitud), false);
  });

  await regla("un correo que ya tiene cuenta no se pisa", async () => {
    const p = await pedir("Zz Correo Usado", "001-9911010-1");

    await una("INSERT INTO usuario (email, nombre, rol_id) SELECT $1, 'Zz Otra', id FROM rol WHERE nombre = 'docente'", [`zz-${p.id}@prueba.invalid`]);
    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "nuevo" }), "correo_en_uso");
    assert.equal(await cuentaDe(p.id), undefined);
    assert.equal(Number((await una("SELECT count(*) AS n FROM estudiante WHERE cedula = '001-9911010-1'")).n), 0);
  });

  await regla("rechazada: sin acceso, y puede volver a pedirlo", async () => {
    const p = await pedir("Zz Rechazada", "001-9911011-1");

    assert.equal(await rechazarRegistro(p.solicitud), "ok");
    assert.equal(await aprobarRegistro(p.solicitud, { tipo: "ninguno" }), "cambio");
    assert.equal(await motivoSinAcceso(p.id), "notRegistered");
    assert.equal((await pedir("Zz Rechazada", "001-9911011-1", p.id)).ok, true);
    assert.equal((await solicitudDeIdentidad(p.id))?.estado, "pendiente");
  });

  await regla("la cuenta dura en la Academia y se corta al suspender", async () => {
    const p = await pedir("Zz Situación", "001-9911012-1");

    await aprobarRegistro(p.solicitud, { tipo: "nuevo" });
    const id = (await una("SELECT id FROM estudiante WHERE cedula = '001-9911012-1'")).id as unknown as string;
    const pasar = (nuevo_estado: string) => cambiarSituacionExpediente({ estado: "inicial" }, formulario({ estudiante: id, nuevo_estado, motivo: "Prueba" }));

    assert.equal((await pasar("suspendido")).estado, "ok");
    assert.deepEqual([await dueno(id), (await cuentaDe(p.id))!.activo], [null, false]);
    assert.equal((await pasar("academia_liderazgo")).estado, "ok");
    assert.deepEqual([await dueno(id), (await cuentaDe(p.id))!.activo], [(await cuentaDe(p.id))!.id, true]);
  });

  await regla("cerrar la Academia: quien aprueba conserva su cuenta y quien no, la pierde", async () => {
    const plan = (await una("SELECT p.id AS pensum, p.carrera_id AS carrera, c.universidad_id AS universidad FROM pensum p JOIN carrera c ON c.id = p.carrera_id LIMIT 1")) as unknown as { pensum: string; carrera: string; universidad: string };
    const conCuenta = async (cedula: string) => {
      const p = await pedir("Zz Academia", cedula);

      assert.equal(await aprobarRegistro(p.solicitud, { tipo: "nuevo" }), "ok");

      return { cuenta: p.id, id: (await una("SELECT id FROM estudiante WHERE cedula = $1", [cedula])).id as unknown as string };
    };
    const a = await conCuenta("001-9911013-1");
    const r = await conCuenta("001-9911013-2");
    const antes = await dueno(a.id);

    assert.equal((await activarDesdeAcademiaAction({ estado: "inicial" }, formulario({ estudiante: a.id, decision: "aprobar", universidad_id: plan.universidad, carrera_id: plan.carrera, pensum_id: plan.pensum, matricula: "ZZ-1" }))).estado, "ok");
    assert.deepEqual([await dueno(a.id), (await cuentaDe(a.cuenta))!.activo], [antes, true]);
    assert.equal((await activarDesdeAcademiaAction({ estado: "inicial" }, formulario({ estudiante: r.id, decision: "rechazar", motivo: "Prueba" }))).estado, "ok");
    assert.deepEqual([await dueno(r.id), (await cuentaDe(r.cuenta))!.activo], [null, false]);
  });

  await regla("el portal funciona sin expediente y en la Academia, sin almuerzo ni servicio", async () => {
    const sin = await pedir("Zz Sin Expediente", "001-9911014-1");
    const academia = await pedir("Zz En Academia", "001-9911014-2");

    await aprobarRegistro(sin.solicitud, { tipo: "ninguno" });
    await aprobarRegistro(academia.solicitud, { tipo: "nuevo" });
    await una("INSERT INTO parametro_institucional (clave, valor) VALUES ('comedor.apertura', '00:00'), ('comedor.cierre', '23:58'), ('comedor.almuerzo', '23:59') ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor");

    for (const [quien, conExpediente] of [[sin.id, false], [academia.id, true]] as const) {
      const u = (await cuentaDe(quien))!;

      entrar(u.id, "estudiante", ["beca.beneficios"]);
      const e = await estudianteDeUsuario(u.id);

      assert.deepEqual([e.id !== null, e.becadoActivo], [conExpediente, false]);
      // Lo que consulta cada pantalla del portal: ninguna puede fallar.
      await agendaDelEstudiante(e.id, "2026-12", u.id);
      await clasesDelEstudiante(e.id);
      await tareasDelEstudiante(e.id, "es");
      await avanceEn360(e.id);
      await notasDelEstudiante(e.id);
      await recordNativoDelEstudiante(e.id);
      await indiceDelEstudiante(e.id);
      await condicionEnLaFundacion(e.id, 3);
      await evidenciasDelEstudiante(e.id);
      await excusasDelEstudiante(e.id);
      await sancionesDelEstudiante(e.id);
      await comidaDeHoy(e.id);
      await viviendaEstudiante(e.id);
      await obtenerInscripcionesRecurrentesEstudiante(e.id);
      await catalogoMatricula360(e.id);
      await topeCreditosDelEstudiante(e.id);
      await cumplimiento360(e.id, e.esUniversitario);
      const usuario = { id: u.id, rol: "estudiante", rolReal: "estudiante", excepciones: [] };

      await solicitudesDe(usuario as never);
      const tareas = await proveedorEstudiante.getItems({ usuario, userId: u.id, hoy: claveDia() } as never);

      assert.equal(tareas.some((i) => i.tipo === "servicio_del_mes"), false);
      if (!conExpediente) assert.equal(tareas.some((i) => i.tipo === "reunion_del_mes"), false);
      assert.equal((await inscribirmeAComida({ estado: "inicial" }, new FormData())).estado, "invalido");
    }
    entrar(admin, "admin", PERMISOS);
  });
});

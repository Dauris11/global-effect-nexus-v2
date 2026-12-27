// Quién puede qué en la reunión mensual, llamando a las acciones de verdad (0243). Todo se deshace y nada sale a la red.
// Uso: npx tsx scripts/probar-reunion-acciones-bd.ts
import assert from "node:assert/strict";

import { alPedir, entrar, formulario, red } from "./dobles-de-acciones";
import { aplicarMigracion, becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  await aplicarMigracion(una);
  const { asistenciaAlMomento, configuracionDelMes, escanearPase, guardarReunionMensual, marcarAsistencia } = await import("../src/server/bienestar/reunion-mensual-acciones");
  const { paseDe } = await import("../src/server/bienestar/reunion-mensual");
  const { marcarServicio } = await import("../src/server/bienestar/acciones");
  const { pedirExcusa } = await import("../src/server/bienestar/excusas-acciones");
  const { textoDelPase } = await import("../src/lib/servicio-mensual");
  const { diaEnRD } = await import("../src/lib/fechas");
  const { PERMISOS_POR_ROL } = await import("../src/lib/rbac");

  const hoy = diaEnRD();
  const MES = "2030-05";
  const yo = await becadoDePrueba(una);
  const cuenta = async (rol: string) => (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1::text, id FROM rol WHERE nombre = $1 RETURNING id", [rol])).id as unknown as string;
  const [admin, docente, chofer] = [await cuenta("admin"), await cuenta("docente"), await cuenta("chofer")];
  const como = (id: string, rol: keyof typeof PERMISOS_POR_ROL) => entrar(id, rol, [...PERMISOS_POR_ROL[rol]]);
  const guardar = (campos: Record<string, string>) => guardarReunionMensual({ estado: "inicial" }, formulario({ mes: MES, ...campos }));
  const avisos = async (id: string) => (await una("SELECT count(*)::int AS n FROM notificacion WHERE usuario_id = $1 AND tipo = 'reunion'", [id])).n as unknown as number;

  await una("INSERT INTO servicio_mensual_fecha (mes, reunion_fecha) VALUES ($1, $2)", [MES, hoy]);
  const pase = textoDelPase((await paseDe(yo.estudiante, MES))!);

  como(yo.usuario, "estudiante");
  assert.equal((await guardar({ sin_reunion: "1" })).estado, "no_permitido");
  assert.equal((await escanearPase(pase)).estado, "no_permitido");
  assert.equal(await marcarAsistencia(yo.estudiante, MES, true), "no_permitido");
  assert.equal((await marcarServicio({ estado: "inicial" }, formulario({ estudiante: yo.estudiante, mes: MES, reunion: "1" }))).estado, "no_permitido");
  assert.equal(await asistenciaAlMomento(MES), null);
  assert.equal(await configuracionDelMes(MES), null);
  console.log("✓ un estudiante no configura, no se marca ni ve la lista, tampoco llamando al servidor");

  for (const [id, rol] of [[docente, "docente"], [chofer, "chofer"]] as const) {
    como(id, rol);
    assert.equal((await guardar({ sin_reunion: "1" })).estado, "no_permitido", `${rol} no configura`);
    assert.equal((await escanearPase(pase)).estado, rol === "docente" ? "ok" : "ya");
  }
  assert.equal((await escanearPase("CUALQUIER-COSA")).estado, "desconocido");
  console.log("✓ el equipo escanea y no configura");

  como(admin, "admin");
  const manana = diaEnRD(new Date(Date.now() + 86_400_000));
  const mesDe = manana.slice(0, 7);
  const futura = (campos: Record<string, string>) => guardar({ mes: mesDe, ...campos });
  assert.equal((await futura({ reunion_fecha: "2019-01-01" })).estado, "fecha");
  assert.equal((await futura({ reunion_fecha: manana, reunion_hora: "25:00" })).estado, "invalido");
  assert.equal((await futura({ reunion_fecha: manana, reunion_hora: "09:00", reunion_lugar: "Zz salón" })).estado, "ok");
  assert.deepEqual([await avisos(yo.usuario), await avisos(chofer), await avisos(admin)], [1, 1, 0], "a todos menos a quien la guardó");
  assert.equal((await futura({ reunion_fecha: manana, reunion_hora: "09:00", reunion_lugar: "Zz salón", descripcion: "Zz" })).estado, "ok");
  assert.equal(await avisos(yo.usuario), 1, "cambiar la descripción no avisa");
  // El flyer sube como archivo, se conserva al editar otra cosa, sale en la portada y se puede quitar.
  const { reunionDePortada } = await import("../src/server/landing/consultas");
  const conFlyer = (campos: Record<string, string>, bytes?: number[]) => {
    const f = formulario({ mes: mesDe, reunion_fecha: manana, reunion_hora: "09:00", reunion_lugar: "Zz salón", flyer_alt: "Zz flyer", ...campos });

    if (bytes) f.set("flyer", new File([new Uint8Array(bytes)], "flyer.png", { type: "image/png" }));

    return guardarReunionMensual({ estado: "inicial" }, f);
  };
  alPedir(() => ({ Key: "zz", Id: "zz" }));
  assert.equal((await conFlyer({}, [60, 115, 118, 103, 62, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).estado, "flyer", "lo que no es imagen no sube, aunque diga png");
  assert.equal((await conFlyer({}, [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82])).estado, "ok");
  const conFoto = (await reunionDePortada())!;
  assert.ok(conFoto.flyer?.endsWith(".png") && conFoto.flyer_alt === "Zz flyer" && conFoto.lugar === "Zz salón");
  assert.equal((await conFlyer({ descripcion: "Zz otra" })).estado, "ok");
  assert.equal((await reunionDePortada())!.flyer, conFoto.flyer);
  assert.equal((await conFlyer({ quitar_flyer: "1" })).estado, "ok");
  assert.equal((await reunionDePortada())!.flyer, null);
  assert.equal(await avisos(yo.usuario), 1, "el flyer no avisa");
  assert.ok(red.every((p) => p.url.includes("/storage/")), "solo Storage: ningún correo");
  console.log("✓ el flyer sube, se conserva, sale en la portada y se quita; no se envía ningún correo");

  assert.equal((await futura({ sin_reunion: "1", reunion_fecha: manana })).estado, "ok");
  assert.notEqual((await reunionDePortada())?.mes, mesDe, "cancelada, sale de la portada");
  assert.equal(await avisos(yo.usuario), 2, "cancelarla sí");
  assert.equal((await una("SELECT enlace FROM notificacion WHERE usuario_id = $1 LIMIT 1", [yo.usuario])).enlace, "/portal/estudiante/calendario");
  console.log("✓ administración configura; mover o cancelar avisa a todas las cuentas");

  assert.equal((await futura({ reunion_fecha: manana })).estado, "ok");
  como(yo.usuario, "estudiante");
  assert.equal((await pedirExcusa({ estado: "inicial" }, formulario({ tipo: "reunion", motivo: "Zz examen" }))).estado, "ok");
  assert.ok(await una("SELECT 1 FROM excusa_mensual WHERE estudiante_id = $1 AND tipo = 'reunion'", [yo.estudiante]));
  console.log("✓ la excusa del estudiante va a la reunión que le toca");
});

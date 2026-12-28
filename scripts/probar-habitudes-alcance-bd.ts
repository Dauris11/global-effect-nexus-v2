// Habitudes: cada facilitador con lo suyo (candidatos y visitas). Todo en una transacción que se deshace.
// Uso: npx tsx scripts/probar-habitudes-alcance-bd.ts
import assert from "node:assert/strict";

import type { Permiso, Rol } from "../src/lib/rbac";
import { enPrueba } from "./base-en-transaccion";

const { enTransaccion } = await import("../src/lib/db");
const { cargarCandidatos } = await import("../src/server/habitudes/reclutamiento-nucleo");
const { crearCandidatoMinimo, estudiantesParaSolicitud, puedeNombrarEstudiante } = await import("../src/server/solicitudes/consultas");
const { crearVisitaPropia, guardarVisitaPropia, visitaPropiaAbierta } = await import("../src/server/habitudes/visita-propia");
const { proveedorHabitudes } = await import("../src/server/prioridades/providers/habitudes");
const { listarVisitasEvidenciasHabitudes, reporteImpactoHabitudes } = await import("../src/server/habitudes/consultas");
const { estadoDeUbicacion, posicionDe } = await import("../src/lib/habitudes-horario");
const { puedeSeguirProfesores, puedeVerEvidencias } = await import("../src/lib/profesores-habitudes");
const { reportesDeUsuario } = await import("../src/lib/reportes");
const { menuDe, itemsDeArea, pestanasMoviles } = await import("../src/lib/nav");
const { usuarioTienePermiso } = await import("../src/lib/rbac");

await enPrueba(async (una) => {
  const persona = async (rol: "habitudes" | "dir_habitudes" | "admin", nombre: string) => ({
    id: String((await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', $1, id FROM rol WHERE nombre = $2 RETURNING id", [nombre, rol])).id),
    nombre,
    rol,
  });
  const ana = await persona("habitudes", "Zz Ana");
  const beto = await persona("habitudes", "Zz Beto");
  const dirige = await persona("dir_habitudes", "Zz Dirige");
  const admin = await persona("admin", "Zz Admin");
  const ficha = async (estado: string, de: string | null) => String((await una("INSERT INTO estudiante (nombre, estado, reclutado_por) VALUES ('Zz Ficha', $1::estado_estudiante, $2) RETURNING id", [estado, de])).id);

  const deAna = await enTransaccion((c) => crearCandidatoMinimo(c, "Zz Nueva", ana));
  const deBeto = await ficha("reclutado", beto.id);
  const suelto = await ficha("reclutado", null);
  const ids = async (q: typeof ana) => new Set((await estudiantesParaSolicitud(true, q)).map((e) => e.id));

  const veAna = await ids(ana);
  assert.deepEqual([veAna.has(deAna), veAna.has(deBeto), veAna.has(suelto)], [true, false, false]);
  const veDirige = await ids(dirige);
  assert.ok(veDirige.has(deAna) && veDirige.has(deBeto) && veDirige.has(suelto));
  console.log("✓ la lista para postular: cada facilitador los suyos, la dirección todos");
  assert.ok((await cargarCandidatos({ usuarioId: ana.id, nombre: ana.nombre, esDirector: false })).some((f) => f.id === deAna));
  console.log("✓ el candidato creado al postular queda en Reclutamiento de quien lo trajo");
  const nombra = (id: string, q: typeof ana) => enTransaccion((c) => puedeNombrarEstudiante(c, id, q));
  assert.deepEqual([await nombra(deAna, ana), await nombra(deBeto, ana), await nombra(deBeto, dirige), await nombra(deBeto, admin)], [true, false, true, true]);
  console.log("✓ y el servidor rechaza nombrar al de otro aunque llegue su id");

  const retirado = await ficha("retirado", null);
  const retiradoSuyo = await ficha("retirado", ana.id);
  const director = new Set((await cargarCandidatos({ usuarioId: dirige.id, nombre: dirige.nombre, esDirector: true })).map((f) => f.id));
  assert.deepEqual([director.has(retirado), director.has(retiradoSuyo)], [false, true]);
  console.log("✓ un retirado que no vino por Habitudes no aparece en Reclutamiento");

  const liceo = String((await una("INSERT INTO habitudes_liceo (nombre) VALUES ('Zz Liceo') RETURNING id")).id);
  const visita = async (estado: string, de = ana.id) => String((await una("INSERT INTO habitudes_visita_evidencia (liceo_id, facilitador_id, fecha_visita, tema_impartido, estudiantes_impactados, estado) VALUES ($1, $2, '2026-12-01', 'Zz', 5, $3) RETURNING id", [liceo, de, estado])).id);
  const borrador = await visita("borrador");
  const hecha = await visita("completada");
  const auditada = await visita("auditada");
  const cambios = { liceoId: liceo, fecha: "2026-12-02", tema: "Zz tema", tanda: "matutina", estudiantes: 9, observaciones: "", posicion: null };

  const tarjetas = await proveedorHabitudes.getItems({ userId: ana.id, rol: "habitudes", hoy: "2026-12-03" } as never);
  const destino = (id: string) => tarjetas.find((t) => t.id.endsWith(id))?.href;
  assert.equal(destino(borrador), `/habitudes/visitas/registrar?visita=${borrador}`);
  assert.equal(destino(hecha), `/habitudes/visitas/registrar?visita=${hecha}`);
  assert.equal(destino(auditada), undefined);
  console.log("✓ las tarjetas de Inicio llevan a la visita que hay que terminar; la auditada no molesta");

  assert.equal((await visitaPropiaAbierta(borrador, ana.id))?.estado, "borrador");
  assert.equal(await visitaPropiaAbierta(borrador, beto.id), null);
  assert.equal(await visitaPropiaAbierta(auditada, ana.id), null);
  assert.equal(await guardarVisitaPropia(borrador, beto.id, [], cambios), false);
  assert.equal(await guardarVisitaPropia(borrador, ana.id, ["zz/1"], cambios), true);
  const v = await una("SELECT estado, estudiantes_impactados AS n, cardinality(fotos_urls) AS f FROM habitudes_visita_evidencia WHERE id = $1", [borrador]);
  assert.deepEqual({ ...v }, { estado: "completada", n: 9, f: 1 });
  assert.equal(await guardarVisitaPropia(hecha, ana.id, ["zz/1"], cambios), false);
  assert.equal(await guardarVisitaPropia(hecha, ana.id, [], null), false);
  assert.equal(await guardarVisitaPropia(hecha, ana.id, Array(8).fill("zz/1"), null), true);
  assert.equal(await guardarVisitaPropia(hecha, ana.id, ["zz/9"], null), false);
  assert.equal(await guardarVisitaPropia(auditada, ana.id, ["zz/1"], null), false);
  console.log("✓ el borrador se termina, la registrada solo gana fotos (hasta 8) y la auditada no se toca");

  // Ubicación: solo se afirma algo de la visita de hoy y con la posición del profesor.
  const P = { lat: 19.2221, lng: -70.5296 };
  const ubicado = String((await una("INSERT INTO habitudes_liceo (nombre, latitud, longitud) VALUES ('Zz Ubicado', $1, $2) RETURNING id", [P.lat, P.lng])).id);
  const [hoy, ayer] = (await una("SELECT ARRAY[d::text, (d - 1)::text] AS f FROM (SELECT (now() AT TIME ZONE 'America/Santo_Domingo')::date AS d) x")).f as unknown as string[];
  const lejos = { lat: P.lat + 0.3, lng: P.lng };
  const guardada = async (id: string | null) => {
    const f = await una("SELECT en_liceo, distancia_m, latitud::float8 AS lat FROM habitudes_visita_evidencia WHERE id = $1", [id]) as unknown as { en_liceo: boolean | null; distancia_m: number | null; lat: number | null };
    return { estado: estadoDeUbicacion(f), en_liceo: f.en_liceo, conPunto: f.lat !== null };
  };
  const nueva = (mas: object) => crearVisitaPropia(ana.id, ["zz/1"], { ...cambios, liceoId: ubicado, fecha: hoy, ...mas });
  const cercaHoy = await nueva({ posicion: P });
  assert.deepEqual(await guardada(cercaHoy), { estado: "en_liceo", en_liceo: true, conPunto: true });
  assert.deepEqual(await guardada(await nueva({ posicion: lejos })), { estado: "fuera_del_liceo", en_liceo: false, conPunto: true });
  assert.deepEqual(await guardada(await nueva({ posicion: null })), { estado: "ubicacion_sin_comprobar", en_liceo: null, conPunto: false });
  assert.deepEqual(await guardada(await nueva({ posicion: P, fecha: ayer })), { estado: "ubicacion_sin_comprobar", en_liceo: null, conPunto: false });
  assert.deepEqual(await guardada(await nueva({ posicion: P, liceoId: liceo })), { estado: "ubicacion_sin_comprobar", en_liceo: null, conPunto: true });
  const cambia = await visita("borrador");
  assert.equal(await guardarVisitaPropia(cambia, ana.id, [], { ...cambios, liceoId: ubicado, fecha: hoy, posicion: P }), true);
  assert.equal((await guardada(cambia)).estado, "en_liceo", "se compara con el liceo que quedó, no con el del borrador");
  const datos = (lat: string, lng: string) => { const d = new FormData(); d.set("latitud", lat); d.set("longitud", lng); return posicionDe(d); };
  assert.deepEqual([datos("19.2", "-70.5"), datos("hola", "-70.5"), datos("", ""), datos("95", "-70")], [{ lat: 19.2, lng: -70.5 }, null, null, null]);
  console.log("✓ visita de hoy: en el liceo o fuera; sin GPS, de otro día o en un liceo sin punto no se afirma nada");

  const suelta = await visita("borrador");
  const ve = async (q: typeof ana, veTodo: boolean) => new Map((await listarVisitasEvidenciasHabitudes({ usuarioId: q.id, veTodo })).map((x) => [x.id, x]));
  const [comoAna, comoBeto, comoAdmin] = [await ve(ana, false), await ve(beto, false), await ve(admin, true)];
  assert.deepEqual([comoAna, comoBeto, comoAdmin].map((m) => m.get(cercaHoy!)?.latitud ?? null), [P.lat, null, P.lat]);
  assert.equal(comoBeto.get(cercaHoy!)?.longitud ?? null, null);
  assert.equal(comoAdmin.has(suelta), false);
  console.log("✓ el punto del mapa lo ven el propio profesor y quien sigue el programa, no sus compañeros; el borrador aún no es evidencia");

  const { porProfesor, evidencias } = await reporteImpactoHabitudes();
  const fila = porProfesor.find((x) => x.id === ana.id)!;
  assert.equal(fila.visitas, evidencias.filter((e) => e.profesor_id === ana.id).length);
  assert.deepEqual([fila.enLiceo, fila.fuera, fila.enLiceo + fila.fuera + fila.sinComprobar], [2, 1, fila.visitas]);
  console.log("✓ el reporte cuenta por profesor lo mismo que lista");

  // Con los permisos que hay en la base, no con el reparto de fábrica.
  const real = async (rol: "admin" | "dir_habitudes" | "habitudes") => ({
    rol,
    permisosRol: (await una("SELECT array_agg(p.codigo) AS c FROM rol_permiso rp JOIN rol r ON r.id = rp.rol_id JOIN permiso p ON p.id = rp.permiso_id WHERE r.nombre = $1", [rol])).c as unknown as Permiso[],
  });
  const [uAdmin, uDirige, uProfe] = [await real("admin"), await real("dir_habitudes"), await real("habitudes")];
  const abre = (u: { rol: Rol; permisosRol: Permiso[] }) => [puedeVerEvidencias(u), puedeSeguirProfesores(u), reportesDeUsuario(u).some((x) => x.clave === "habitudes"), usuarioTienePermiso(u, "habitudes.evidencias.auditar")];
  assert.deepEqual(abre(uAdmin), [true, true, true, false]);
  assert.deepEqual(abre(uDirige), [true, true, true, true]);
  assert.deepEqual(abre(uProfe), [true, false, false, false]);
  const menu = (u: { rol: Rol; permisosRol: Permiso[] }) => new Set(menuDe(u.rol, new Set(u.permisosRol)).flatMap(itemsDeArea).map((i) => i.href));
  for (const u of [uAdmin, uDirige]) assert.ok(menu(u).has("/habitudes/evidencias") && menu(u).has("/habitudes/reportes"));
  assert.ok(menu(uProfe).has("/habitudes/evidencias") && !menu(uProfe).has("/habitudes/reportes"));
  const abajo = (u: { rol: Rol; permisosRol: Permiso[] }) => pestanasMoviles(u.rol, new Set(u.permisosRol)).some((x) => "href" in x && x.href === "/habitudes/evidencias");
  assert.deepEqual([abajo(uAdmin), abajo(uProfe)], [false, true]);
  console.log("✓ Administración y la dirección abren evidencias y reporte; el profesor, solo evidencias; auditar sigue siendo de la dirección");
});

// Lo que Elly nunca hace, lo que ofrece y cómo termina un turno. Pura: sin base, sin red y con un modelo de mentira.
// Uso: npx tsx scripts/probar-elly-limites.ts
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";

import { config } from "dotenv";

import type { RespuestaModelo } from "../src/lib/gemini";
import type { EventoTurno } from "../src/lib/ia-eventos";

config({ path: ".env.local" });

async function probar() {
  const { ESTADOS_ESTUDIANTE } = await import("../src/lib/expedientes");
  const { ESTADOS_ACTIVO } = await import("../src/lib/inventario");
  const { TIPOS_REUNION } = await import("../src/lib/reuniones");
  const { ACCIONES, ESTADOS_SOLICITUD } = await import("../src/lib/solicitudes");
  const { HERRAMIENTAS, argumentosInvalidos, buscarHerramienta, puedeUsarHerramienta } = await import("../src/server/ia/herramientas");
  const { PROHIBIDAS } = await import("../src/server/ia/herramientas/tipos");
  const { ejecutarTurno } = await import("../src/server/ia/motor");

  // E3: la lista se cumple en código, aunque alguien registre la herramienta y la persona tenga todos los permisos.
  assert.equal(buscarHerramienta("registrar_pago_cxp"), undefined, "registrar pagos no está en el catálogo");
  for (const nombre of [...PROHIBIDAS, "registrar_pago_cxp"]) {
    const falsa = { ...buscarHerramienta("mis_tareas")!, nombre };
    assert.equal(puedeUsarHerramienta({ rol: "owner" }, falsa, "acciones"), false, `${nombre} se rechaza al owner`);
  }

  // E4: toda escritura que recibe un id dice de la base sobre quién cae, y ninguna le pide el nombre al modelo.
  for (const h of HERRAMIENTAS.filter((x) => x.nivel === "confirmacion")) {
    const campos = Object.keys(h.esquema.properties ?? {});
    if (campos.some((c) => c.endsWith("_id"))) assert.ok(h.sujeto, `${h.nombre} recibe un id y no dice de quién es`);
    assert.deepEqual(campos.filter((c) => c.endsWith("_nombre")), [], `${h.nombre} toma el nombre del modelo`);
  }

  // E5: solo se ofrece lo que el sistema admite.
  const opciones = (h: string, campo: string) => (buscarHerramienta(h)!.esquema.properties![campo] as { enum: string[] }).enum;
  const dentro = (h: string, campo: string, reales: readonly string[]) => assert.deepEqual(opciones(h, campo).filter((o) => !reales.includes(o)), [], `${h}.${campo}`);
  dentro("listar_solicitudes", "estado", ESTADOS_SOLICITUD);
  dentro("gestionar_solicitud", "accion", ACCIONES);
  dentro("agendar_reunion", "tipo", TIPOS_REUNION);
  dentro("consultar_inventario", "estado", ESTADOS_ACTIVO);
  dentro("actualizar_situacion_expediente", "nuevo_estado", ESTADOS_ESTUDIANTE);
  assert.ok(opciones("gestionar_solicitud", "accion").includes("aprobar_direccion"));
  assert.match(argumentosInvalidos(buscarHerramienta("agendar_reunion")!, { tipo: "padres" })!, /coordinacion/, "le dice cuáles valen");

  // E6: cada quien completa su tarea; el estudiante no.
  const completar = buscarHerramienta("completar_tarea")!;
  assert.ok(puedeUsarHerramienta({ rol: "chofer", permisosRol: ["ia.usar", "ia.acciones"] }, completar, "acciones"), "el chofer mueve la suya");
  assert.ok(!puedeUsarHerramienta({ rol: "estudiante", permisosRol: ["ia.usar", "ia.acciones"] }, completar, "acciones"));

  // E10: una lista que no cabe entera no se propone.
  const notas = buscarHerramienta("registrar_calificaciones_estudiante")!;
  assert.match(argumentosInvalidos(notas, { calificaciones: Array(25).fill({}) })!, /20/);
  assert.equal(argumentosInvalidos(notas, { calificaciones: Array(20).fill({}) }), null);

  // E9 y E7: el turno dice cuándo no terminó y devuelve lo gastado también si falla.
  const turno = async (respuestas: (Partial<RespuestaModelo> | Error)[]) => {
    let i = 0;
    const eventos: EventoTurno[] = [];
    const r = await ejecutarTurno({
      proveedor: () => ({
        alTexto: () => {},
        final: async () => {
          const x = respuestas[Math.min(i++, respuestas.length - 1)];
          if (x instanceof Error) throw x;

          return { stop_reason: "end_turn", content: [], usage: { input_tokens: 10, output_tokens: 5 }, ...x } as RespuestaModelo;
        },
      }),
      usuario: { id: "00000000-0000-4000-8000-000000000000", rol: "chofer", permisosRol: [] } as never,
      idioma: "es", agente: "prueba", conversacionId: null, sistema: "", turnos: [{ rol: "user", contenido: "hola" }], documento: null,
      modelo: "prueba", maximoTokens: 100, modo: "consultas", maxPasos: 3, emitir: (e: EventoTurno) => void eventos.push(e),
    } as Parameters<typeof ejecutarTurno>[0]);

    return { r, eventos };
  };
  const cortada = (await turno([{ stop_reason: "max_tokens" }])).r;
  assert.ok("texto" in cortada && /cortada/.test(cortada.texto), "avisa de que se cortó");
  const vacia = (await turno([{}])).r;
  assert.ok("texto" in vacia && vacia.texto.length > 5, "nunca queda un guion");
  const fallida = (await turno([{ stop_reason: "refusal" }])).r;
  assert.ok("error" in fallida && fallida.uso.entrada === 10, "lo gastado se devuelve aunque se niegue");
  const error = console.error;
  console.error = () => {};
  const rota = (await turno([new Error("red")])).r;
  console.error = error;
  assert.ok("error" in rota && rota.error === "fallo" && "uso" in rota, "un error de red no pierde la cuenta");

  // E2, G-04 y S12: en «Ver como usuario» ninguna ruta de IA lee la petición ni gasta, y el historial no sale.
  const rutas = globSync("src/app/api/ia/**/route.ts");
  assert.ok(rutas.length >= 4);
  for (const ruta of rutas) {
    const codigo = readFileSync(ruta, "utf8");
    const freno = codigo.search(/if \(usuario\.suplantando\) return NextResponse\.json\([^)]*status: 409/);
    const trabajo = codigo.search(/peticion\.(formData|json|headers)\(?|proveedorDeVoz\(\)|await fetch\(/);
    assert.ok(freno > 0 && (trabajo < 0 || freno < trabajo), `${ruta} no frena la suplantación antes de trabajar`);
  }
  for (const pagina of ["src/app/[locale]/(portal)/chat-ia/page.tsx", "src/app/[locale]/(portal)/portal/estudiante/chat/page.tsx"]) {
    assert.match(readFileSync(pagina, "utf8"), /usuario\.suplantando \? \[\] : listarConversacionesUsuario/, pagina);
  }
  const widget = readFileSync("src/server/ia/asistente-global.ts", "utf8");
  for (const f of ["obtenerHistorialWidget", "cargarConversacionWidget", "listarConversacionesWidget", "eliminarConversacionWidget", "renombrarConversacionWidget", "enviarMensajeWidget", "limpiarHistorialWidget"]) {
    const cuerpo = widget.split(`export async function ${f}(`)[1]?.split("export async function")[0] ?? "";
    assert.match(cuerpo, /if \(usuario\.suplantando/, f);
  }

  console.log("✓ límites de Elly: prohibidas, sujetos, valores, listas y final del turno");
}

probar().then(() => process.exit(0), (e) => {
  console.error(e);
  process.exit(1);
});

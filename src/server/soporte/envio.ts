import { envolverPlantillaCorreo } from "@/lib/correos-plantillas";
import { consultar, consultarUna } from "@/lib/db";
import { permitirFrecuencia } from "@/lib/frecuencia";
import { esDestinoSoporte, esTipoReporte, LARGO_REPORTE, type DestinoSoporte } from "@/lib/soporte";
import { avisar } from "@/server/compartidos/avisar";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";
import { parametros } from "@/server/parametros/consultas";

/** A quién se le puede escribir: solo las direcciones puestas en Parámetros. El correo no sale del servidor. */
export async function destinosDeSoporte(): Promise<{ clave: DestinoSoporte; nombre: string | null }[]> {
  const p = await parametros();
  const puestos = (["principal", "segundo", "tercero"] as const).map((clave) => ({ clave, correo: p[`soporte.${clave}`] })).filter((d) => d.correo);

  if (puestos.length === 0) return [];
  const cuentas = await consultar<{ correo: string; nombre: string }>("SELECT lower(email::text) AS correo, nombre FROM usuario WHERE activo AND lower(email::text) = ANY($1::text[])", [puestos.map((d) => d.correo)]);

  return puestos.map(({ clave, correo }) => ({ clave, nombre: cuentas.find((c) => c.correo === correo)?.nombre ?? null }));
}

export type ResultadoReporte = "ok" | "vacio" | "invalido" | "tope" | "sin_destino" | "error";

/** El reporte sale por correo y además avisa en la campana: si el correo no llega a entregarse, no se pierde. */
export async function enviarASoporte(
  quien: { id: string; realId: string; rol: string },
  entrada: { tipo: string; mensaje: string; destino: string; pantalla: string },
): Promise<ResultadoReporte> {
  const mensaje = entrada.mensaje.trim();

  if (mensaje.length < 5) return "vacio";
  if (!esTipoReporte(entrada.tipo) || !esDestinoSoporte(entrada.destino) || mensaje.length > LARGO_REPORTE) return "invalido";

  const correo = (await parametros())[`soporte.${entrada.destino}`];

  if (!correo) return "sin_destino";
  if (!(await permitirFrecuencia(`soporte:${quien.realId}`, 10, 60 * 60_000))) return "tope";

  // Solo la ruta: los filtros de la dirección pueden llevar el nombre de un estudiante.
  const pantalla = /^\/[\w\-/]{0,200}$/.test(entrada.pantalla) ? entrada.pantalla : "";
  const persona = await consultarUna<{ nombre: string; correo: string }>("SELECT nombre, email::text AS correo FROM usuario WHERE id = $1", [quien.id]);

  if (!persona) return "error";

  const asunto = { error: "Error en el portal", sugerencia: "Sugerencia para el portal", consulta: "Mensaje desde Ayuda" }[entrada.tipo];
  const { html, texto } = envolverPlantillaCorreo({
    idioma: "es",
    titulo: asunto,
    saludo: `${persona.nombre} escribió:`,
    parrafos: mensaje.split(/\n+/).filter((p) => p.trim()),
    detalles: [
      { etiqueta: "Responder a", valor: persona.correo },
      { etiqueta: "Rol", valor: quien.rol },
      ...(pantalla ? [{ etiqueta: "Pantalla", valor: pantalla, mono: true }] : []),
    ],
  });

  await consultar("INSERT INTO correo_cola (destinatario, asunto, cuerpo_html, cuerpo_texto, tipo) VALUES ($1, $2, $3, $4, 'soporte')", [correo, `${asunto}: ${persona.nombre}`, html, texto]);
  programarDespachoCorreo();

  const [cuenta] = await consultar<{ id: string }>("SELECT id FROM usuario WHERE activo AND lower(email::text) = $1", [correo]);

  await avisar([cuenta?.id], { clave: `soporte_${entrada.tipo}`, valores: { persona: persona.nombre, mensaje: mensaje.slice(0, 500) }, tipo: "soporte", enlace: pantalla || "/inicio" });

  return "ok";
}

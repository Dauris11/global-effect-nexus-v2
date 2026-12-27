import type { PoolClient } from "pg";

import { esUuid } from "@/lib/contabilidad/formato";
import { limpiarIdentificacion, rncOCedulaValida } from "@/lib/contabilidad/identificacion";

/** La ficha de un proveedor: leerla y crearla. La usan el portal y la sincronización de la app, con las mismas reglas. */

export function leerProveedor(datos: FormData): { estado: "ok"; valores: unknown[] } | { estado: "datos_invalidos" | "identificacion_invalida" } {
  const texto = (campo: string, maximo: number) => String(datos.get(campo) ?? "").trim().slice(0, maximo);
  const tipo = texto("tipo", 10);
  const proposito = texto("proposito", 20);
  const identificacion = limpiarIdentificacion(texto("identificacion", 20));
  const nombre = texto("nombre", 160);
  const actividadEconomica = texto("actividad_economica", 300);
  const direccion = texto("direccion", 300);
  const condiciones = texto("condiciones", 3);
  const dias = condiciones === "" ? Number.NaN : Number(condiciones);
  const estado = texto("estado", 10);
  const categoria = texto("categoria", 40);

  if (
    !["fisica", "juridica"].includes(tipo) || !["gasto", "estudiantes"].includes(proposito) || !["activo", "inactivo"].includes(estado) ||
    !nombre || !actividadEconomica || !direccion || !Number.isInteger(dias) || dias < 0 || dias > 365
  ) {
    return { estado: "datos_invalidos" };
  }
  if (!rncOCedulaValida(identificacion)) return { estado: "identificacion_invalida" };

  return {
    estado: "ok",
    valores: [
      tipo, proposito, identificacion, nombre, texto("nombre_comercial", 160) || null, actividadEconomica, texto("administracion_local", 160) || null,
      texto("contacto", 120) || null, texto("telefono", 40) || null, texto("email", 120) || null, direccion, dias, esUuid(categoria) ? categoria : null, estado,
    ],
  };
}

/** `id` lo pone la app: así una factura anotada sin internet ya puede señalar al proveedor que se creó con ella. */
export async function insertarProveedor(cliente: PoolClient, valores: readonly unknown[], usuarioId: string, id: string | null = null): Promise<string> {
  const { rows } = await cliente.query<{ id: string }>(
    `INSERT INTO contabilidad.proveedor
       (tipo, proposito, identificacion, nombre, nombre_comercial, actividad_economica, administracion_local, contacto, telefono, email,
        direccion, condiciones_pago_dias, categoria_id, estado, creado_por, id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, coalesce($16::uuid, gen_random_uuid())) RETURNING id`,
    [...valores, usuarioId, id],
  );
  return rows[0].id;
}

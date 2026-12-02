import { NextRequest, NextResponse } from "next/server";

import { registrar } from "@/lib/auditoria";
import { obtenerUsuarioActual } from "@/lib/auth";
import { fechaConHora, fechaLarga } from "@/lib/fechas";
import { esRolTotal, usuarioTienePermiso } from "@/lib/rbac";
import {
  parsearFiltrosActividad,
  type ModoRegistroActividad,
} from "@/lib/registro-actividad";
import { eventosParaExportar } from "@/server/actividad/registro";
import { registrarLectura } from "@/server/contabilidad/bitacora";
import { contextoDe } from "@/server/contabilidad/sesion";
import { documentoACsv } from "@/server/exportar/csv";
import type { Documento } from "@/server/exportar/documento";
import { documentoAPdf } from "@/server/exportar/pdf";
import { documentoAXlsx } from "@/server/exportar/xlsx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
  pdf: "application/pdf",
} as const;

type FormatoExport = keyof typeof MIME;

export async function GET(peticion: NextRequest) {
  const usuario = await obtenerUsuarioActual();
  if (!usuario) return new NextResponse("No autorizado", { status: 401 });

  const p = peticion.nextUrl.searchParams;
  const modo: ModoRegistroActividad = p.get("modo") === "contabilidad" ? "contabilidad" : "general";
  const formatoPedido = (p.get("formato") ?? "xlsx").toLowerCase();
  const formato: FormatoExport =
    formatoPedido === "csv" || formatoPedido === "pdf" ? formatoPedido : "xlsx";

  if (modo === "contabilidad") {
    if (!usuarioTienePermiso(usuario, "contabilidad.leer")) {
      return new NextResponse("No autorizado", { status: 403 });
    }
  } else {
    const rolOk = esRolTotal(usuario.rol) || usuario.rol === "admin";
    if (!rolOk || !usuarioTienePermiso(usuario, "operaciones.leer")) {
      return new NextResponse("No autorizado", { status: 403 });
    }
  }

  const filtro = parsearFiltrosActividad({
    periodo: p.get("periodo") ?? undefined,
    tab: p.get("tab") ?? undefined,
    q: p.get("q") ?? undefined,
    usuario: p.get("usuario") ?? undefined,
    accion: p.get("accion") ?? undefined,
    entidad: p.get("entidad") ?? undefined,
    desde: p.get("desde") ?? undefined,
    hasta: p.get("hasta") ?? undefined,
  });
  const { periodo } = filtro;

  const limite = formato === "pdf" ? 1500 : 10_000;
  const filas = await eventosParaExportar(modo, filtro, limite);

  const idioma = usuario.idioma === "en" ? "en" : "es";
  const titulo =
    modo === "contabilidad"
      ? idioma === "en"
        ? "Accounting Activity Log"
        : "Registro de actividad contable"
      : idioma === "en"
        ? "General Activity Log"
        : "Registro de actividad general";

  const columnas =
    idioma === "en"
      ? ["Date & Time", "User", "Email", "Action", "Entity", "Detail"]
      : ["Fecha y hora", "Usuario", "Correo", "Acción", "Entidad", "Detalle"];

  const documento: Documento = {
    titulo,
    subtitulo: `${periodo.toUpperCase()} · ${filas.length} ${idioma === "en" ? "records" : "registros"}`,
    horizontal: true,
    nombreArchivo: `registro-actividad-${modo}-${periodo}`,
    bloques: [
      {
        tipo: "tabla",
        nombreHoja: modo === "contabilidad" ? "Bitacora" : "Actividad",
        columnas,
        anchos: [18, 18, 22, 18, 16, 36],
        filas: filas.map((f) => [
          fechaConHora(f.cuando, null, idioma),
          f.actorNombre ?? "—",
          f.actorEmail ?? "—",
          f.accion,
          f.entidad,
          f.detalle,
        ]),
      },
    ],
  };

  const fechaTexto = fechaLarga(new Date().toISOString(), idioma);
  const cuerpo: Buffer | string =
    formato === "pdf"
      ? await documentoAPdf(documento, fechaTexto)
      : formato === "xlsx"
        ? await documentoAXlsx(documento)
        : documentoACsv(documento);

  if (modo === "contabilidad") {
    const contexto = await contextoDe(usuario);
    await registrarLectura(
      contexto,
      "exportar",
      "contabilidad.bitacora",
      undefined,
      `Exportación ${formato.toUpperCase()} registro contable (${filas.length} filas)`,
    ).catch((err) => console.error("[registro-contable] error al auditar exportación", err));
  } else {
    await registrar({
      usuarioId: usuario.id,
      accion: "actividad.exportada",
      entidad: "registro_actividad",
      datos: { modo, formato, periodo, filas: filas.length },
    });
  }

  return new NextResponse(typeof cuerpo === "string" ? cuerpo : new Uint8Array(cuerpo), {
    headers: {
      "Content-Type": MIME[formato],
      "Content-Disposition": `attachment; filename="${documento.nombreArchivo}.${formato}"`,
      "Cache-Control": "no-store",
    },
  });
}

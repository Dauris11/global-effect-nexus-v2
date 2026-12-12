import { NextResponse } from "next/server";

import { registrar } from "@/lib/auditoria";
import { usuarioVerificado } from "@/lib/auth";
import { fechaLarga } from "@/lib/fechas";
import { documentoACsv } from "@/server/exportar/csv";
import { nombreSeguro, type Celda, type Documento, type Formato } from "@/server/exportar/documento";
import { documentoADocx } from "@/server/exportar/docx";
import { documentoAPdf } from "@/server/exportar/pdf";
import { documentoAXlsx } from "@/server/exportar/xlsx";

const TIPOS_MIME: Record<Formato, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
};

const MAXIMO_FILAS = 5000;
const MAXIMO_COLUMNAS = 40;
const MAXIMO_CELDA = 500;

/**
 * Exporta la tabla de un reporte TAL COMO SE VE (dic 2026): el navegador manda columnas y filas ya calculadas por
 * la página, y aquí solo se les da forma (PDF con logo, Word, Excel, CSV). No abre datos nuevos: la persona exporta
 * lo que la página ya le mostró tras su propia puerta de permisos; por eso basta la sesión verificada. Se acota el
 * tamaño y cada celda se reduce a texto o número, y la descarga queda en la bitácora.
 */
export async function POST(peticion: Request) {
  const usuario = await usuarioVerificado();

  if (!usuario) return new NextResponse("No autorizado", { status: 401 });

  const cuerpo = (await peticion.json().catch(() => null)) as {
    titulo?: unknown;
    subtitulo?: unknown;
    columnas?: unknown;
    numericas?: unknown;
    filas?: unknown;
    formato?: unknown;
  } | null;

  const formato = typeof cuerpo?.formato === "string" && cuerpo.formato in TIPOS_MIME ? (cuerpo.formato as Formato) : null;
  const titulo = typeof cuerpo?.titulo === "string" ? cuerpo.titulo.slice(0, 160) : "";
  const subtitulo = typeof cuerpo?.subtitulo === "string" ? cuerpo.subtitulo.slice(0, 200) : undefined;
  const columnas = Array.isArray(cuerpo?.columnas) ? cuerpo.columnas.slice(0, MAXIMO_COLUMNAS).map((c) => String(c).slice(0, 80)) : [];
  const numericas = Array.isArray(cuerpo?.numericas) ? cuerpo.numericas.map(Boolean) : [];
  const filas = Array.isArray(cuerpo?.filas) ? cuerpo.filas : null;

  if (!formato || !titulo || columnas.length === 0 || !filas || filas.length > MAXIMO_FILAS) {
    return new NextResponse("Tabla no válida", { status: 400 });
  }

  const celda = (v: unknown): Celda =>
    typeof v === "number" && Number.isFinite(v) ? v : v === null || v === undefined ? "" : String(v).slice(0, MAXIMO_CELDA);
  const limpias = filas.map((f) => (Array.isArray(f) ? columnas.map((_, i) => celda(f[i])) : columnas.map(() => "")));

  const doc: Documento = {
    titulo,
    subtitulo,
    horizontal: columnas.length > 6,
    nombreArchivo: nombreSeguro(titulo),
    bloques: [
      {
        tipo: "tabla",
        nombreHoja: titulo.slice(0, 31),
        columnas,
        filas: limpias,
        alinear: columnas.map((_, i) => (numericas[i] ? "r" : "l")),
      },
    ],
  };

  try {
    const fecha = fechaLarga(new Date().toISOString(), "es");
    const cuerpoArchivo: Buffer | string =
      formato === "pdf" ? await documentoAPdf(doc, fecha) : formato === "docx" ? await documentoADocx(doc, fecha) : formato === "xlsx" ? await documentoAXlsx(doc) : documentoACsv(doc);

    await registrar({
      usuarioId: usuario.id,
      accion: "exportacion.generada",
      entidad: "reporte",
      entidadId: null,
      datos: { documento: "tabla", titulo, formato, filas: limpias.length },
    });

    return new Response(typeof cuerpoArchivo === "string" ? cuerpoArchivo : new Uint8Array(cuerpoArchivo), {
      headers: {
        "Content-Type": TIPOS_MIME[formato],
        "Content-Disposition": `attachment; filename="${doc.nombreArchivo}.${formato}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[exportar-tabla] no se pudo generar", error);

    return new NextResponse("No se pudo generar el documento", { status: 500 });
  }
}

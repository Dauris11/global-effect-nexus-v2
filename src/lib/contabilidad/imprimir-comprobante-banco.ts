import { formatearFechaDdMmYyyy } from "./nomina-empleados";

export type DatosComprobanteBanco = {
  id: string;
  numero: string;
  tipo: "ingreso" | "egreso";
  bancoNombre: string;
  moneda: "DOP" | "USD";
  fechaIso: string; // YYYY-MM-DD
  tipoCuentaCodigo: string;
  tipoCuentaNombre: string;
  monto: number;
  comision: number;
  impuesto: number;
  referencia: string | null;
  concepto: string;
  realizadoPor: string;
};

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatoMoneda(valor: number, moneda: "DOP" | "USD"): string {
  const simbolo = moneda === "USD" ? "US$" : "RD$";
  return `${simbolo} ${valor.toLocaleString("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Abre la ventana de impresión de forma síncrona (dentro del click/submit)
 * para que los navegadores no la bloqueen tras un Server Action asíncrono.
 */
export function abrirVentanaComprobanteBanco(): Window | null {
  if (typeof window === "undefined") return null;
  const ventana = window.open("", "_blank", "width=850,height=650");
  if (!ventana) return null;
  ventana.document.open();
  ventana.document.write(
    `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8" /><title>Comprobante bancario</title></head><body style="font-family:Arial,sans-serif;padding:24px;color:#000;background:#fff;">Generando comprobante...</body></html>`,
  );
  ventana.document.close();
  return ventana;
}

/**
 * Genera e imprime un comprobante bancario simple en blanco y negro que ocupa
 * únicamente la mitad superior de una hoja carta (<= 128mm).
 */
export function imprimirComprobanteBanco(
  datos: DatosComprobanteBanco,
  ventanaExistente?: Window | null,
): void {
  if (typeof window === "undefined") return;

  const titulo =
    datos.tipo === "ingreso"
      ? "COMPROBANTE DE INGRESO BANCARIO"
      : "COMPROBANTE DE EGRESO BANCARIO";
  const etiquetaTipoCuenta =
    datos.tipo === "ingreso" ? "Tipo de ingreso" : "Tipo de egreso";
  const fechaFormateada = formatearFechaDdMmYyyy(datos.fechaIso);
  const tieneCargos = datos.comision > 0 || datos.impuesto > 0;
  const totalOperacion =
    datos.tipo === "egreso"
      ? Math.round((datos.monto + datos.comision + datos.impuesto) * 100) / 100
      : Math.round((datos.monto - datos.comision - datos.impuesto) * 100) / 100;

  const filasCargos = [
    datos.comision > 0
      ? `<tr>
          <td class="etiqueta">Comisión bancaria:</td>
          <td class="monto">${escaparHtml(formatoMoneda(datos.comision, datos.moneda))}</td>
        </tr>`
      : "",
    datos.impuesto > 0
      ? `<tr>
          <td class="etiqueta">Impuesto por transferencia:</td>
          <td class="monto">${escaparHtml(formatoMoneda(datos.impuesto, datos.moneda))}</td>
        </tr>`
      : "",
    tieneCargos
      ? `<tr class="fila-total">
          <td class="etiqueta">${datos.tipo === "egreso" ? "Total debitado:" : "Neto acreditado:"}</td>
          <td class="monto">${escaparHtml(formatoMoneda(totalOperacion, datos.moneda))}</td>
        </tr>`
      : "",
  ].join("");

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escaparHtml(titulo)} · ${escaparHtml(datos.numero)}</title>
  <style>
    @page {
      size: letter portrait;
      margin: 10mm 14mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #000;
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      font-size: 11.5px;
      line-height: 1.35;
    }
    .hoja-mitad {
      width: 100%;
      max-height: 126mm;
      border: 1px solid #000;
      padding: 12px 16px 14px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-inside: avoid;
    }
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1.5px solid #000;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .institucion {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.4px;
      margin: 0;
    }
    .subtitulo {
      font-size: 11px;
      font-weight: 700;
      margin: 2px 0 0;
      text-transform: uppercase;
    }
    .meta {
      text-align: right;
      font-size: 11px;
    }
    .meta .numero {
      font-family: "Consolas", "Courier New", monospace;
      font-weight: 700;
      font-size: 12px;
    }
    table.detalle {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
    }
    table.detalle td {
      padding: 3.5px 4px;
      vertical-align: top;
      border-bottom: 1px solid #ccc;
    }
    table.detalle td.etiqueta {
      width: 30%;
      font-weight: 700;
      white-space: nowrap;
    }
    table.detalle td.valor {
      width: 70%;
    }
    table.detalle td.monto {
      text-align: right;
      font-family: "Consolas", "Courier New", monospace;
      font-weight: 700;
    }
    table.detalle tr.fila-total td {
      border-top: 1.5px solid #000;
      border-bottom: 1.5px solid #000;
      padding-top: 5px;
      padding-bottom: 5px;
    }
    .firma-bloque {
      margin-top: 26px;
      display: flex;
      justify-content: flex-start;
    }
    .firma {
      width: 240px;
      text-align: center;
    }
    .firma-linea {
      border-top: 1px solid #000;
      padding-top: 4px;
      font-weight: 700;
      font-size: 11px;
    }
    .firma-nombre {
      font-size: 10.5px;
      margin-top: 2px;
    }
    .corte {
      margin-top: 8mm;
      border-top: 1px dashed #888;
    }
    @media screen {
      body {
        padding: 18px;
        background: #f5f5f5;
      }
      .hoja-mitad {
        max-width: 720px;
        margin: 0 auto;
        background: #fff;
      }
      .corte {
        max-width: 720px;
        margin: 16px auto 0;
      }
    }
  </style>
</head>
<body>
  <div class="hoja-mitad">
    <div>
      <div class="encabezado">
        <div>
          <p class="institucion">FUNDACIÓN GLOBAL EFFECT</p>
          <p class="subtitulo">${escaparHtml(titulo)}</p>
        </div>
        <div class="meta">
          <div class="numero">No. ${escaparHtml(datos.numero)}</div>
          <div>Fecha: ${escaparHtml(fechaFormateada)}</div>
        </div>
      </div>

      <table class="detalle">
        <tr>
          <td class="etiqueta">Banco:</td>
          <td class="valor">${escaparHtml(datos.bancoNombre)} (${escaparHtml(datos.moneda)})</td>
        </tr>
        <tr>
          <td class="etiqueta">${escaparHtml(etiquetaTipoCuenta)}:</td>
          <td class="valor">${escaparHtml(datos.tipoCuentaCodigo)} · ${escaparHtml(datos.tipoCuentaNombre)}</td>
        </tr>
        <tr>
          <td class="etiqueta">Referencia:</td>
          <td class="valor">${escaparHtml(datos.referencia?.trim() || "—")}</td>
        </tr>
        <tr>
          <td class="etiqueta">Concepto:</td>
          <td class="valor">${escaparHtml(datos.concepto)}</td>
        </tr>
        <tr>
          <td class="etiqueta">Monto:</td>
          <td class="monto">${escaparHtml(formatoMoneda(datos.monto, datos.moneda))}</td>
        </tr>
        ${filasCargos}
      </table>
    </div>

    <div class="firma-bloque">
      <div class="firma">
        <div class="firma-linea">Realizado por</div>
        <div class="firma-nombre">${escaparHtml(datos.realizadoPor)}</div>
      </div>
    </div>
  </div>
  <div class="corte"></div>
  <script>
    window.addEventListener("load", function () {
      window.focus();
      window.print();
    });
  </script>
</body>
</html>`;

  const ventana = ventanaExistente ?? window.open("", "_blank", "width=850,height=650");
  if (!ventana) return;
  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
}

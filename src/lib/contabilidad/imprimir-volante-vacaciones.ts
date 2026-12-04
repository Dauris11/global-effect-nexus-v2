import { formatearFechaDdMmYyyy } from "./nomina-empleados";

export type DatosVolanteVacaciones = {
  numero: string;
  empleadoCodigo: string;
  empleadoNombre: string;
  empleadoDocumento: string;
  cargo: string;
  programa: string;
  salarioMensualBase: number;
  salarioDiario: number;
  fechaSalidaIso: string;
  fechaEntradaIso: string;
  diasHabiles: number;
  periodoLabel: string;
  cuentaBancariaNombre: string;
  montoBruto: number;
  deduccionAfp: number;
  deduccionSfs: number;
  totalTssEmpleado: number;
  netoPagar: number;
  estadoLabel: string;
  fechaEmisionIso: string;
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

function formatoRd(valor: number): string {
  return `RD$ ${valor.toLocaleString("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Genera e imprime el Volante de Pago Anticipado de Vacaciones en formato
 * institucional limpio (blanco y negro) con desglose de salario diario,
 * días hábiles, retenciones TSS, neto pagado y firmas de conformidad.
 */
export function imprimirVolanteVacaciones(datos: DatosVolanteVacaciones): void {
  if (typeof window === "undefined") return;

  const ventana = window.open("", "_blank", "width=880,height=720");
  if (!ventana) return;

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Volante de Vacaciones · ${escaparHtml(datos.numero)}</title>
  <style>
    @page {
      size: letter portrait;
      margin: 14mm 16mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #000;
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      font-size: 12px;
      line-height: 1.45;
    }
    .documento {
      max-width: 740px;
      margin: 0 auto;
      border: 1.5px solid #000;
      padding: 20px 24px;
    }
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1.5px solid #000;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .institucion {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.3px;
      text-transform: uppercase;
    }
    .subtitulo {
      font-size: 11px;
      margin-top: 2px;
    }
    .folio {
      text-align: right;
    }
    .folio-num {
      font-family: Consolas, "Courier New", monospace;
      font-size: 13px;
      font-weight: 700;
    }
    .titulo-doc {
      text-align: center;
      font-size: 13.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      margin: 0 0 14px;
    }
    .grilla {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
    }
    .grilla td {
      padding: 5px 8px;
      border: 1px solid #000;
      vertical-align: top;
    }
    .lbl {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      display: block;
      margin-bottom: 1px;
    }
    .val {
      font-weight: 600;
      font-size: 12px;
    }
    .mono {
      font-family: Consolas, "Courier New", monospace;
    }
    .tabla-calculo {
      width: 100%;
      border-collapse: collapse;
      margin-top: 4px;
      margin-bottom: 14px;
    }
    .tabla-calculo th, .tabla-calculo td {
      border: 1px solid #000;
      padding: 6px 10px;
    }
    .tabla-calculo th {
      text-align: left;
      font-size: 11px;
      text-transform: uppercase;
      background: #f3f3f3;
    }
    .derecha { text-align: right !important; }
    .fila-total td {
      font-weight: 700;
      font-size: 13px;
      background: #f3f3f3;
    }
    .nota {
      font-size: 10.5px;
      border: 1px dashed #000;
      padding: 8px 10px;
      margin-bottom: 28px;
    }
    .firmas {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 36px;
      margin-top: 26px;
    }
    .firma-box {
      text-align: center;
      padding-top: 6px;
      border-top: 1px solid #000;
      font-size: 11px;
    }
    .firma-nombre {
      font-weight: 600;
      margin-top: 2px;
    }
    @media print {
      .documento { border: 1.5px solid #000; }
    }
  </style>
</head>
<body>
  <div class="documento">
    <div class="encabezado">
      <div>
        <div class="institucion">Fundación Global Effect</div>
        <div class="subtitulo">Departamento de Contabilidad y Nómina · La Vega, República Dominicana</div>
      </div>
      <div class="folio">
        <div class="folio-num">${escaparHtml(datos.numero)}</div>
        <div>Fecha: <span class="mono">${escaparHtml(formatearFechaDdMmYyyy(datos.fechaEmisionIso))}</span></div>
        <div>Estado: <strong>${escaparHtml(datos.estadoLabel)}</strong></div>
      </div>
    </div>

    <h1 class="titulo-doc">Volante de Pago Anticipado de Vacaciones</h1>

    <table class="grilla">
      <tr>
        <td style="width:55%">
          <span class="lbl">Empleado</span>
          <span class="val">${escaparHtml(datos.empleadoNombre)}</span>
        </td>
        <td style="width:22%">
          <span class="lbl">Código</span>
          <span class="val mono">${escaparHtml(datos.empleadoCodigo)}</span>
        </td>
        <td style="width:23%">
          <span class="lbl">Cédula / Pasaporte</span>
          <span class="val mono">${escaparHtml(datos.empleadoDocumento)}</span>
        </td>
      </tr>
      <tr>
        <td>
          <span class="lbl">Cargo / Programa</span>
          <span class="val">${escaparHtml(datos.cargo)} · ${escaparHtml(datos.programa)}</span>
        </td>
        <td>
          <span class="lbl">Período de Nómina</span>
          <span class="val">${escaparHtml(datos.periodoLabel)}</span>
        </td>
        <td>
          <span class="lbl">Cuenta de Desembolso</span>
          <span class="val">${escaparHtml(datos.cuentaBancariaNombre)}</span>
        </td>
      </tr>
      <tr>
        <td>
          <span class="lbl">Fecha de Salida · Fecha de Entrada</span>
          <span class="val mono">${escaparHtml(formatearFechaDdMmYyyy(datos.fechaSalidaIso))} &rarr; ${escaparHtml(formatearFechaDdMmYyyy(datos.fechaEntradaIso))}</span>
        </td>
        <td>
          <span class="lbl">Días Hábiles</span>
          <span class="val mono">${datos.diasHabiles} días</span>
        </td>
        <td>
          <span class="lbl">Salario Base / Diario (÷ 23.83)</span>
          <span class="val mono">${escaparHtml(formatoRd(datos.salarioMensualBase))} / ${escaparHtml(formatoRd(datos.salarioDiario))}</span>
        </td>
      </tr>
    </table>

    <table class="tabla-calculo">
      <thead>
        <tr>
          <th>Concepto</th>
          <th class="derecha" style="width:28%">Monto (RD$)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Monto Bruto de Vacaciones (${datos.diasHabiles} días × ${escaparHtml(formatoRd(datos.salarioDiario))})</td>
          <td class="derecha mono">${escaparHtml(formatoRd(datos.montoBruto))}</td>
        </tr>
        <tr>
          <td>Retención AFP empleado (2.87%)</td>
          <td class="derecha mono">- ${escaparHtml(formatoRd(datos.deduccionAfp))}</td>
        </tr>
        <tr>
          <td>Retención SFS empleado (3.04%)</td>
          <td class="derecha mono">- ${escaparHtml(formatoRd(datos.deduccionSfs))}</td>
        </tr>
        <tr>
          <td><strong>Total Deducciones TSS</strong></td>
          <td class="derecha mono"><strong>- ${escaparHtml(formatoRd(datos.totalTssEmpleado))}</strong></td>
        </tr>
        <tr class="fila-total">
          <td>NETO A PAGAR ANTICIPADO</td>
          <td class="derecha mono">${escaparHtml(formatoRd(datos.netoPagar))}</td>
        </tr>
      </tbody>
    </table>

    <div class="nota">
      <strong>Nota contable:</strong> Este pago anticipado se deducirá automáticamente del salario bruto del período
      <strong>${escaparHtml(datos.periodoLabel)}</strong>. Las retenciones de TSS cobradas en este volante serán descontadas
      de la corrida mensual para evitar doble deducción, reportándose el salario base íntegro a la TSS (SUIR Plus).
    </div>

    <div class="firmas">
      <div class="firma-box">
        <div>Realizado por</div>
        <div class="firma-nombre">${escaparHtml(datos.realizadoPor)}</div>
      </div>
      <div class="firma-box">
        <div>Recibido conforme (Empleado)</div>
        <div class="firma-nombre">${escaparHtml(datos.empleadoNombre)}</div>
      </div>
    </div>
  </div>
  <script>
    window.addEventListener("load", function() {
      setTimeout(function() { window.print(); }, 180);
    });
  </script>
</body>
</html>`;

  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
}

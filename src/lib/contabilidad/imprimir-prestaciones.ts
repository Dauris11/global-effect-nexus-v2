import { formatearFechaDdMmYyyy } from "./nomina-empleados";
import type { CalculoPrestacionesOutput } from "./prestaciones";

const MESES_ES = [
  "ENERO",
  "FEBRERO",
  "MARZO",
  "ABRIL",
  "MAYO",
  "JUNIO",
  "JULIO",
  "AGOSTO",
  "SEPTIEMBRE",
  "OCTUBRE",
  "NOVIEMBRE",
  "DICIEMBRE",
];

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatoRD(valor: number): string {
  return `RD$${valor.toLocaleString("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export type DatosImpresionPrestaciones = {
  cedula: string;
  nombreSolicitante: string;
  empleador: string;
  fechaIngreso: string;
  fechaSalida: string;
  salarioActual: number;
  fechaEmisionIso: string;
  resultado: CalculoPrestacionesOutput;
};

/**
 * Abre una ventana limpia lista para imprimir o guardar en PDF con el mismo
 * formato institucional de `Prestaciones.pdf` (Ministerio de Trabajo RD).
 */
export function imprimirDocumentoPrestaciones(datos: DatosImpresionPrestaciones): void {
  const { resultado } = datos;
  const [anioEm, mesEm, diaEm] = datos.fechaEmisionIso.split("-");
  const mesNombre = MESES_ES[Math.max(0, Math.min(11, (Number(mesEm) || 1) - 1))];
  const diaTexto = String(Number(diaEm) || 1).padStart(2, "0");

  const tiempoLaborado = `${resultado.antiguedadAnios} ${resultado.antiguedadAnios === 1 ? "año" : "años"}, ${resultado.antiguedadMeses} ${resultado.antiguedadMeses === 1 ? "mes" : "meses"} y ${resultado.antiguedadDias} ${resultado.antiguedadDias === 1 ? "día" : "días"}`;
  const tiempoRegalia = `${resultado.mesesRegalia} ${resultado.mesesRegalia === 1 ? "mes" : "meses"} y ${resultado.diasRegalia} ${resultado.diasRegalia === 1 ? "día" : "días"}`;

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Impresión cálculo prestaciones</title>
  <style>
    @page { size: letter; margin: 18mm 18mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      color: #111;
      margin: 0;
      padding: 24px 32px;
      background: #fff;
      font-size: 13px;
      line-height: 1.45;
    }
    .encabezado { text-align: center; margin-bottom: 18px; }
    .encabezado h1 { font-size: 28px; font-weight: 500; margin: 4px 0 2px; }
    .encabezado h2 { font-size: 20px; font-weight: 400; margin: 0 0 18px; color: #222; }
    .subtitulo-banda {
      border-top: 1px solid #999;
      border-bottom: 1px solid #999;
      padding: 8px 0;
      text-align: center;
      font-size: 12px;
      color: #333;
      margin-bottom: 18px;
    }
    .tabla-datos {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
    }
    .tabla-datos td {
      padding: 4px 6px;
      vertical-align: top;
      font-size: 13px;
    }
    .tabla-datos td.etiqueta {
      font-weight: 700;
      width: 26%;
    }
    .tabla-datos td.valor {
      width: 28%;
    }
    .tabla-datos td.etiqueta-der {
      font-weight: 700;
      width: 24%;
    }
    .tabla-datos td.valor-der {
      width: 22%;
    }
    .titulo-seccion {
      border-top: 1px solid #999;
      border-bottom: 1px solid #999;
      padding: 10px 0;
      text-align: center;
      font-size: 22px;
      font-weight: 500;
      margin: 14px 0 20px;
    }
    .bloque-conceptos {
      width: 82%;
      margin: 0 auto 22px;
      border-collapse: collapse;
    }
    .bloque-conceptos td {
      padding: 3px 6px;
      font-size: 13px;
    }
    .bloque-conceptos td.etq {
      text-align: right;
      font-weight: 700;
      width: 58%;
    }
    .bloque-conceptos td.val {
      text-align: left;
      width: 42%;
      font-variant-numeric: tabular-nums;
    }
    .bloque-totales {
      text-align: center;
      margin: 18px 0 22px;
    }
    .bloque-totales .subtotal {
      font-size: 15px;
      margin: 4px 0;
    }
    .bloque-totales .subtotal strong { font-weight: 700; }
    .bloque-totales .navidad {
      font-size: 13px;
      margin: 4px 0 16px;
    }
    .bloque-totales .total-final {
      font-size: 22px;
      font-weight: 700;
      margin: 12px 0;
    }
    .nota {
      font-size: 10.5px;
      text-align: justify;
      color: #222;
      margin: 22px 0 14px;
      line-height: 1.4;
    }
    .fecha-emision {
      text-align: center;
      font-size: 11px;
      font-weight: 700;
      margin: 12px 0 42px;
      letter-spacing: 0.3px;
    }
    .firmas {
      display: flex;
      justify-content: space-between;
      gap: 48px;
      margin-top: 24px;
    }
    .firma {
      flex: 1;
      text-align: left;
      border-top: 1px solid #222;
      padding-top: 6px;
      font-size: 12.5px;
    }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="encabezado">
    <h1>República Dominicana</h1>
    <h2>${escaparHtml(datos.empleador || "Fundación Global Effect")}</h2>
  </div>

  <div class="subtitulo-banda">Cálculo Prestaciones Laborales y Derechos Adquiridos</div>

  <table class="tabla-datos">
    <tr>
      <td class="etiqueta">Cédula:</td>
      <td class="valor" colspan="3">${escaparHtml(datos.cedula || "—")}</td>
    </tr>
    <tr>
      <td class="etiqueta">Nombre del Solicitante:</td>
      <td class="valor" colspan="3">${escaparHtml((datos.nombreSolicitante || "—").toUpperCase())}</td>
    </tr>
    <tr>
      <td class="etiqueta">Lugar de Trabajo o Empleador:</td>
      <td class="valor" colspan="3">${escaparHtml((datos.empleador || "Fundación Global Effect").toUpperCase())}</td>
    </tr>
    <tr>
      <td class="etiqueta">Fecha de Ingreso:</td>
      <td class="valor">${escaparHtml(formatearFechaDdMmYyyy(datos.fechaIngreso))}</td>
      <td class="etiqueta-der">Fecha de Salida:</td>
      <td class="valor-der">${escaparHtml(formatearFechaDdMmYyyy(datos.fechaSalida))}</td>
    </tr>
    <tr>
      <td class="etiqueta">Tiempo Laborado:</td>
      <td class="valor" colspan="3">${escaparHtml(tiempoLaborado)}</td>
    </tr>
    <tr>
      <td class="etiqueta">Salario Promedio Mensual:</td>
      <td class="valor">${formatoRD(resultado.salarioPromedioMensual)}</td>
      <td class="etiqueta-der">Salario Promedio Diario:</td>
      <td class="valor-der">${formatoRD(resultado.salarioDiario)}</td>
    </tr>
    <tr>
      <td class="etiqueta">Salario Actual:</td>
      <td class="valor" colspan="3">${formatoRD(datos.salarioActual)} Mensual</td>
    </tr>
  </table>

  <div class="titulo-seccion">Prestaciones Laborales y Derechos Adquiridos</div>

  <table class="bloque-conceptos">
    <tr>
      <td class="etq">Salario Preaviso (art. 76 C.T.):</td>
      <td class="val">${formatoRD(resultado.montoPreaviso)} (${resultado.diasPreaviso} días)</td>
    </tr>
    <tr>
      <td class="etq">Cesantía (Art. 80 C.T. antes 29/05/1992):</td>
      <td class="val">RD$0.00</td>
    </tr>
    <tr>
      <td class="etq">Cesantía (Art. 80 C.T. después 29/05/1992):</td>
      <td class="val">${formatoRD(resultado.montoCesantia)} (${resultado.diasCesantia} días)</td>
    </tr>
    <tr>
      <td class="etq">Salario Vacaciones (art. 177 C.T.):</td>
      <td class="val">${formatoRD(resultado.montoVacaciones)} (${resultado.diasVacaciones} días)</td>
    </tr>
  </table>

  <div class="bloque-totales">
    <div class="subtotal"><strong>SubTotal a Recibir:</strong> ${formatoRD(resultado.subTotal)}</div>
    <div class="navidad"><strong>Salario Navidad (art.219 C.T.):</strong> ${formatoRD(resultado.montoRegaliaPascual)} (${escaparHtml(tiempoRegalia)})</div>
    <div class="total-final">Total a Recibir: ${formatoRD(resultado.totalLiquidacion)}</div>
  </div>

  <p class="nota">
    <strong>NOTA:</strong> ESTOS CÁLCULOS HAN SIDO REALIZADOS EN BASE A LAS INFORMACIONES SUMINISTRADAS POR LA PARTE INTERESADA.
    POR TANTO, LOS MISMOS NO SE IMPONEN A LA PARTE CONTRARIA NI AL JUEZ DE TRABAJO Y NO APLICAN EN LOS CASOS DE TRABAJADORAS
    PROTEGIDAS POR LA MATERNIDAD, TRABAJADORES PROTEGIDOS POR EL FUERO SINDICAL, TRABAJADORES CON VIH, NI PARA LOS DEMÁS CASOS
    EN LOS QUE LAS NORMAS LABORALES PROHIBEN LA TERMINACIÓN DEL CONTRATO DE TRABAJO.
  </p>

  <div class="fecha-emision">
    DADO A LOS ${diaTexto} DÍAS DEL MES DE ${mesNombre} DEL AÑO ${escaparHtml(anioEm || "")}
  </div>

  <div class="firmas">
    <div class="firma">Representante de la Fundación</div>
    <div class="firma">Solicitante / Empleado(a)</div>
  </div>

  <script>
    window.addEventListener("load", function () {
      window.focus();
      window.print();
    });
  </script>
</body>
</html>`;

  const ventana = window.open("", "_blank", "width=900,height=1050");
  if (!ventana) return;
  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
}

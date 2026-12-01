import { AZUL, AZUL_OSCURO, BLANCO, CORREO, TINTA } from "@/lib/paleta";

/**
 * Plantillas institucionales de correo electrónico.
 *
 * Los clientes de correo no soportan Tailwind ni variables CSS; todo estilo se
 * inyecta en línea usando la paleta oficial (`paleta.ts`) y todo texto variable
 * pasa por `escaparHtml`.
 */

export type IdiomaCorreo = "es" | "en";

const escaparHtml = (texto: string): string =>
  texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * URL pública del portal. Prioriza `NEXT_PUBLIC_SITE_URL`; si falta, usa la URL
 * de producción de Vercel o los encabezados de la petición actual.
 */
export function origenDelSitio(
  cabeceras?: { get(nombre: string): string | null } | null,
): string {
  const explicita = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/^["']+|["']+$/g, "").replace(/\/+$/, "");
  if (explicita) return explicita;

  const prodVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (prodVercel) return `https://${prodVercel.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;

  const previewVercel = process.env.VERCEL_URL?.trim();
  if (previewVercel) return `https://${previewVercel.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;

  const host = cabeceras?.get("host")?.trim();
  if (host) {
    const proto = cabeceras?.get("x-forwarded-proto")?.trim() || (host.includes("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }

  return "http://localhost:3000";
}

/** Construye una URL interna respetando `localePrefix: "as-needed"` (`es` sin prefijo, `en` con `/en`). */
export function urlConIdioma(ruta: string, idioma: IdiomaCorreo, origen: string): string {
  const base = origen.replace(/\/+$/, "");
  const limpia = ruta.startsWith("/") ? ruta : `/${ruta}`;
  if (idioma === "en" && !limpia.startsWith("/en/") && limpia !== "/en") {
    return `${base}/en${limpia}`;
  }
  return `${base}${limpia}`;
}

export type DetalleCorreo = { etiqueta: string; valor: string };

export function envolverPlantillaCorreo({
  idioma,
  categoria,
  titulo,
  saludo,
  parrafos,
  detalles,
  boton,
  enlaceAlterno,
  notaPie,
}: {
  idioma: IdiomaCorreo;
  categoria?: string;
  titulo: string;
  saludo: string;
  parrafos: string[];
  detalles?: DetalleCorreo[];
  boton?: { texto: string; url: string };
  enlaceAlterno?: string;
  notaPie?: string;
}): { html: string; texto: string } {
  const en = idioma === "en";
  const pieInstitucional =
    notaPie ??
    (en
      ? "Automated message from Portal GlobalEffect · Fundación Global Effect (La Vega, RD)."
      : "Mensaje automático de Portal GlobalEffect · Fundación Global Effect (La Vega, RD).");

  const filasDetallesHtml =
    detalles && detalles.length > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;border:1px solid ${CORREO.linea};border-radius:10px;border-collapse:separate;overflow:hidden;background:${CORREO.fondo};">
          ${detalles
            .map(
              (d) =>
                `<tr>
                  <td style="padding:10px 14px;font-size:13px;color:${CORREO.texto2};border-bottom:1px solid ${CORREO.linea};width:42%;">${escaparHtml(d.etiqueta)}</td>
                  <td style="padding:10px 14px;font-size:13px;font-weight:600;color:${TINTA};border-bottom:1px solid ${CORREO.linea};text-align:right;">${escaparHtml(d.valor)}</td>
                </tr>`,
            )
            .join("")}
        </table>`
      : "";

  const botonHtml = boton
    ? `<div style="margin:24px 0 8px;">
         <a href="${escaparHtml(boton.url)}" style="display:inline-block;background:${AZUL};color:${BLANCO};font-size:14px;font-weight:600;text-decoration:none;padding:12px 22px;border-radius:10px;">
           ${escaparHtml(boton.texto)}
         </a>
       </div>`
    : "";

  const alternoHtml = enlaceAlterno
    ? `<p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:${CORREO.texto2};word-break:break-all;">
         ${escaparHtml(en ? "If the button does not open, copy this link:" : "Si el botón no abre, copia este enlace:")}<br>
         <a href="${escaparHtml(enlaceAlterno)}" style="color:${AZUL_OSCURO};">${escaparHtml(enlaceAlterno)}</a>
       </p>`
    : "";

  const html = `<!doctype html>
<html lang="${idioma}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${CORREO.fondo};font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:${TINTA};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CORREO.fondo};padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${BLANCO};border:1px solid ${CORREO.linea};border-radius:14px;overflow:hidden;">
          <tr>
            <td style="height:4px;background:${AZUL};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:24px 28px 16px;border-bottom:1px solid ${CORREO.linea};">
              <div style="font-size:13px;font-weight:700;letter-spacing:0.04em;color:${AZUL_OSCURO};text-transform:uppercase;">
                Portal GlobalEffect
              </div>
              ${
                categoria
                  ? `<div style="margin-top:6px;display:inline-block;font-size:11px;font-weight:600;color:${AZUL_OSCURO};background:${CORREO.fondo};border:1px solid ${CORREO.linea};padding:3px 9px;border-radius:999px;">${escaparHtml(categoria)}</div>`
                  : ""
              }
              <h1 style="margin:12px 0 0;font-size:20px;line-height:1.3;font-weight:700;color:${TINTA};">
                ${escaparHtml(titulo)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;font-size:15px;line-height:1.6;color:${TINTA};">
              <p style="margin:0 0 14px;font-weight:600;">${escaparHtml(saludo)}</p>
              ${parrafos
                .map(
                  (p) =>
                    `<p style="margin:0 0 14px;color:${TINTA};">${escaparHtml(p).replace(/\n/g, "<br>")}</p>`,
                )
                .join("")}
              ${filasDetallesHtml}
              ${botonHtml}
              ${alternoHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background:${CORREO.fondo};border-top:1px solid ${CORREO.linea};font-size:12px;line-height:1.5;color:${CORREO.texto2};">
              ${escaparHtml(pieInstitucional)}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textoPartes: string[] = [titulo, "", saludo, "", ...parrafos];
  if (detalles && detalles.length > 0) {
    textoPartes.push("", ...detalles.map((d) => `- ${d.etiqueta}: ${d.valor}`));
  }
  if (boton) {
    textoPartes.push("", `${boton.texto}: ${boton.url}`);
  }
  if (enlaceAlterno && enlaceAlterno !== boton?.url) {
    textoPartes.push(enlaceAlterno);
  }
  textoPartes.push("", "---", pieInstitucional);

  return { html, texto: textoPartes.join("\n") };
}

export function armarCorreoBienvenida({
  nombre,
  correo,
  rolEtiqueta,
  enlaceAcceso,
  enlaceClave,
  esEstudiante = false,
  idioma = "es",
}: {
  nombre: string;
  correo: string;
  rolEtiqueta?: string;
  enlaceAcceso: string;
  enlaceClave?: string | null;
  esEstudiante?: boolean;
  idioma?: IdiomaCorreo;
}): { asunto: string; html: string; texto: string } {
  const en = idioma === "en";
  const asunto = en
    ? "Welcome to Portal GlobalEffect"
    : "Te damos la bienvenida al Portal GlobalEffect";

  const parrafos = esEstudiante
    ? [
        en
          ? "Fundación Global Effect has enabled your student portal access. From here you can view your scholarship, Global Effect 360 classes, assignments, grades, transportation, and requests."
          : "La Fundación Global Effect habilitó tu acceso al portal del estudiante. Desde aquí podrás consultar tu beca, tus clases de Global Effect 360, entregas, calificaciones, transporte y solicitudes.",
        en
          ? enlaceClave
            ? "To get started, choose your personal password using the button below:"
            : "You can sign in using your institutional or Google account at the portal link below:"
          : enlaceClave
            ? "Para comenzar, elige tu contraseña personal con el siguiente botón:"
            : "Puedes entrar con tu cuenta de Google o con la credencial compartida por administración:",
      ]
    : [
        en
          ? "Your account on Portal GlobalEffect (Fundación Global Effect's institutional platform) has been created."
          : "Se creó tu cuenta en Portal GlobalEffect, la plataforma institucional de la Fundación Global Effect.",
        en
          ? enlaceClave
            ? "Set your personal password using the button below to activate your access (you can also sign in with Google if your email uses Google Workspace)."
            : "You can sign in using your Google Workspace account or the temporary password provided by Administration."
          : enlaceClave
            ? "Elige tu contraseña personal con el siguiente botón para activar tu acceso (también puedes entrar con Google si tu correo es de Google Workspace)."
            : "Puedes entrar con tu cuenta de Google Workspace o con la contraseña temporal entregada por Administración.",
      ];

  const detalles: DetalleCorreo[] = [
    { etiqueta: en ? "Email" : "Correo de acceso", valor: correo },
    ...(rolEtiqueta ? [{ etiqueta: en ? "Assigned role" : "Rol asignado", valor: rolEtiqueta }] : []),
  ];

  const urlBoton = enlaceClave || enlaceAcceso;
  const textoBoton = enlaceClave
    ? en
      ? "Set my password"
      : "Elegir mi contraseña"
    : en
      ? "Open Portal GlobalEffect"
      : "Entrar al Portal GlobalEffect";

  const { html, texto } = envolverPlantillaCorreo({
    idioma,
    categoria: en ? "Account access" : "Acceso al portal",
    titulo: asunto,
    saludo: en ? `Hello ${nombre},` : `Hola ${nombre},`,
    parrafos,
    detalles,
    boton: { texto: textoBoton, url: urlBoton },
    enlaceAlterno: urlBoton,
    notaPie: en
      ? "If you were not expecting this invitation, you can safely ignore this message."
      : "Si no esperabas esta invitación, puedes ignorar este correo con tranquilidad.",
  });

  return { asunto, html, texto };
}

export function armarCorreoRecuperacion({
  nombre,
  enlace,
  idioma = "es",
}: {
  nombre: string;
  enlace: string;
  idioma?: IdiomaCorreo;
}): { asunto: string; html: string; texto: string } {
  const en = idioma === "en";
  const asunto = en
    ? "Reset your Portal GlobalEffect password"
    : "Restablece tu contraseña en Portal GlobalEffect";

  const { html, texto } = envolverPlantillaCorreo({
    idioma,
    categoria: en ? "Security" : "Seguridad",
    titulo: asunto,
    saludo: en ? `Hello ${nombre},` : `Hola ${nombre},`,
    parrafos: [
      en
        ? "We received a request to set a new password for your Portal GlobalEffect account."
        : "Recibimos una solicitud para elegir una contraseña nueva en tu cuenta de Portal GlobalEffect.",
      en
        ? "Click the button below to create a new password. This link works only once and expires automatically."
        : "Pulsa el botón de abajo para crear una contraseña nueva. Este enlace funciona una sola vez y vence automáticamente.",
    ],
    boton: {
      texto: en ? "Create new password" : "Crear nueva contraseña",
      url: enlace,
    },
    enlaceAlterno: enlace,
    notaPie: en
      ? "If you did not request a password reset, you can ignore this email; your current password remains unchanged."
      : "Si no solicitaste este cambio, ignora este correo; tu contraseña actual sigue intacta.",
  });

  return { asunto, html, texto };
}

export function armarCorreoReinicioAcceso({
  nombre,
  enlace,
  idioma = "es",
}: {
  nombre: string;
  enlace: string;
  idioma?: IdiomaCorreo;
}): { asunto: string; html: string; texto: string } {
  const en = idioma === "en";
  const asunto = en
    ? "Your Portal GlobalEffect access was reset"
    : "Se reinició tu acceso a Portal GlobalEffect";

  const { html, texto } = envolverPlantillaCorreo({
    idioma,
    categoria: en ? "Access reset" : "Reinicio de acceso",
    titulo: asunto,
    saludo: en ? `Hello ${nombre},` : `Hola ${nombre},`,
    parrafos: [
      en
        ? "An administrator has reset your Portal GlobalEffect access."
        : "Un administrador reinició tu acceso a Portal GlobalEffect.",
      en
        ? "Use the one-time button below to set your own password directly:"
        : "Usa el botón de abajo (válido para un solo uso) para elegir tu propia contraseña directamente:",
    ],
    boton: {
      texto: en ? "Set my password" : "Elegir mi contraseña",
      url: enlace,
    },
    enlaceAlterno: enlace,
  });

  return { asunto, html, texto };
}

const formatoMoneda = (monto: number, idioma: IdiomaCorreo): string =>
  `RD$ ${monto.toLocaleString(idioma === "en" ? "en-US" : "es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export function armarCorreoVolanteNomina({
  empleadoNombre,
  codigoEmpleado,
  cargo,
  departamento,
  nominaCodigo,
  periodoLabel,
  fechaCorte,
  fechaPago,
  salarioBase,
  totalDevengado,
  afp,
  sfs,
  isr,
  otrasDeducciones,
  totalDeducciones,
  netoPagar,
  bancoNombre,
  ultimosDigitosCuenta,
  enlacePortal,
  idioma = "es",
}: {
  empleadoNombre: string;
  codigoEmpleado: string;
  cargo: string;
  departamento: string;
  nominaCodigo: string;
  periodoLabel: string;
  fechaCorte: string;
  fechaPago: string;
  salarioBase: number;
  totalDevengado: number;
  afp: number;
  sfs: number;
  isr: number;
  otrasDeducciones: number;
  totalDeducciones: number;
  netoPagar: number;
  bancoNombre?: string | null;
  ultimosDigitosCuenta?: string | null;
  enlacePortal: string;
  idioma?: IdiomaCorreo;
}): { asunto: string; html: string; texto: string } {
  const en = idioma === "en";
  const asunto = en
    ? `Payslip ${nominaCodigo} · ${periodoLabel}`
    : `Volante de pago ${nominaCodigo} · ${periodoLabel}`;

  const cuentaTexto =
    bancoNombre || ultimosDigitosCuenta
      ? [bancoNombre, ultimosDigitosCuenta ? `****${ultimosDigitosCuenta}` : null]
          .filter(Boolean)
          .join(" · ")
      : null;

  const detalles: DetalleCorreo[] = [
    { etiqueta: en ? "Employee" : "Colaborador", valor: `${empleadoNombre} (${codigoEmpleado})` },
    { etiqueta: en ? "Role / Department" : "Cargo / Departamento", valor: `${cargo} · ${departamento}` },
    { etiqueta: en ? "Payroll period" : "Período", valor: `${nominaCodigo} · ${periodoLabel}` },
    { etiqueta: en ? "Cutoff / Pay date" : "Corte / Fecha de pago", valor: `${fechaCorte} → ${fechaPago}` },
    { etiqueta: en ? "Base monthly salary" : "Salario base mensual", valor: formatoMoneda(salarioBase, idioma) },
    { etiqueta: en ? "Gross earnings" : "Total devengado", valor: formatoMoneda(totalDevengado, idioma) },
    { etiqueta: "AFP", valor: `-${formatoMoneda(afp, idioma)}` },
    { etiqueta: "SFS", valor: `-${formatoMoneda(sfs, idioma)}` },
    { etiqueta: "ISR", valor: `-${formatoMoneda(isr, idioma)}` },
    ...(otrasDeducciones > 0
      ? [{ etiqueta: en ? "Other deductions" : "Otras deducciones", valor: `-${formatoMoneda(otrasDeducciones, idioma)}` }]
      : []),
    { etiqueta: en ? "Total deductions" : "Total deducciones", valor: `-${formatoMoneda(totalDeducciones, idioma)}` },
    { etiqueta: en ? "Net pay" : "Neto a pagar", valor: formatoMoneda(netoPagar, idioma) },
    ...(cuentaTexto ? [{ etiqueta: en ? "Disbursement account" : "Cuenta de abono", valor: cuentaTexto }] : []),
  ];

  const { html, texto } = envolverPlantillaCorreo({
    idioma,
    categoria: en ? "Payroll · Finance" : "Nómina · Contabilidad",
    titulo: asunto,
    saludo: en ? `Hello ${empleadoNombre},` : `Hola ${empleadoNombre},`,
    parrafos: [
      en
        ? `Payroll ${nominaCodigo} has been processed and paid. Here is the summary of your payslip:`
        : `La nómina ${nominaCodigo} ha sido procesada y pagada. Aquí tienes el desglose de tu volante de pago:`,
    ],
    detalles,
    boton: {
      texto: en ? "Open Portal GlobalEffect" : "Ir al Portal GlobalEffect",
      url: enlacePortal,
    },
    notaPie: en
      ? "Confidential payroll receipt issued by Accounting & Finance · Fundación Global Effect."
      : "Comprobante confidencial emitido por Contabilidad y Finanzas · Fundación Global Effect.",
  });

  return { asunto, html, texto };
}

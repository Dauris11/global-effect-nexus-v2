import { AZUL, AZUL_OSCURO, BLANCO, CORREO, TINTA } from "@/lib/paleta";

/**
 * Plantillas institucionales de correo electrónico.
 *
 * Los clientes de correo no soportan Tailwind ni variables CSS; todo estilo se
 * inyecta en línea usando la paleta oficial (`paleta.ts`) y todo texto variable
 * pasa por `escaparHtml`.
 */

export type IdiomaCorreo = "es" | "en";

const FUENTE_SANS =
  "'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const FUENTE_MONO =
  "'IBM Plex Mono','SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace";

const escaparHtml = (texto: string): string =>
  texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * Limpia comillas simples o dobles sobrantes alrededor de variables de entorno
 * copiadas desde paneles como Vercel o `.env`.
 */
export const limpiarEnv = (valor: string | undefined): string =>
  (valor ?? "").trim().replace(/^["']+|["']+$/g, "").trim();

/** Desde dónde escribe el portal. */
export const remitenteDelPortal = (): string => limpiarEnv(process.env.RESEND_FROM) || "Portal GlobalEffect <onboarding@resend.dev>";

/**
 * URL pública del portal. Prioriza `NEXT_PUBLIC_SITE_URL`; si falta, usa la URL
 * de producción de Vercel o los encabezados de la petición actual.
 */
export function origenDelSitio(
  cabeceras?: { get(nombre: string): string | null } | null,
): string {
  const explicita = limpiarEnv(process.env.NEXT_PUBLIC_SITE_URL).replace(/\/+$/, "");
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

/**
 * URL del logotipo PNG institucional para correos (los clientes como Outlook no
 * cargan WebP ni SVG de forma fiable). Si se prueba en local pero existe URL de
 * producción en Vercel, apunta a la pública para que Gmail/Apple Mail la carguen.
 */
export function urlLogoCorreo(origen?: string): string {
  const base = (origen || origenDelSitio()).replace(/\/+$/, "");
  if (/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(base)) {
    const prodVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
    if (prodVercel) {
      return `https://${prodVercel.replace(/^https?:\/\//, "").replace(/\/+$/, "")}/logo-email.png`;
    }
  }
  return `${base}/logo-email.png`;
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

export type DetalleCorreo = { etiqueta: string; valor: string; mono?: boolean };

export type CodigoCorreo = {
  etiqueta: string;
  valor: string;
  ayuda?: string;
  enlaceManual?: { texto: string; url: string };
};

export function envolverPlantillaCorreo({
  idioma,
  logoUrl,
  categoria,
  titulo,
  saludo,
  parrafos,
  codigo,
  detalles,
  boton,
  enlaceAlterno,
  notaPie,
}: {
  idioma: IdiomaCorreo;
  logoUrl?: string;
  categoria?: string;
  titulo: string;
  saludo: string;
  parrafos: string[];
  codigo?: CodigoCorreo;
  detalles?: DetalleCorreo[];
  boton?: { texto: string; url: string };
  enlaceAlterno?: string;
  notaPie?: string;
}): { html: string; texto: string } {
  const en = idioma === "en";
  const logoFinal = logoUrl || urlLogoCorreo();
  const pieInstitucional =
    notaPie ??
    (en
      ? "Automated message from Portal GlobalEffect · Fundación Global Effect (La Vega, RD)."
      : "Mensaje automático de Portal GlobalEffect · Fundación Global Effect (La Vega, RD).");

  const codigoHtml = codigo
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 22px;background:${CORREO.fondo};border:1.5px dashed ${AZUL};border-radius:12px;">
        <tr>
          <td align="center" style="padding:20px 18px;">
            <div style="font-family:${FUENTE_SANS};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${AZUL_OSCURO};margin-bottom:10px;">
              ${escaparHtml(codigo.etiqueta)}
            </div>
            <div style="display:inline-block;background:${BLANCO};border:1px solid ${CORREO.linea};border-radius:10px;padding:12px 22px;font-family:${FUENTE_MONO};font-size:26px;font-weight:700;letter-spacing:0.22em;color:${AZUL_OSCURO};user-select:all;-webkit-user-select:all;">
              ${escaparHtml(codigo.valor)}
            </div>
            ${
              codigo.ayuda
                ? `<p style="margin:10px 0 0;font-family:${FUENTE_SANS};font-size:12px;line-height:1.5;color:${CORREO.texto2};">${escaparHtml(codigo.ayuda)}</p>`
                : ""
            }
            ${
              codigo.enlaceManual
                ? `<div style="margin-top:14px;">
                     <a href="${escaparHtml(codigo.enlaceManual.url)}" style="display:inline-block;background:${BLANCO};color:${AZUL_OSCURO};border:1px solid ${AZUL};font-family:${FUENTE_SANS};font-size:13px;font-weight:600;text-decoration:none;padding:9px 16px;border-radius:8px;">
                       ${escaparHtml(codigo.enlaceManual.texto)}
                     </a>
                   </div>`
                : ""
            }
          </td>
        </tr>
      </table>`
    : "";

  const filasDetallesHtml =
    detalles && detalles.length > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;border:1px solid ${CORREO.linea};border-radius:12px;border-collapse:separate;overflow:hidden;background:${CORREO.fondo};">
          ${detalles
            .map(
              (d) =>
                `<tr>
                  <td style="padding:11px 15px;font-family:${FUENTE_SANS};font-size:13px;color:${CORREO.texto2};border-bottom:1px solid ${CORREO.linea};width:44%;">${escaparHtml(d.etiqueta)}</td>
                  <td style="padding:11px 15px;font-family:${d.mono ? FUENTE_MONO : FUENTE_SANS};font-size:13px;font-weight:600;color:${TINTA};border-bottom:1px solid ${CORREO.linea};text-align:right;font-variant-numeric:tabular-nums;">${escaparHtml(d.valor)}</td>
                </tr>`,
            )
            .join("")}
        </table>`
      : "";

  const botonHtml = boton
    ? `<div style="margin:24px 0 10px;">
         <a href="${escaparHtml(boton.url)}" style="display:inline-block;background:${AZUL};color:${BLANCO};font-family:${FUENTE_SANS};font-size:14px;font-weight:600;letter-spacing:0.01em;text-decoration:none;padding:13px 24px;border-radius:10px;">
           ${escaparHtml(boton.texto)}
         </a>
       </div>`
    : "";

  const alternoHtml = enlaceAlterno
    ? `<p style="margin:14px 0 0;font-family:${FUENTE_SANS};font-size:12px;line-height:1.55;color:${CORREO.texto2};word-break:break-all;">
         ${escaparHtml(en ? "If the button does not open, copy this link:" : "Si el botón no abre, copia este enlace:")}<br>
         <a href="${escaparHtml(enlaceAlterno)}" style="color:${AZUL_OSCURO};font-family:${FUENTE_MONO};font-size:11px;">${escaparHtml(enlaceAlterno)}</a>
       </p>`
    : "";

  const html = `<!doctype html>
<html lang="${idioma}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap">
  <style>@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');</style>
</head>
<body style="margin:0;padding:0;background:${CORREO.fondo};font-family:${FUENTE_SANS};color:${TINTA};-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CORREO.fondo};padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${BLANCO};border:1px solid ${CORREO.linea};border-radius:16px;overflow:hidden;">
          <tr>
            <td style="height:5px;background:${AZUL};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:26px 30px 20px;border-bottom:1px solid ${CORREO.linea};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="left" valign="middle">
                    <img src="${escaparHtml(logoFinal)}" alt="Fundación Global Effect · Portal GlobalEffect" width="176" height="38" style="display:block;height:38px;width:auto;border:0;font-family:${FUENTE_SANS};font-size:14px;font-weight:700;color:${AZUL_OSCURO};" />
                  </td>
                  <td align="right" valign="middle">
                    ${
                      categoria
                        ? `<span style="display:inline-block;font-family:${FUENTE_SANS};font-size:11px;font-weight:600;color:${AZUL_OSCURO};background:${CORREO.fondo};border:1px solid ${CORREO.linea};padding:4px 10px;border-radius:999px;white-space:nowrap;">${escaparHtml(categoria)}</span>`
                        : ""
                    }
                  </td>
                </tr>
              </table>
              <h1 style="margin:18px 0 0;font-family:${FUENTE_SANS};font-size:21px;line-height:1.3;font-weight:700;letter-spacing:-0.01em;color:${TINTA};">
                ${escaparHtml(titulo)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 30px;font-family:${FUENTE_SANS};font-size:15px;line-height:1.65;color:${TINTA};">
              <p style="margin:0 0 14px;font-weight:600;color:${TINTA};">${escaparHtml(saludo)}</p>
              ${parrafos
                .map(
                  (p) =>
                    `<p style="margin:0 0 14px;color:${TINTA};">${escaparHtml(p).replace(/\n/g, "<br>")}</p>`,
                )
                .join("")}
              ${codigoHtml}
              ${filasDetallesHtml}
              ${botonHtml}
              ${alternoHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 30px;background:${CORREO.fondo};border-top:1px solid ${CORREO.linea};font-family:${FUENTE_SANS};font-size:12px;line-height:1.55;color:${CORREO.texto2};">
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
  if (codigo) {
    textoPartes.push("", `${codigo.etiqueta}: ${codigo.valor}`);
    if (codigo.enlaceManual) {
      textoPartes.push(`${codigo.enlaceManual.texto}: ${codigo.enlaceManual.url}`);
    }
  }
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
  codigoOtp,
  enlaceCodigo,
  logoUrl,
  esEstudiante = false,
  idioma = "es",
}: {
  nombre: string;
  correo: string;
  rolEtiqueta?: string;
  enlaceAcceso: string;
  enlaceClave?: string | null;
  codigoOtp?: string | null;
  enlaceCodigo?: string | null;
  logoUrl?: string;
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
            ? "To get started, choose your personal password using the button below or the verification code:"
            : "You can sign in using your institutional or Google account at the portal link below:"
          : enlaceClave
            ? "Para comenzar, elige tu contraseña personal con el botón de abajo o usando tu código de verificación:"
            : "Puedes entrar con tu cuenta de Google o con la credencial compartida por administración:",
      ]
    : [
        en
          ? "Your account on Portal GlobalEffect (Fundación Global Effect's institutional platform) has been created."
          : "Se creó tu cuenta en Portal GlobalEffect, la plataforma institucional de la Fundación Global Effect.",
        en
          ? enlaceClave
            ? "Set your personal password with the button below or with the verification code (you can also sign in with Google if your email uses Google Workspace)."
            : "You can sign in using your Google Workspace account or the temporary password provided by Administration."
          : enlaceClave
            ? "Elige tu contraseña personal con el botón de abajo o usando tu código de verificación (también puedes entrar con Google si tu correo es de Google Workspace)."
            : "Puedes entrar con tu cuenta de Google Workspace o con la contraseña temporal entregada por Administración.",
      ];

  const detalles: DetalleCorreo[] = [
    { etiqueta: en ? "Email" : "Correo de acceso", valor: correo, mono: true },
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

  const codigo: CodigoCorreo | undefined = codigoOtp
    ? {
        etiqueta: en ? "Verification code" : "Código de verificación",
        valor: codigoOtp,
        ayuda: en
          ? "Tap or click the code to select it if the direct button expired."
          : "Toca o haz clic sobre el código para seleccionarlo si prefieres ingresarlo a mano.",
        ...(enlaceCodigo
          ? {
              enlaceManual: {
                texto: en ? "Enter code in portal" : "Ingresar código en el portal",
                url: enlaceCodigo,
              },
            }
          : {}),
      }
    : undefined;

  const { html, texto } = envolverPlantillaCorreo({
    idioma,
    logoUrl,
    categoria: en ? "Account access" : "Acceso al portal",
    titulo: asunto,
    saludo: en ? `Hello ${nombre},` : `Hola ${nombre},`,
    parrafos,
    codigo,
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
  codigoOtp,
  enlaceCodigo,
  logoUrl,
  idioma = "es",
}: {
  nombre: string;
  enlace: string;
  codigoOtp?: string | null;
  enlaceCodigo?: string | null;
  logoUrl?: string;
  idioma?: IdiomaCorreo;
}): { asunto: string; html: string; texto: string } {
  const en = idioma === "en";
  const asunto = en
    ? "Reset your Portal GlobalEffect password"
    : "Restablece tu contraseña en Portal GlobalEffect";

  const codigo: CodigoCorreo | undefined = codigoOtp
    ? {
        etiqueta: en ? "One-time verification code" : "Código de verificación de un solo uso",
        valor: codigoOtp,
        ayuda: en
          ? "Click the code to select it. Use it if your email scanner already opened the direct button."
          : "Haz clic en el código para seleccionarlo completo. Úsalo si tu correo abrió el enlace automáticamente.",
        ...(enlaceCodigo
          ? {
              enlaceManual: {
                texto: en ? "Use this code in the portal" : "Ingresar este código en el portal",
                url: enlaceCodigo,
              },
            }
          : {}),
      }
    : undefined;

  const { html, texto } = envolverPlantillaCorreo({
    idioma,
    logoUrl,
    categoria: en ? "Security" : "Seguridad",
    titulo: asunto,
    saludo: en ? `Hello ${nombre},` : `Hola ${nombre},`,
    parrafos: [
      en
        ? "We received a request to set a new password for your Portal GlobalEffect account."
        : "Recibimos una solicitud para elegir una contraseña nueva en tu cuenta de Portal GlobalEffect.",
      en
        ? "Click the button below to create your new password immediately, or use the one-time verification code:"
        : "Pulsa el botón de abajo para crear tu nueva contraseña al instante, o utiliza tu código de verificación:",
    ],
    codigo,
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
  codigoOtp,
  enlaceCodigo,
  logoUrl,
  idioma = "es",
}: {
  nombre: string;
  enlace: string;
  codigoOtp?: string | null;
  enlaceCodigo?: string | null;
  logoUrl?: string;
  idioma?: IdiomaCorreo;
}): { asunto: string; html: string; texto: string } {
  const en = idioma === "en";
  const asunto = en
    ? "Your Portal GlobalEffect access was reset"
    : "Se reinició tu acceso a Portal GlobalEffect";

  const codigo: CodigoCorreo | undefined = codigoOtp
    ? {
        etiqueta: en ? "One-time verification code" : "Código de verificación de un solo uso",
        valor: codigoOtp,
        ayuda: en
          ? "Click the code to select it and enter it in the portal."
          : "Haz clic en el código para seleccionarlo e ingresarlo en el portal.",
        ...(enlaceCodigo
          ? {
              enlaceManual: {
                texto: en ? "Enter code in portal" : "Ingresar código en el portal",
                url: enlaceCodigo,
              },
            }
          : {}),
      }
    : undefined;

  const { html, texto } = envolverPlantillaCorreo({
    idioma,
    logoUrl,
    categoria: en ? "Access reset" : "Reinicio de acceso",
    titulo: asunto,
    saludo: en ? `Hello ${nombre},` : `Hola ${nombre},`,
    parrafos: [
      en
        ? "An administrator has reset your Portal GlobalEffect access."
        : "Un administrador reinició tu acceso a Portal GlobalEffect.",
      en
        ? "Use the one-time button below or the verification code to set your own password directly:"
        : "Usa el botón de abajo (válido para un solo uso) o tu código de verificación para elegir tu contraseña:",
    ],
    codigo,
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
  logoUrl,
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
  logoUrl?: string;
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
    { etiqueta: en ? "Payroll period" : "Período", valor: `${nominaCodigo} · ${periodoLabel}`, mono: true },
    { etiqueta: en ? "Cutoff / Pay date" : "Corte / Fecha de pago", valor: `${fechaCorte} → ${fechaPago}`, mono: true },
    { etiqueta: en ? "Base monthly salary" : "Salario base mensual", valor: formatoMoneda(salarioBase, idioma), mono: true },
    { etiqueta: en ? "Gross earnings" : "Total devengado", valor: formatoMoneda(totalDevengado, idioma), mono: true },
    { etiqueta: "AFP", valor: `-${formatoMoneda(afp, idioma)}`, mono: true },
    { etiqueta: "SFS", valor: `-${formatoMoneda(sfs, idioma)}`, mono: true },
    { etiqueta: "ISR", valor: `-${formatoMoneda(isr, idioma)}`, mono: true },
    ...(otrasDeducciones > 0
      ? [{ etiqueta: en ? "Other deductions" : "Otras deducciones", valor: `-${formatoMoneda(otrasDeducciones, idioma)}`, mono: true }]
      : []),
    { etiqueta: en ? "Total deductions" : "Total deducciones", valor: `-${formatoMoneda(totalDeducciones, idioma)}`, mono: true },
    { etiqueta: en ? "Net pay" : "Neto a pagar", valor: formatoMoneda(netoPagar, idioma), mono: true },
    ...(cuentaTexto ? [{ etiqueta: en ? "Disbursement account" : "Cuenta de abono", valor: cuentaTexto, mono: true }] : []),
  ];

  const { html, texto } = envolverPlantillaCorreo({
    idioma,
    logoUrl,
    categoria: en ? "Payroll · Finance" : "Nómina · Contabilidad",
    titulo: asunto,
    saludo: en ? `Hello ${empleadoNombre},` : `Hola ${empleadoNombre},`,
    parrafos: [
      en
        ? `Payroll ${nominaCodigo} has been processed and paid. Here is the summary of your payslip:`
        : `La nómina ${nominaCodigo} ha sido procesada y pagada. Aquí tienes el desglose de tu volante de pago:`,
    ],
    codigo: {
      etiqueta: en ? "Payroll reference" : "Código de comprobante",
      valor: nominaCodigo,
      ayuda: en
        ? `Net paid on ${fechaPago}: ${formatoMoneda(netoPagar, idioma)}`
        : `Neto acreditado el ${fechaPago}: ${formatoMoneda(netoPagar, idioma)}`,
    },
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

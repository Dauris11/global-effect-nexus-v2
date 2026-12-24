/**
 * El reloj del portal: llama a `/api/cron/correos` cada minuto (correos atrasados y avisos al teléfono) y una vez al día
 * (reportes programados y limpieza). El trabajo lo hace el portal en Vercel; aquí solo vive la hora.
 * Publicarlo: `docs/referencia/cloudflare.md` · Automatizaciones.
 */
const DIARIO = "0 12 * * *";

const reloj = {
  async scheduled(evento, env) {
    const url = new URL("/api/cron/correos", env.PORTAL_URL);

    if (evento.cron !== DIARIO) url.searchParams.set("rapido", "1");
    // Sin seguir redirecciones: una dirección mal puesta mandaría el secreto a la pantalla de entrada o a otro sitio.
    const r = await fetch(url, { headers: { Authorization: `Bearer ${env.CRON_SECRET}` }, redirect: "manual" });

    // Un error lanzado queda marcado como fallo en el panel de Cloudflare; uno callado, no.
    if (!r.ok) throw new Error(`El portal respondió ${r.status}`);
  },
};

export default reloj;

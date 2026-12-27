# Publicar en Cloudflare

**Decisión (24 dic 2026): el portal se queda en Vercel.** Vercel es solo el hosting, Supabase la base, Cloudflare la IA, la voz, el video y las
automatizaciones, y Resend los correos. Lo de esta página para publicar el portal en Cloudflare queda como plan B, preparado y sin publicar.

## Un solo código

No hay una copia del portal para Cloudflare. `scripts/cloudflare.mjs` toma el código de este repositorio, lo pone en una
carpeta temporal con los paquetes que pide Cloudflare y lo compila allí. Un cambio hecho en `src/` sirve para los dos sitios.

| Archivo de `cloudflare/` | Para qué |
|---|---|
| `vite.config.ts` | Cambia, solo en esta compilación, las piezas que Cloudflare no admite |
| `cloudflare.config.ts` | Nombre del sitio, conexión a la base y lista de secretos (nombres, nunca valores) |
| `paquetes.json` | Versiones exactas que se probaron |
| `pg.ts` | Conexión a la base por petición, a través de Hyperdrive |
| `sharp.ts` | Imágenes con Cloudflare Images en vez de `sharp` |
| `sin-canvas.ts` | Un PDF subido a Habitudes se queda sin miniatura de portada |
| `claves.mjs` | Qué claves de `.env.local` viajan a Cloudflare |
| `archivos.ts` | Lee los archivos de `public/`, que allí no están en disco |

## Probar en local

```bash
npm run cloudflare            # comprueba que compila
npm run cloudflare -- abrir   # lo abre en http://localhost:3130 con la base de datos real
```

Conviene hacerlo después de agregar un paquete nuevo: los que traen código nativo no funcionan en Cloudflare.

## Publicar, cuando se decida

Los pasos 1, 2 y 5 los hace el dueño de la cuenta. Ninguno se ha ejecutado todavía.

1. En el panel de Cloudflare, crear una conexión Hyperdrive con la `DATABASE_URL` de `.env.local` y guardar su identificador en ese
   mismo archivo: `HYPERDRIVE_ID=…`.
2. `npm run cloudflare -- entrar` y autorizar en el navegador.
3. `npm run cloudflare -- ensayar`: compila y revisa todo sin subir nada (probado el 23 dic 2026).
4. `npm run cloudflare -- publicar`: apaga la caché de Hyperdrive, sube el portal y sus claves. Las que no viajan las decide
   `cloudflare/claves.mjs`.
5. Agregar la dirección nueva en Supabase (Auth › URL) y repasar con sesión real: entrar, subir una foto, un PDF de contabilidad,
   Elly y una reunión.

Cloudflare recomienda la conexión directa de Supabase y este proyecto usa el pooler: si Hyperdrive no conecta, empezar por ahí.

**La tarea programada de correos se queda en Vercel.** Los dos sitios comparten la base: si los dos la corren, alguien recibe un
correo dos veces. Al dejar Vercel se crea en Cloudflare y se quita de `vercel.json` el mismo día.

## Costo

Hay un plan gratis sin fecha de fin: 100.000 peticiones al día y 10 ms de procesador por petición. El plan de pago cuesta 5 USD al
mes. Las páginas del portal son pesadas y pueden pasar de esos 10 ms; se sabrá al publicarlo.

## Comprobado y sin comprobar

- Comprobado en local, con el motor de Cloudflare y la base real: portada en los dos idiomas, entrada, comida, transporte y
  privacidad sin errores; las pantallas privadas mandan a la entrada.
- Sin caché compartida entre procesos (evita contratar R2): la portada puede tardar 5 minutos en reflejar un cambio y la lista de
  Inicio, 1 minuto.
- Sin comprobar: todo lo que necesita sesión, las subidas, los PDF, Elly, las reuniones y la publicación misma.

## Servicios de Cloudflare con el portal en Vercel (24 dic 2026)

Cada uno está apagado hasta que tenga sus claves en Vercel. Para volver atrás se borran las claves y se vuelve a desplegar.

**Turnstile (robots).** En el panel: Turnstile › Add widget, modo «Managed», con el dominio del preview de Vercel (y el definitivo
cuando exista). Da dos claves: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY`. Se ponen las dos y se vuelve a desplegar.
Si nuestro servidor no alcanza a Cloudflare o la clave secreta está mal, se deja pasar (sigue el tope por IP). Si es el navegador
de la persona el que no puede cargar la casilla, su envío se rechaza.
**No activar el CAPTCHA en Supabase › Authentication:** la pantalla de entrar todavía no envía esa respuesta y nadie podría entrar.

**AI Gateway (gasto de Claude).** AI › AI Gateway › Create gateway, con «Authenticated Gateway» encendido, y un token con permiso
«AI Gateway: Run». `CLOUDFLARE_AI_GATEWAY_URL` = `https://gateway.ai.cloudflare.com/v1/[CUENTA]/[PUERTA]/anthropic` y
`CLOUDFLARE_AI_GATEWAY_TOKEN`. **No hace falta clave de Anthropic:** sin ella, Claude se paga con el saldo de Cloudflare (AI Gateway ›
Credits Available › Manage › Top-up credits; mismo precio por uso, mínimo US$10 y 5 % al recargar; pide tarjeta directa, no Apple Pay). «Require provider credentials»
tiene que estar apagado. Si se pone `ANTHROPIC_API_KEY`, manda ella y paga Anthropic. Solo actúa cuando `IA_PROVEEDOR` incluye `anthropic`. El portal
pide que no se guarde el contenido, porque Elly recibe cédulas y notas.

**Voz de Elly y transcripción (24 dic 2026).** Usan la misma dirección y el mismo pase de AI Gateway: Aura 2 para hablar y Whisper
para transcribir. La voz se oye y se elige en Configuración › IA y gastos › Ajustes de Elly; `VOZ_PROVEEDOR`,
`CLOUDFLARE_VOZ_ES` y `CLOUDFLARE_VOZ_EN` solo cuentan si no se ha elegido ninguna. La transcripción sigue al proveedor de la voz. Hay 10,000 «neurons» gratis al día para todo: unos 3,600 caracteres hablados o 214 minutos transcritos.
Diferencia con ElevenLabs: en navegadores sin dictado propio, la transcripción llega frase a frase, al hacer una pausa (antes, cada 20 segundos), y no palabra por palabra. Palabra por palabra lo da Nova-3 (`@cf/deepgram/nova-3` por WebSocket, probado el 27 dic 2026: unos 0.2 s de retraso), pero gasta 836 neurons por minuto: unos 12 minutos gratis al día, compartidos con la voz, y después US$0.0092 por minuto con el plan de pago. La voz ignora el parámetro de velocidad: el ritmo se pone al reproducir (`RITMO_VOZ`).

**Automatizaciones (24 dic 2026, sin publicar).** `cloudflare/automatizaciones` es un reloj: llama a `/api/cron/correos` cada minuto y una
vez al día. Entra en el plan gratis. Para publicarlo, con la cuenta de Cloudflare:

1. `npm run automatizaciones -- login`
2. `npm run automatizaciones -- deploy`
3. `npm run automatizaciones -- secret put PORTAL_URL` (dirección de producción, no una de vista previa) y luego `secret put CRON_SECRET`
   (el mismo valor que en Vercel).
4. El mismo día, quitar `crons` de `vercel.json`: con los dos, la tarea diaria correría dos veces.

**Correos: se quedan en Resend** (decisión del usuario, 24 dic 2026). El correo de Cloudflare pide el plan de US$5 y mudar el DNS del dominio.

**No conviene ahora.** Poner Cloudflare delante de Vercel (Vercel lo desaconseja). R2 para respaldos: pide forma de pago; se decide junto con Supabase Pro.

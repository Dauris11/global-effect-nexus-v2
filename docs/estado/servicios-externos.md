# Servicios externos y lo que cuestan

Todo servicio de fuera que usa el portal, para saber qué se paga o se pagará.
Inventario del 9 dic 2026 hecho sobre el código (`.env.example`, `src/`, `vercel.json`).
Donde dice **verificar** es porque el repositorio no dice el precio: hay que mirarlo en
la página del proveedor antes de decidir. Se actualiza cada vez que entra o sale un servicio.

Leyenda: **Pago** = cuesta hoy o costará con uso real · **Gratis** = sin costo con el uso
actual · **Respaldo** = qué hace el portal si falta.

## Resumen

| Servicio | Para qué | Costo | ¿Configurado? | Si falta |
|---|---|---|---|---|
| Supabase | Base de datos, inicio de sesión, archivos | Pago al crecer (verificar plan) | Sí | El portal no arranca |
| Vercel | Hosting y cron diario de correos | Hobby gratis; Pro de pago (verificar) | Sí | — |
| Groq | Modelo de Elly (primero en `IA_PROVEEDOR`) | Plan gratuito con límites (verificar) | Sí | Pasa al siguiente proveedor |
| Google Gemini | Modelo de Elly y lectura de PDF/imágenes | Gratis con uso de datos por Google; de pago sin ese uso (verificar) | Sí | Pasa al siguiente proveedor |
| OpenAI | Modelo de Elly | **Pago** (sin saldo hoy) | Sí | Pasa al siguiente proveedor |
| **ElevenLabs (voz de Elly)** | Leer en voz alta las respuestas de Elly | **Pago por carácter** (plan Starter, ≈ $6/mes; verificar) | Pendiente de cuenta | Voz del navegador |
| Resend | Correos salientes y cartas entrantes | Verificar plan | Sí | Correos en cola, sin error |
| Web Push (VAPID) | Avisos en el teléfono y el navegador | Gratis | Sí | Sin avisos push |
| TasaReal | Tasa USD/DOP en Bancos | Verificar | No | Tasa a mano |
| Consulta de RNC (megaplus.com.do) | Autocompletar proveedores | Gratis, no oficial | — (sin clave) | Proveedor a mano |
| Jitsi Meet / 8x8 | Salas de reuniones | Jitsi gratis; 8x8 puede cobrar (verificar) | — (sin clave) | — |
| Esri / Google Maps / Google Fonts | Mapas y fuentes de correo | Gratis con el uso actual (verificar condiciones de Esri) | — (sin clave) | Sin mapa |
| Google OAuth | «Continuar con Google» | Gratis | En el panel de Supabase | Solo contraseña e invitación |
| GitHub | Repositorio | Gratis | Sí | — |

## Detalle por servicio

### Infraestructura

**Supabase**: Postgres (`src/lib/db.ts`), Auth (`src/lib/supabase/`) y Storage
(buckets `avatares`, `documentos` y contabilidad en `src/lib/supabase/almacen.ts`). Guarda
todos los datos de estudiantes, menores y expedientes. Sin él no hay portal. Verificar el
plan, el espacio de archivos y el límite de correos de Auth por hora.

**Vercel**: hosting (región `sfo1`) y el cron `/api/cron/correos` una vez al día
(`vercel.json`). El plan Hobby solo permite crons diarios. Variables: `CRON_SECRET`,
`NEXT_PUBLIC_SITE_URL`.

**Google OAuth**: se configura en Supabase, no en el código. **GitHub**: solo el repositorio, sin CI.

### IA (texto de Elly)

Un solo punto de entrada: `src/lib/modelo-ia.ts`. `IA_PROVEEDOR` es una lista en orden; el que
no tenga clave se salta y si uno falla entra el siguiente. Sin ninguna clave, Elly responde con
sus respuestas de respaldo, sin modelo. Se mide en tokens (`ai_uso`) con su propio presupuesto
(`asistente.presupuesto_mensual_usd`, Reportes › Uso de IA).

**A los tres proveedores les llegan datos personales:** notas y materias, cédulas para OCR,
facturas, récord del liceo y cartas de becados (`src/lib/ia.ts` lo advierte).

- **Groq** (`src/lib/groq-cliente.ts`): plan gratuito. No lee PDF; sin `GROQ_MODEL_VISION` no lee imágenes.
- **Gemini** (`src/lib/gemini-cliente.ts`): en la capa gratuita Google puede usar lo enviado para
  mejorar sus productos, y con varias personas a la vez devuelve 429. Con datos reales conviene
  activar la facturación. Hoy es el respaldo que lee PDF.
- **OpenAI** (`src/lib/openai-cliente.ts`): de pago y **sin saldo** (`credit_balance_exhausted`).
  Recargar o quitarlo de `IA_PROVEEDOR` (en `por-entregar.md`).
- **Anthropic:** `ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL` siguen en `.env.local`, pero ningún código
  las usa. Se pueden borrar.

### Voz de Elly (aparte de la IA de texto)

Solo se paga cuando **Elly habla**: el botón «Leer en voz alta» y la **conversación por voz**.
**Escuchar** (dictar) es del navegador (Web Speech API) y no cuesta: en Chrome lo procesa Google.

- **ElevenLabs** con la voz de Elly clonada (`scripts/voz/clonar-voz-elly.mjs`), modelo Flash v2.5.
  Cobra en créditos por carácter. Según fuentes de 2026, Flash ≈ $0.05 por 1.000 caracteres y
  Starter ≈ $6/mes con 30.000 créditos (Flash gasta 0,5–1 crédito por carácter según el plan).
  Verificar en elevenlabs.io/pricing/api. Una respuesta típica de Elly (~300 caracteres) cuesta
  unos $0.015. Se descartó Modal: pide tarjeta para cualquier GPU y es un servidor más que mantener.
- **Medidor propio:** cada lectura se anota en `ai_uso_voz` (migraciones `0193`, `0194`) con
  caracteres × `voz.precio_caracter_usd`. Se ve en Reportes › Uso de IA › «Voz de Elly», aparte
  de los tokens.
- **Presupuesto propio:** `voz.presupuesto_mensual_usd` (Configuración › Parámetros › Voz de
  Elly), **$6** por defecto como el plan Starter. Al llegar, la ruta responde «sin voz» y Elly
  sigue con la voz del navegador hasta el mes siguiente.
- **Respaldo:** sin `ELLY_VOZ_URL`/`ELLY_VOZ_PERFIL`, con el servidor caído o sin presupuesto, habla el navegador.
- **Datos:** el texto de cada respuesta viaja a ElevenLabs, que lo guarda según su política de
  privacidad (la retención cero es solo Enterprise). En el portal solo queda el largo del texto.
- **Alternativa sin terceros:** VoxCPM2 en una máquina con GPU propia (ver `docs/referencia/voz-elly/README.md`).

### Correo y notificaciones

**Resend**: cola `correo_cola` hacia `api.resend.com/emails` (avisos, invitaciones, cartas
traducidas) y webhook de cartas entrantes (`/api/correo/resend`, firma Svix). También es el SMTP
de Supabase Auth. Sin clave, los correos esperan en la cola. Lleva correos de estudiantes y
patrocinadores y el texto de las cartas. Verificar plan (envíos al mes y dominio verificado).

**`/api/correo/entrante`**: entrada genérica pensada para n8n o Gmail (`CORREO_ENTRANTE_SECRET`).
**n8n**: `N8N_WEBHOOK_URL` está en `.env.example`, pero ningún código lo usa.

**Web Push** (paquete `web-push`, `src/server/push/envio.ts`): usa los servicios de push de los
navegadores (Google, Mozilla, Apple) sin cuenta propia. Sin claves VAPID no manda avisos y no da error.

### Otros

- **TasaReal** (`src/lib/contabilidad/tasareal.ts`): tasa USD/DOP. Sin `TASAREAL_API_KEY` se escribe a mano.
- **RNC** vía `rnc.megaplus.com.do` (`src/server/contabilidad/proveedores/acciones.ts`): servicio de
  terceros, no oficial. Envía el RNC o la cédula. Si falla, el proveedor se llena a mano.
- **Jitsi Meet** (`meet.jit.si`, público) para las salas de Reuniones; también acepta enlaces de **8x8**.
- **Mapas:** teselas de Esri sin clave y Google Maps embebido solo cuando se pide.
- **Google Fonts:** el portal sirve sus fuentes desde sí mismo; solo las plantillas de correo las enlazan.
- **WhatsApp:** solo enlaces `wa.me`, sin API.

## Variables sueltas

- En `.env.example`, sin uso en el código: `N8N_WEBHOOK_URL`.
- En `.env.local`, sin uso: `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`.
- En `.env.local`, pero no en `.env.example`: `VAPID_*`, `AUTH_SECRET` (secreto de suplantación).

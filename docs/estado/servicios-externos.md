# Servicios externos y lo que cuestan

Todo servicio de fuera que usa el portal, para saber qué se paga o se pagará.
Inventario del 9 dic 2026 hecho sobre el código (`.env.example`, `src/`, `vercel.json`).
Donde dice **verificar** es porque el repositorio no dice el precio: hay que mirarlo en
la página del proveedor antes de decidir. Se actualiza cada vez que entra o sale un servicio.

Leyenda: **Pago** = cuesta hoy o costará con uso real · **Gratis** = sin costo con el uso
actual · **Respaldo** = qué hace el portal si falta.

El owner y el developer lo ven en el portal, con precios y estado, en **Configuración › IA y gastos**
(`src/lib/servicios-externos.ts` y `messages/*.json` → `servicios`). Si cambia un servicio, se cambian los dos.

## Lo mínimo para salir en vivo (precios oficiales leídos el 24 dic 2026)

| Servicio | Plan mínimo | Al mes | Nota |
|---|---|---|---|
| Supabase | Pro | US$25 | El gratis se pausa tras 7 días sin uso, sin copias de respaldo y con 1 GB de archivos |
| Vercel | Pro | US$20 | Los términos limitan Hobby a uso «personal or non-commercial» y no mencionan fundaciones: solo baja a 0 si Vercel lo confirma |
| Cloudflare, voz y transcripción | Gratis | 0 | Mismo pase de Claude. Unos 3,600 caracteres hablados o 214 minutos transcritos al día. Voces elegidas: Estrella (es) y Luna (en) |
| Claude | Por uso | Variable | Haiku 5.5: US$0.10 y US$0.50 por millón de tokens de entrada y salida, más 5 % al recargar en Cloudflare |
| Dominio | Anual | — | Ya existe |
| Resend | Gratis | 0 | 3,000 al mes, 100 al día. Pro cuesta US$20, con 50 % para fundaciones registradas que aprueben |
| Cloudflare SFU | Gratis | 0 | 1,000 GB al mes |

**Fijo: US$45.** Si Vercel admite el plan gratis, US$25. Reparto decidido el 24 dic 2026: Vercel solo como hosting, Supabase como base de datos,
Cloudflare para IA, voz, video y automatizaciones, y Resend para los correos porque es gratis.

Uso medido el 24 dic 2026: base 55 MB, archivos 17 MB, 31 correos en el día de más envíos, 2,945 caracteres de voz en total
y 22 usos de IA con un promedio de 2,944 tokens de entrada y 94 de salida.

## Resumen

| Servicio | Para qué | Costo | ¿Configurado? | Si falta |
|---|---|---|---|---|
| Supabase | Base de datos, inicio de sesión, archivos | Pago al crecer (verificar plan) | Sí | El portal no arranca |
| Vercel | Hosting y cron diario de correos | Hobby gratis; Pro de pago (verificar) | Sí | — |
| Groq, Gemini, OpenAI | Elly **solo en desarrollo** | Gratis con límites (OpenAI, de pago) | No hacen falta en producción | — |
| **Anthropic (Claude)** | **Único** modelo de Elly en el uso final (`IA_PROVEEDOR=anthropic`, decisión del 22 dic 2026) | **Pago por token** | Falta una clave válida | Elly da respuestas de respaldo y no lee documentos |
| **ElevenLabs (voz de Elly)** | Leer en voz alta las respuestas de Elly (Multilingual v2) | Respaldo hasta que el pase de Cloudflare esté en Vercel; después se quita | Sí | Voz del navegador |
| Resend | Correos salientes y cartas entrantes | Verificar plan | Sí | Correos en cola, sin error |
| Web Push (VAPID) | Avisos en el teléfono y el navegador | Gratis | Sí | Sin avisos push |
| TasaReal | Tasa USD/DOP en Bancos | Verificar | No | Tasa a mano |
| Consulta de RNC (megaplus.com.do) | Autocompletar proveedores | Gratis, no oficial | — (sin clave) | Proveedor a mano |
| Cloudflare, servidor de video (SFU) | Sala del portal con más de 6 personas: clases y reuniones | 1,000 GB al mes gratis; después US$0.05 por GB | Puestas: `SFU_APP_ID` y `SFU_APP_SECRET`, o las mismas con el nombre `TURN_KEY_ID` y `TURN_KEY_API_TOKEN` | La sala admite 6 personas |
| Cloudflare Turnstile | Frena robots en comida, transporte y recuperar contraseña | Gratis (20 formularios) | Falta (opcional): `NEXT_PUBLIC_TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY`, las dos o ninguna |
| Cloudflare AI Gateway | Tope de gasto y uso de Claude; el contenido de las conversaciones no se guarda allá | Claude se paga con saldo de Cloudflare (5 % al recargar), sin clave de Anthropic | Puestas: `CLOUDFLARE_AI_GATEWAY_URL` y `CLOUDFLARE_AI_GATEWAY_TOKEN`. Falta el saldo para Claude |
| Cloudflare, TURN | Llamadas desde redes cerradas o con datos móviles | Comparte los 1,000 GB del servidor de video | Falta (opcional): `TURN_KEY_ID` y `TURN_KEY_API_TOKEN`, y entonces las del video tienen que llamarse `SFU_APP_*` | Algunas llamadas no conectan |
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

**A todos los proveedores les llegan datos personales:** notas y materias, cédulas para OCR,
facturas, récord del liceo, cartas de becados y expedientes completos en papel (`src/lib/ia.ts` lo advierte).

- **Groq** (`src/lib/groq-cliente.ts`): plan gratuito. No lee PDF; sin `GROQ_MODEL_VISION` no lee imágenes.
- **Gemini** (`src/lib/gemini-cliente.ts`): en la capa gratuita Google puede usar lo enviado para
  mejorar sus productos, y con varias personas a la vez devuelve 429. Con datos reales conviene
  activar la facturación. Hoy es el respaldo que lee PDF.
- **OpenAI** (`src/lib/openai-cliente.ts`): de pago y **sin saldo** (`credit_balance_exhausted`).
  Recargar o quitarlo de `IA_PROVEEDOR` (en `por-entregar.md`).
- **Anthropic** (`src/lib/anthropic-cliente.ts`, SDK oficial, 21 dic 2026): el proveedor de producción.
  Entra SOLO si `IA_PROVEEDOR` lo nombra, para que una clave en `.env.local` no gaste saldo en desarrollo.
  Modelo `claude-haiku-5-5` salvo `ANTHROPIC_MODEL`; lee PDF e imágenes; reenvía intacto el turno del
  asistente (pensamiento incluido) en las vueltas de herramientas; pide `fallbacks: "default"` para que,
  si un filtro de seguridad rechaza, responda otro modelo de Claude. Pruebas: `gemini`;
  producción: `anthropic` a secas. Con Claude en la cadena no se añade otro proveedor como relevo, tampoco al leer PDF o fotos.

### Voz de Elly (aparte de la IA de texto)

Solo se paga cuando **Elly habla**: el botón de leer de cada respuesta y el interruptor «Leer las
respuestas en voz alta». El modo conversación se retiró el 12 dic 2026.

- **ElevenLabs** por API, modelo `eleven_flash_v2_5` (0,5 crédito por carácter; Multilingual v2 cuesta
  el doble) y la voz «Fernanda» de su biblioteca. Precio estimado en `voz.precio_caracter_usd`
  ($0.00011, plan Creator): verificarlo en elevenlabs.io/pricing con el plan que se contrate.
- **Medidor propio:** cada lectura se anota en `ai_uso_voz` (migración `0193`) con su costo
  estimado (caracteres × precio; una lectura fallida, sin costo). Se ve en Reportes › Uso de
  IA › «Voz de Elly», aparte de los tokens.
- **Presupuesto propio:** `voz.presupuesto_mensual_usd` (Configuración › Parámetros › Voz de
  Elly), de **$22** por defecto (plan Creator). Al llegar, la ruta responde «sin voz» y Elly sigue
  con la voz del navegador hasta el mes siguiente.
- **Respaldo:** sin `ELEVENLABS_API_KEY`, con ElevenLabs caído o sin presupuesto, habla el navegador.
- **Datos:** el texto de cada respuesta viaja a la cuenta de ElevenLabs y el portal no lo guarda. En el portal
  solo queda el largo del texto.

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

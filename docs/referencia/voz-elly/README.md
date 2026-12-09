# Voz de Elly AI

Elly habla con una voz propia, la misma en español y en inglés, y con la del navegador
cuando esa no está disponible. El dictado (voz → texto) sigue siendo del navegador.

## Cómo se hizo la voz (9 dic 2026)

- **Motor:** VoxCPM2 (OpenBMB, licencia **Apache-2.0**: uso comercial permitido), uno de
  los motores de [VoiceStudio](https://github.com/debpalash/VoiceStudio).
- **Voz:** diseñada con palabras (nadie real fue grabado). Primero «B serena», que el
  usuario eligió pero sonaba leída; luego se le pidió hablar como en una conversación
  y quedó la referencia de este directorio. En inglés se usa **la misma referencia**,
  por eso Elly suena como la misma persona en los dos idiomas (con algo de acento latino).
- **Descartados:** OmniVoice (motor por defecto de VoiceStudio) es CC-BY-NC, no comercial;
  IndexTTS tiene licencia propia de bilibili; KittenTTS solo habla inglés.

| Archivo | Qué es |
|---|---|
| `referencia-elly.mp3` | La voz de Elly (generada con `cfg` 1.8). Es la que se sube como perfil. |
| `referencia-elly-alternativa.mp3` | La misma voz generada con `cfg` 1.6, un poco más suelta. |

**Texto exacto de la referencia** (VoxCPM2 clona mejor con él):

> Hola, ¿cómo estás? Soy Eli. Mira, yo te ayudo con lo que necesites aquí en el portal, ya sea con tus clases, con alguna solicitud… o simplemente si tienes una duda. Tranquila, que lo resolvemos juntas.

**Descripción con la que se diseñó el timbre** (por si hay que regenerarla):

> Mujer latinoamericana de unos treinta y cinco años, voz serena, suave y segura, tono profesional y amable, ritmo pausado

y el estilo que la volvió conversacional:

> hablando de forma natural y relajada, como en una conversación cercana, con entonación expresiva y pausas naturales

## El servidor de voz: Modal

Vercel no puede correr el modelo, ni tampoco una Mac Intel: PyTorch ya no se publica para Mac
Intel. Se usa **Modal** (GPU por segundo, se apaga sola) con `servicios/voz-elly/app.py`: VoxCPM2
directo (sin VoiceStudio) en una L4, con la referencia y su texto dentro de la imagen, y la misma
API `POST /v1/audio/speech` que espera el portal.

1. Cuenta en modal.com (Starter: $0 + $30/mes de crédito gratis) y `modal setup`.
2. `modal secret create voz-elly ELLY_VOZ_CLAVE=<clave larga y aleatoria>`.
3. `modal deploy servicios/voz-elly/app.py` (desde la raíz). Imprime la URL.
4. En Vercel: `ELLY_VOZ_URL` = esa URL, `ELLY_VOZ_CLAVE` = la misma clave, `ELLY_VOZ_PERFIL=elly`.

Se enciende con la primera lectura (arranque en frío: carga el modelo, decenas de segundos; si
pasa de 30 s esa lectura la hace el navegador) y se apaga 2 minutos después de la última
(`scaledown_window`, igual a `VENTANA_ENCENDIDA_VOZ_S`). `max_containers=1`: nunca más de una GPU.

**Costo y presupuesto:** medidor propio en `ai_uso_voz` (Reportes › Uso de IA › Voz de Elly) y
tope en `voz.presupuesto_mensual_usd` ($30 por defecto = el crédito gratis). Al llegar, habla el
navegador. Detalle en `docs/estado/servicios-externos.md`.

Otra opción, con la misma API: VoiceStudio en Docker (`deploy/docker-compose.yml --profile gpu`)
en una máquina con GPU NVIDIA, creando el perfil `elly` con `referencia-elly.mp3` y su texto.

## Cómo la usa el portal

- `POST /api/ia/voz` (`src/app/api/ia/voz/route.ts`): sesión verificada + `ia.usar`, texto
  de hasta 400 caracteres, idioma de la sesión. Llama a `POST /v1/audio/speech` del
  servidor (API compatible con OpenAI) con `guidance_scale` = `GUIA_VOZ_ELLY`
  (1.6 español, 1.8 inglés: más bajo se oye menos leído; por debajo de ~1.4 el inglés
  dice palabras que no son). El texto no se registra.
- `useHabla` (`src/components/ia/use-voz.ts`) lo usan el chat, el widget y la
  conversación por voz: trocea la respuesta, pide el siguiente trozo mientras suena el
  actual y, si la ruta responde 503/401/403, pasa a la voz del navegador hasta recargar.
  Ante cualquier otro fallo, termina esa lectura con la voz del navegador.
- `pronunciarParaVoz` (`src/lib/voz.ts`): «Elly» → «Eli» en español (se oía «Elito») y
  «Global Effect 360» → «three sixty» en inglés (se oía «three sixth»).
- Safari solo deja sonar audio después de un toque: el primer toque en la página
  «despierta» el reproductor para que la respuesta de la conversación por voz suene sola.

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

## Dónde vive la voz: ElevenLabs (dic 2026)

Se probó Modal (GPU por segundo con VoxCPM2), pero pide tarjeta para cualquier GPU y el usuario no
quiere depender de un servidor propio. La voz vive en **ElevenLabs**, clonada de la voz B:

- `muestras-clon/`: unos 90 s de la voz B (referencia + 6 frases en español + 2 en inglés), todas
  generadas con VoxCPM2 a partir de `referencia-elly.mp3` y verificadas con Whisper. Es voz
  sintética, no de una persona real.
- `node --env-file=.env.local scripts/voz/clonar-voz-elly.mjs` las sube a ElevenLabs
  (clonación instantánea) e imprime el `ELEVENLABS_VOZ_ID`.
- Modelo `eleven_flash_v2_5` (la mitad de créditos que Multilingual v2, poca latencia), con
  `language_code` de la sesión y estabilidad `ESTABILIDAD_VOZ_ELLY` (0.4: menos leída).

Pasos: cuenta en elevenlabs.io con un plan que incluya clonación instantánea (Starter o mayor),
`ELEVENLABS_API_KEY` en `.env.local`, correr el script, y en Vercel `ELEVENLABS_API_KEY` +
`ELEVENLABS_VOZ_ID`.

**Costo y presupuesto:** medidor propio en `ai_uso_voz` (Reportes › Uso de IA › Voz de Elly),
costo = caracteres × `voz.precio_caracter_usd`, y tope en `voz.presupuesto_mensual_usd` ($6 por
defecto). Al llegar, habla el navegador. Detalle en `docs/estado/servicios-externos.md`.

**Privacidad:** el texto de cada respuesta va a ElevenLabs. La retención cero solo existe en
el plan Enterprise; en los demás, ElevenLabs guarda los datos según su política de privacidad.

**Volver a una voz propia sin terceros:** VoxCPM2 es Apache-2.0. Con una máquina con GPU NVIDIA
(VoiceStudio en Docker, perfil `elly` con `referencia-elly.mp3`) y un adaptador a su API
`/v1/audio/speech` se podría dejar ElevenLabs.

## Cómo la usa el portal

- `POST /api/ia/voz` (`src/app/api/ia/voz/route.ts`): sesión verificada + `ia.usar`, texto
  de hasta 400 caracteres, idioma de la sesión y presupuesto del mes. Llama a ElevenLabs
  (`src/server/ia/voz.ts`) y anota la lectura en `ai_uso_voz`. El texto no se registra.
- `useHabla` (`src/components/ia/use-voz.ts`) lo usan el chat, el widget y la
  conversación por voz: trocea la respuesta, pide el siguiente trozo mientras suena el
  actual y, si la ruta responde 503/401/403, pasa a la voz del navegador hasta recargar.
  Ante cualquier otro fallo, termina esa lectura con la voz del navegador.
- `pronunciarParaVoz` (`src/lib/voz.ts`): «Elly» → «Eli» en español (se oía «Elito») y
  «Global Effect 360» → «three sixty» en inglés (se oía «three sixth»).
- Safari solo deja sonar audio después de un toque: el primer toque en la página
  «despierta» el reproductor para que la respuesta de la conversación por voz suene sola.

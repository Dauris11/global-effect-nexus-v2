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

## Dónde vive la voz: en el propio dispositivo (9 dic 2026)

El usuario no quiere depender de pagos ni de servidores: se probaron Modal (pide tarjeta para
GPU) y ElevenLabs (de pago) y se dejaron. La voz se genera **en el navegador de cada persona**:

- **Motor:** Piper (VITS) sobre ONNX Runtime Web, en un worker (`public/voz/elly-voz-worker.js`),
  un solo hilo de WASM (el multihilo exigiría COOP/COEP y rompería Jitsi y el inicio con Google).
  El motor se copia de `node_modules` a `public/voz/motor/` en `predev`/`prebuild`
  (`scripts/voz/copiar-motor-voz.mjs`); no se commitea. Fonemizador: `@diffusionstudio/piper-wasm`
  (espeak-ng compilado a WASM).
- **Voces (de fábrica, no clonadas):** `es_MX-claude-high` (datos Apache-2.0) y
  `en_US-kristin-medium` (LibriVox, dominio público), ~63 MB cada una, desde Hugging Face con
  revisión fijada (`src/components/ia/motor-voz-local.ts`). Se baja solo la del idioma de la
  persona, la primera vez que Elly habla, y queda en Cache Storage (`elly-voz-v1`).
- **Descarga la primera vez:** ~94 MB (voz 63 MB + fonemizador 18 MB + motor ONNX 12 MB); luego, caché.
- **Mientras se descarga** (o si el dispositivo no puede), esa lectura va con la voz del sistema;
  las siguientes, con la de Elly. Si el dispositivo genera a menos de 1,2× tiempo real, se queda
  con la voz del sistema el resto de la visita (habría silencios entre frases).
- **Licencias a decidir:** el fonemizador (`piper_phonemize.wasm/.data`) es espeak-ng, **GPL-3.0**
  (el envoltorio npm dice MIT, pero servir esos archivos es distribuirlos). La ficha de
  `es_MX-claude` cita como datos un Space de demostración: el origen de sus audios no está verificado.
  Tono medido: ambas voces son femeninas (mediana 182 Hz es, 168 Hz en).
- **Medido (Mac Intel, Chromium, un hilo):** carga 4–6 s la primera vez (1 s desde caché) y genera
  ~3 veces más rápido que tiempo real; Whisper transcribe las frases de prueba sin errores.
- **Costo y privacidad:** $0 y el texto no sale del dispositivo. No hay medidor de voz
  (migración `0195` quitó `ai_uso_voz` y los parámetros de presupuesto).
- **CSP:** `'wasm-unsafe-eval'` en `script-src` y `huggingface.co` + `*.hf.co` en `connect-src`.

### Pendiente: que suene como la voz B

Piper no clona desde un audio; para que hable con el timbre de B hay que **entrenar** una voz
Piper con muestras de B (VoxCPM2 en una GPU gratuita de Colab/Kaggle genera 45–60 min por
idioma desde `referencia-elly.mp3`; luego se afina Piper desde un punto de partida y se exporta a
ONNX). Basta cambiar las dos URL de `VOCES`. Clonar en el navegador se probó y no sirve hoy:
PocketTTS se inventa palabras en español y MOSS-TTS-Nano pesa ~760 MB.

`muestras-clon/` (90 s de la voz B, verificados con Whisper) queda como semilla para ese
entrenamiento.

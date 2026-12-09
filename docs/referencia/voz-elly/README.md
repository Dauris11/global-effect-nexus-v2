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

## El servidor de voz

Vercel no puede correr el modelo, ni tampoco una Mac Intel: PyTorch ya no se publica
para Mac Intel. Hace falta una máquina aparte con VoiceStudio:

1. Linux con GPU NVIDIA (recomendado; en CPU VoxCPM2 tarda varios segundos por frase).
   `docker compose -f deploy/docker-compose.yml --profile gpu up` con
   `OMNIVOICE_API_KEY` larga y aleatoria, y HTTPS delante (o Tailscale) si sale de la LAN.
2. En VoiceStudio: Model Catalogue → **VoxCPM2** → Install.
3. Crear el perfil de voz **`elly`** con `referencia-elly.mp3` y su texto exacto (Voice
   cloning en la app, o `POST /v1/voices/add`).
4. En Vercel: `ELLY_VOZ_URL`, `ELLY_VOZ_CLAVE` (= `OMNIVOICE_API_KEY`) y
   `ELLY_VOZ_PERFIL=elly`. `ELLY_VOZ_MODELO` es `voxcpm2` por defecto.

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

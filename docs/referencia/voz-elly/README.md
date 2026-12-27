# Voz de Elly AI

Elly habla con una voz propia, la misma en español y en inglés, y con la del navegador
cuando esa no está disponible. El dictado (voz → texto) sigue siendo del navegador.

## Motor: ElevenLabs (12 dic 2026; en producción Flash v2.5 con la voz «Fernanda»)

- **API:** `POST https://api.elevenlabs.io/v1/text-to-speech/{voz}` con el modelo
  `eleven_multilingual_v2`: una sola voz que habla español e inglés y detecta el idioma
  del texto (a este modelo no se le manda `language_code`: lo rechaza).
- **Voz:** una de la biblioteca de ElevenLabs. Por defecto «Sarah» (`EXAVITQu4vr4xnSDxMaL`,
  premade, en toda cuenta). Para cambiarla basta `ELEVENLABS_VOZ_ID`; otras premade
  femeninas que suenan bien en español: «Laura» `FGY2WhTYpPnrIDTdsKH5`, «Jessica»
  `cgSgspJ2msm6clMCkdW9`, «Matilda» `XrExE9yKIg1WjnnlVkGX`, «Alice» `Xb7hH8MSUJpSbSDYk0k2`.
  Una voz de la Voice Library (comunidad) hay que agregarla primero a «My Voices» de la cuenta.
- **Ajustes:** estabilidad 0.4, similitud 0.8 y velocidad 1.05 (`src/lib/voz.ts`).
- **Historia:** antes fue VoxCPM2 en Modal (GPU por segundo) y una voz clonada; las
  grabaciones de entonces se borraron el 22 dic 2026 (siguen en el historial de git).

## Alternativa: Cloudflare (24 dic 2026)

**La voz se elige en Configuración › IA y gastos › Ajustes de Elly**, una para español y otra para inglés, y queda en `parametro_institucional`
(`voz.proveedor`, `voz.cloudflare.es`, `voz.cloudflare.en`); manda sobre las variables. Se oyen muestras fijas de `public/voces`, que se rehacen con
`npx tsx scripts/generar-muestras-voz.ts`. Si el servidor no tiene la clave de la voz elegida, sigue la que haya.

Sin nada elegido, con `VOZ_PROVEEDOR=cloudflare` la voz es Aura 2 y la transcripción Whisper, con el pase de Claude y sin costo con el uso actual. Voces en
`VOCES_CLOUDFLARE` (`src/lib/voz.ts`). Detalle en `docs/referencia/cloudflare.md`.

## Configuración (Vercel y `.env.local`)

| Variable | Qué es |
|---|---|
| `ELEVENLABS_API_KEY` | Obligatoria. Sin ella, Elly habla con la voz del navegador. |
| `ELEVENLABS_VOZ_ID` (o `ELEVENLABS_VOICE_ID`) | Opcional. Por defecto «Sarah». Para «Fernanda»: agregarla a «Mis voces» y copiar su ID. |
| `ELEVENLABS_MODELO` (o `ELEVENLABS_MODEL_ID`) | Opcional. Por defecto `eleven_multilingual_v2`; `eleven_flash_v2_5` cuesta la mitad y responde más rápido. |

La clave conviene crearla con permiso **solo de Text to Speech**. Estabilidad, similitud y velocidad
(`ESTABILIDAD_VOZ_ELLY`, `SIMILITUD_VOZ_ELLY`, `VELOCIDAD_VOZ_ELLY` en `src/lib/voz.ts`) se copian de
lo que mejor suene en el editor de ElevenLabs.

**Costo y presupuesto:** ElevenLabs cobra por carácter (Multilingual v2 = 1 crédito por
carácter). Medidor propio en `ai_uso_voz` (Reportes › Uso de IA › Voz de Elly), precio en
`voz.precio_caracter_usd` y tope en `voz.presupuesto_mensual_usd` (Parámetros). Al llegar al
tope, habla el navegador. Detalle en `docs/estado/servicios-externos.md`.

## Cómo la usa el portal

- `POST /api/ia/voz` (`src/app/api/ia/voz/route.ts`): sesión verificada + `ia.usar`, texto
  de hasta 400 caracteres. El texto no se registra.
- `useHabla` (`src/components/ia/use-voz.ts`) lo usan el chat y el widget: trocea la
  respuesta, pide el siguiente trozo mientras suena el actual y, si la ruta responde
  503/401/403, pasa a la voz del navegador hasta recargar. Si el primer trozo tarda más de
  6 s o falla, esa lectura termina con la voz del navegador.
- Se oye con el botón de leer de cada respuesta o con el interruptor «Leer las respuestas en
  voz alta». El modo conversación (manos libres) se retiró y volvió el mismo 12 dic 2026 con diseño nuevo: botón «Conversar» del widget, ventana propia a pantalla completa con animación grande y subtítulos (`ventana-conversacion.tsx` + `use-conversacion.ts`), también en el chat de pantalla completa; al callar se envía, Elly contesta con esta voz y el micrófono se reabre.
- **Ritmo:** `RITMO_VOZ` (`src/lib/voz.ts`), 1.12 en español y 1 en inglés desde el 27 dic 2026 (antes 1 en los dos). Se aplica al reproducir, sin cambiar el tono.
- El audio suena mientras llega (`audio-en-flujo.ts`); en iPhone se espera el archivo entero.
- Sin el dictado del navegador (app instalada, Vivaldi, Brave, Firefox) se graba con `grabar-frases.ts`, que corta en las pausas (`src/lib/deteccion-voz.ts`): la conversación se manda sola al callar.
- `pronunciarParaVoz` (`src/lib/voz.ts`): «Elly» → «Eli» en español y «Global Effect 360» →
  «three sixty» en inglés.
- Safari solo deja sonar audio después de un toque: el primer toque en la página
  «despierta» el reproductor para que la lectura automática suene sola.

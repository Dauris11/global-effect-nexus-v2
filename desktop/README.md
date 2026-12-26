# App de escritorio (Windows y Mac)

El Portal GlobalEffect en una ventana propia, con la contabilidad disponible aunque falle el internet. Una sola base
(Supabase): la PC guarda una copia de trabajo y una cola de lo que falta por subir.

- **Con internet** todo se sincroniza solo: cada registro sube al guardarse y la copia se refresca cada 45 s.
- **Sin internet** se siguen registrando ingresos y egresos de caja, gastos de caja chica y facturas en borrador, con número
  provisional (`P-0001`). Al volver la red suben en orden y reciben el número definitivo.
- **La sesión:** con «Confiar en este dispositivo» sube sin hacer nada. Sin marcarlo, al cerrar y volver a abrir la app hay que
  entrar otra vez al portal para que suba lo pendiente; mientras no haya internet se puede registrar igual.
- **No se duplica:** cada registro lleva un identificador y el portal lo guarda en la misma transacción que el movimiento.
- **Lo que el portal no admite** (mes cerrado, caja sin saldo…) queda en «Requiere atención» para corregirlo.
- **Siempre en línea:** aprobar, pagar, conciliar, cerrar, anular, NCF, DGII y nómina.

Seguridad: se entra con la cuenta del portal (misma sesión y mismos dos pasos); el instalador no lleva claves. Lo guardado va
cifrado con una clave por persona que custodia Windows, se cierra al salir de la sesión y a los 14 días sin conexión. Sin
internet no se pide contraseña: protege la cuenta de Windows, así que cada persona debe tener la suya.

| Archivo | Qué hace |
|---|---|
| `config.mjs` | Dirección del portal |
| `main/base.mjs` | Base local cifrada y cola |
| `main/reglas.mjs` | Comprobaciones antes de guardar (el servidor vuelve a validar) |
| `main/motor.mjs` | Sincronización |
| `main/index.mjs` | Ventana y vista del portal |
| `renderer/` | Pantalla «Registrar», en español e inglés |

```bash
npm ci && npm start     # abrir en desarrollo
npm test                # motor, cola y cifrado
npm run test:ventana    # conduce la app contra un portal falso: corta la red, la mata y reconecta
```

Los instaladores los compila `.github/workflows/escritorio.yml` en un Windows y un Mac de GitHub, que además los instalan y
arrancan. Quedan como adjuntos de la ejecución (14 días); no se publican.

- **Windows:** `Portal-GlobalEffect-<versión>.exe`.
- **Mac:** `-arm64.dmg` para chip M (M1 en adelante) y `-x64.dmg` para Intel. Se arrastra a Aplicaciones.

Aún no están firmados con cuenta de editor: Windows avisa «editor desconocido» y macOS bloquea la primera apertura (Ajustes ›
Privacidad y seguridad › «Abrir igualmente»). Quitarlo cuesta un certificado de Windows y la cuenta de desarrollador de Apple.
En Mac la clave la guarda el Llavero, que puede pedir permiso otra vez al instalar una versión nueva.

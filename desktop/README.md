# App de escritorio (Windows y Mac)

El Portal GlobalEffect en una ventana propia, con la contabilidad disponible aunque falle el internet. Una sola base
(Supabase): la PC guarda una copia de trabajo y una cola de lo que falta por subir.

- **Con internet** todo se sincroniza solo: cada registro sube al guardarse y la copia se refresca cada 45 s.
- **Sin internet** se siguen registrando ingresos y egresos de caja, gastos de caja chica y facturas en borrador, con número
  provisional (`P-0001`). Al volver la red suben en orden y reciben el número definitivo.
- **La sesión:** con «Confiar en este dispositivo» sube sin hacer nada. Sin marcarlo, al cerrar y volver a abrir la app hay que
  entrar otra vez al portal para que suba lo pendiente; mientras no haya internet se puede registrar igual.
- **Sin portada:** abre en `/login`, que lleva a Inicio a quien ya tiene sesión (`src/proxy.ts`), con su propio marco
  (`src/components/auth/marco-app.tsx`).
- **Avisos:** los de la campana salen como notificación del sistema y al pulsarlos abren su página. La app pregunta cada minuto
  a `/api/escritorio/avisos` (Electron no tiene push) y recuerda los que ya enseñó. El número va en el icono. Al cerrar la
  ventana sigue avisando (en Windows, junto al reloj) si se marcó «Confiar en este dispositivo»; se apaga en el menú. En Mac
  hay que aceptar el permiso la primera vez, y solo funciona abierta desde Aplicaciones, no desde la terminal.
- **Menú** (`main/menu.mjs`; en Windows, el botón de la barra): ventanas nuevas y su disposición, tamaño del texto, buscar en la
  página, imprimir, PDF, buscar actualizaciones, abrir al iniciar sesión y probar las notificaciones. Botón derecho con copiar,
  pegar y ortografía. La barra sigue el tema del portal y la ventana recuerda su lugar.
- **Compartir pantalla** en reuniones: el selector de macOS 15 o el propio (`main/compartir.mjs`).
- **Google** no permite entrar en una ventana incrustada: se abre el navegador y se vuelve con `globaleffect://entrar`
  (`main/google.mjs`, `/abrir-app`). El código que vuelve es de un solo uso y solo sirve en la app que lo pidió.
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
| `main/avisos.mjs` | Notificaciones |
| `main/web.mjs` | Reglas de las páginas: enlaces, ventanas y botón derecho |
| `main/google.mjs` | Entrar con Google por el navegador |
| `main/actualizar.mjs` | Versiones nuevas: descarga, ventana e instalación |
| `main/version-mac.mjs` | Descarga, comprobación y cambio de la app en Mac |
| `renderer/` | Pantalla «Contabilidad sin internet», en español e inglés |

```bash
npm ci && npm start     # abrir en desarrollo
npm test                # motor, cola y cifrado
npm run test:ventana    # conduce la app contra un portal falso: corta la red, la mata y reconecta
```

## Versiones nuevas

- **Un cambio en el portal** no necesita nada: la app lo abre en vivo y lo muestra en cuanto Vercel lo publica.
- **Un cambio en `desktop/`** que llega a `main` lo compila `.github/workflows/escritorio.yml` en un Windows y un Mac de GitHub,
  que además lo instalan, lo arrancan y miran su icono. Si pasa, sale como versión `0.1.<número de ejecución>` en las
  publicaciones del repositorio. Windows sale primero; el `.dmg` se añade cuando GitHub tiene un Mac libre y mientras tanto se
  ofrece el anterior (`mac.json` dice cuál es). Después, un Windows con la versión anterior comprueba que se actualiza solo.
- **Las apps instaladas** miran al abrir y cada 4 horas (`main/actualizar.mjs`), bajan la versión y enseñan su ventana con el
  avance y «Reiniciar e instalar». Quien la cierra tiene el botón «Actualizar» en la barra; si no lo pulsa, se instala al cerrar.
  En Mac lo hace `main/version-mac.mjs` (el mecanismo de Apple exige cuenta de pago): lee `mac.json`, comprueba huella y firma y
  cambia la app cuando se cierra. Si está abierta desde el `.dmg` o macOS no lo permite, abre el instalador ya descargado.
  La 0.1.7 y anteriores no lo traen: en Mac hay que descargar una última vez a mano.
- **La portada** (`src/lib/descargas.ts`) enlaza siempre a la última: `Portal-GlobalEffect-Windows.exe`,
  `Portal-GlobalEffect-Mac-arm64.dmg` (M1 en adelante) y `Portal-GlobalEffect-Mac-x64.dmg` (Intel).

Quien pueda subir a `main` puede cambiar la app de todos los equipos: esa cuenta de GitHub debe tener verificación en dos pasos.
Si el repositorio pasa a privado, las descargas y las actualizaciones dejan de funcionar y hay que mover los archivos.

Aún no están firmados con cuenta de editor: Windows avisa «editor desconocido» y macOS bloquea la primera apertura; la portada
explica cómo seguir. Quitarlo cuesta un certificado de Windows y la cuenta de desarrollador de Apple. En Mac la clave la guarda
el Llavero a través de la herramienta del sistema (`main/llavero-mac.mjs`): si la guardara Chromium, macOS pediría la contraseña en
cada versión. La sesión del portal se guarda aparte, cifrada con esa clave (`main/sesion-mac.mjs`). Todas las versiones van firmadas con el mismo certificado propio (`firmar.mjs`; secretos `MAC_FIRMA` y
`MAC_FIRMA_CLAVE` del repositorio, vence en 2051), así que la app instalada rechaza una
actualización firmada por otro. No hay
otra copia: si se pierde, se crea uno nuevo, se cambia `HUELLA` en el flujo y cada Mac vuelve a pedir permiso una vez.

Los iconos salen de `node scripts/iconos-escritorio.mjs` (en la raíz).

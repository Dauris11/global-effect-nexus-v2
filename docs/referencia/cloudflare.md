# Publicar en Cloudflare

**Estado (23 dic 2026): preparado y no publicado.** El sitio de verdad es Vercel y nada de esto lo cambia. El usuario decide más
adelante dónde se queda el portal.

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

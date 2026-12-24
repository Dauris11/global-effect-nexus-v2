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
| `archivos.ts` | Lee los archivos de `public/`, que allí no están en disco |

## Probar en local

```bash
npm run cloudflare            # comprueba que compila
npm run cloudflare -- abrir   # lo abre en http://localhost:3130 con la base de datos real
```

Conviene hacerlo después de agregar un paquete nuevo: los que traen código nativo no funcionan en Cloudflare.

## Publicar, cuando se decida

Los pasos 1 a 3 los hace el dueño de la cuenta. Ninguno se ha ejecutado todavía.

1. Entrar a la cuenta: `npx cf auth login`.
2. Crear en el panel la conexión Hyperdrive a Supabase **con la caché apagada**: encendida, el portal enseñaría saldos y estados
   de hace un minuto. Guardar su identificador en `HYPERDRIVE_ID`.
3. Cargar los secretos de `.env.local` en el Worker, salvo `DATABASE_URL`, `PG*` y `VERCEL*`. Las `NEXT_PUBLIC_*` también tienen que estar
   al compilar.
4. `npm run cloudflare -- publicar`.
5. Agregar la dirección nueva en Supabase (Auth › URL) y repasar con sesión real: entrar, subir una foto, un PDF de contabilidad,
   Elly y una reunión.

**La tarea programada de correos se queda en Vercel.** Los dos sitios comparten la base: si los dos la corren, alguien recibe un
correo dos veces. Al dejar Vercel se crea en Cloudflare y se quita de `vercel.json` el mismo día.

## Costo

Hay un plan gratis sin fecha de fin: 100.000 peticiones al día y 10 ms de procesador por petición. El plan de pago cuesta 5 USD al
mes. Las páginas del portal son pesadas y pueden pasar de esos 10 ms; se sabrá al publicarlo.

## Comprobado y sin comprobar

- Comprobado en local, con el motor de Cloudflare y la base real: portada en los dos idiomas, entrada, comida, transporte y
  privacidad sin errores; las pantallas privadas mandan a la entrada.
- Sin comprobar: todo lo que necesita sesión, las subidas, los PDF, Elly, las reuniones y la publicación misma.

import { consultar } from "@/lib/db";
import { decodificarReferencia, FORMA_RUTA } from "@/lib/subidas";
import { borrarSubidas, leerSubida } from "@/lib/supabase/almacen";

export type ArchivosLeidos = {
  archivos: File[];
  /** Algo vino pero no se pudo usar (ruta ajena, caducada o que no terminó de subir). */
  invalido: boolean;
  /** Borra del bucket temporal lo leído. Llamarlo cuando la acción ya guardó; si se olvida, lo barre el cron. */
  soltar: () => Promise<void>;
};

/**
 * Los archivos de un campo del formulario, vengan como vengan:
 * - una referencia de subida directa (`CampoArchivo`): se comprueba que la ruta es de `usuarioId`, se
 *   descarga del bucket temporal y se devuelve como `File` con su nombre original, para que la validación de
 *   siempre (`revisarArchivoEntrega`, `revisarZip`, tipos y tamaños) mire los bytes reales;
 * - un `File` de los de antes, para que una pantalla a medio migrar no se rompa.
 *
 * Solo para el servidor (lee con la clave de servicio). `usuarioId` es el `usuario.id` de la sesión, el mismo
 * que usó `prepararSubida` al firmar la ruta.
 */
export async function leerArchivos(datos: FormData, campo: string, usuarioId: string): Promise<ArchivosLeidos> {
  const archivos: File[] = [];
  const rutas: string[] = [];
  let invalido = false;

  for (const valor of datos.getAll(campo)) {
    if (valor instanceof File) {
      if (valor.size > 0) archivos.push(valor);
      continue;
    }
    if (!valor) continue;
    const ref = decodificarReferencia(valor);
    if (!ref || !FORMA_RUTA.test(ref.ruta) || !ref.ruta.startsWith(`${usuarioId}/`)) {
      invalido = true;
      continue;
    }
    const blob = await leerSubida(ref.ruta);
    if (!blob) {
      invalido = true;
      continue;
    }
    // El tipo que guardó Storage (el del PUT), no el que dice la referencia: la referencia la escribe el navegador.
    archivos.push(new File([blob], ref.nombre, { type: blob.type === "application/octet-stream" ? "" : blob.type }));
    rutas.push(ref.ruta);
  }

  return { archivos, invalido, soltar: () => borrarSubidas(rutas) };
}

/** Atajo para el campo de un solo archivo. */
export async function leerArchivo(
  datos: FormData,
  campo: string,
  usuarioId: string,
): Promise<{ archivo: File | null; invalido: boolean; soltar: () => Promise<void> }> {
  const { archivos, invalido, soltar } = await leerArchivos(datos, campo, usuarioId);
  return { archivo: archivos[0] ?? null, invalido, soltar };
}

/** Lo que quedó en el bucket temporal más de 24 h (formularios abandonados). Lo llama el cron diario. */
export async function purgarSubidasViejas(): Promise<number> {
  const viejas = await consultar<{ name: string }>(
    `SELECT name FROM storage.objects
      WHERE bucket_id = 'subidas' AND created_at < now() - interval '24 hours'
      LIMIT 1000`,
  );
  await borrarSubidas(viejas.map((v) => v.name));
  return viejas.length;
}

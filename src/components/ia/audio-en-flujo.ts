/**
 * El audio de Elly suena mientras llega (27 dic 2026). Esperar el archivo entero sumaba unos 3 s de silencio por frase con
 * mala conexión, y pasados 6 s entraba la voz del navegador. Donde no se puede (Safari en iPhone), el archivo entero.
 */
export async function urlDeAudio(respuesta: Response): Promise<string> {
  const tipo = "audio/mpeg";
  const enFlujo = typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(tipo) && respuesta.headers.get("content-type")?.startsWith(tipo);

  if (!enFlujo || !respuesta.body) return URL.createObjectURL(await respuesta.blob());

  const fuente = new MediaSource();
  const lector = respuesta.body.getReader();

  fuente.addEventListener(
    "sourceopen",
    async () => {
      try {
        const bufer = fuente.addSourceBuffer(tipo);

        for (;;) {
          const { done, value } = await lector.read();

          if (done) break;
          await new Promise<void>((listo, fallo) => {
            bufer.addEventListener("updateend", () => listo(), { once: true });
            bufer.addEventListener("error", () => fallo(new Error("audio")), { once: true });
            bufer.appendBuffer(value);
          });
        }
        if (fuente.readyState === "open") fuente.endOfStream();
      } catch {
        // Lectura cortada o red caída: se cierra para que el reproductor termine y no se quede esperando.
        if (fuente.readyState === "open") fuente.endOfStream();
        void lector.cancel().catch(() => {});
      }
    },
    { once: true },
  );

  return URL.createObjectURL(fuente);
}

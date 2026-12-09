/*
 * Voz de Elly en el propio dispositivo (Piper sobre ONNX Runtime Web), en un worker
 * para no congelar la página mientras genera. Gratis y privado: el texto de Elly no
 * sale del navegador. Lo usa `src/components/ia/motor-voz-local.ts`.
 *
 * Mensajes de entrada:
 *   { tipo: "preparar", idioma, modelo, config }  → descarga (o lee de la caché) y carga la voz
 *   { tipo: "hablar", id, texto }                 → devuelve un WAV
 * Salida: { tipo: "progreso", idioma, cargado, total } · { tipo: "listo", idioma }
 *         { tipo: "audio", id, wav, rapidez } · { tipo: "error", id?, idioma?, mensaje }
 * `rapidez` = segundos de audio por segundo de cálculo: por debajo de ~1,2 el
 * dispositivo no da abasto y la página vuelve a la voz del sistema.
 *
 * El motor (ort.wasm.min.js, piper_phonemize.*) se sirve desde /voz/motor/, copiado de
 * node_modules por scripts/voz/copiar-motor-voz.mjs. Un solo hilo de WASM a propósito: el
 * multihilo exige aislar la página entre orígenes (COOP/COEP) y eso rompería Jitsi, el
 * inicio de sesión con Google y las fotos de cuenta.
 */
/* global ort, createPiperPhonemize */
importScripts("/voz/motor/ort.wasm.min.js", "/voz/motor/piper_phonemize.js");

ort.env.wasm.wasmPaths = "/voz/motor/";
ort.env.wasm.numThreads = 1;

// Cambiar el sufijo al cambiar de voz: la caché vieja se borra sola al preparar.
const CACHE = "elly-voz-v1";

let voz = null; // { idioma, sesion, config }
let preparando = null;
// Una frase a la vez: si se corta una lectura y empieza otra, la nueva espera a que
// termine la que ya corría en vez de pelear por la misma sesión de ONNX.
let cola = Promise.resolve();
const cancelados = new Set();
let fonemizador = null; // { wasm, datos }

/** Un archivo desde la caché del navegador o, la primera vez, desde la red (con progreso). */
async function traer(url, alProgreso) {
  const cache = await caches.open(CACHE);
  const guardado = await cache.match(url);

  if (guardado) return guardado.arrayBuffer();

  const respuesta = await fetch(url);

  if (!respuesta.ok || !respuesta.body) throw new Error(`descarga ${respuesta.status}`);

  const total = Number(respuesta.headers.get("content-length")) || 0;
  const lector = respuesta.body.getReader();
  const partes = [];
  let cargado = 0;

  for (;;) {
    const { done, value } = await lector.read();

    if (done) break;
    partes.push(value);
    cargado += value.length;
    if (alProgreso) alProgreso(cargado, total);
  }

  const blob = new Blob(partes);

  await cache.put(url, new Response(blob));

  return blob.arrayBuffer();
}

async function borrarCachesViejas() {
  for (const nombre of await caches.keys()) {
    if (nombre.startsWith("elly-voz-") && nombre !== CACHE) await caches.delete(nombre);
  }
}

/** El fonemizador (espeak-ng) se baja una vez y se reutiliza en cada frase. */
async function cargarFonemizador() {
  if (!fonemizador) {
    const [wasm, datos] = await Promise.all([
      fetch("/voz/motor/piper_phonemize.wasm").then((r) => r.arrayBuffer()),
      fetch("/voz/motor/piper_phonemize.data").then((r) => r.arrayBuffer()),
    ]);

    fonemizador = { wasm, datos };
  }

  return fonemizador;
}

/** Texto → ids de fonemas, con la voz de espeak que pide el modelo. */
async function fonemas(texto) {
  const { wasm, datos } = await cargarFonemizador();

  return new Promise((resolver, rechazar) => {
    createPiperPhonemize({
      wasmBinary: wasm,
      getPreloadedPackage: () => datos,
      print: (salida) => {
        try {
          resolver(JSON.parse(salida).phoneme_ids);
        } catch (e) {
          rechazar(e);
        }
      },
      printErr: () => {},
    })
      .then((modulo) => {
        modulo.callMain([
          "-l",
          voz.config.espeak.voice,
          "--input",
          JSON.stringify([{ text: texto }]),
          "--espeak_data",
          "/espeak-ng-data",
        ]);
      })
      .catch(rechazar);
  });
}

/** PCM flotante → WAV de 16 bits, que cualquier `<audio>` reproduce. */
function aWav(pcm, frecuencia) {
  const datos = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const texto = (pos, s) => [...s].forEach((c, i) => datos.setUint8(pos + i, c.charCodeAt(0)));

  texto(0, "RIFF");
  datos.setUint32(4, 36 + pcm.length * 2, true);
  texto(8, "WAVE");
  texto(12, "fmt ");
  datos.setUint32(16, 16, true);
  datos.setUint16(20, 1, true);
  datos.setUint16(22, 1, true);
  datos.setUint32(24, frecuencia, true);
  datos.setUint32(28, frecuencia * 2, true);
  datos.setUint16(32, 2, true);
  datos.setUint16(34, 16, true);
  texto(36, "data");
  datos.setUint32(40, pcm.length * 2, true);

  for (let i = 0; i < pcm.length; i++) {
    const m = Math.max(-1, Math.min(1, pcm[i]));

    datos.setInt16(44 + i * 2, m < 0 ? m * 0x8000 : m * 0x7fff, true);
  }

  return datos.buffer;
}

async function preparar({ idioma, modelo, config }) {
  if (voz && voz.idioma === idioma) return;

  await borrarCachesViejas();

  const configuracion = JSON.parse(new TextDecoder().decode(await traer(config)));
  const binario = await traer(modelo, (cargado, total) => postMessage({ tipo: "progreso", idioma, cargado, total }));
  const sesion = await ort.InferenceSession.create(binario, { executionProviders: ["wasm"] });

  await cargarFonemizador();
  // La voz del otro idioma ocupa ~60 MB de memoria: se suelta al cambiar.
  if (voz) await voz.sesion.release().catch(() => {});
  voz = { idioma, sesion, config: configuracion };
}

async function hablar(texto) {
  const ids = await fonemas(texto);
  const { noise_scale, length_scale, noise_w } = voz.config.inference;
  const entradas = {
    input: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)])),
    scales: new ort.Tensor("float32", Float32Array.from([noise_scale, length_scale, noise_w])),
  };

  if (Object.keys(voz.config.speaker_id_map || {}).length) {
    entradas.sid = new ort.Tensor("int64", BigInt64Array.from([0n]));
  }

  const inicio = performance.now();
  const { output } = await voz.sesion.run(entradas);
  const frecuencia = voz.config.audio.sample_rate;
  const rapidez = output.data.length / frecuencia / Math.max(0.001, (performance.now() - inicio) / 1000);

  return { wav: aWav(output.data, frecuencia), rapidez };
}

onmessage = async ({ data }) => {
  if (data.tipo === "preparar") {
    preparando = preparar(data);

    try {
      await preparando;
      postMessage({ tipo: "listo", idioma: data.idioma });
    } catch (e) {
      voz = null;
      postMessage({ tipo: "error", idioma: data.idioma, mensaje: String(e && e.message ? e.message : e) });
    }

    return;
  }

  if (data.tipo === "cancelar") {
    cancelados.add(data.id);

    return;
  }

  if (data.tipo === "hablar") {
    cola = cola.then(async () => {
      // Cortado mientras esperaba turno: ni se calcula.
      if (cancelados.delete(data.id)) return;

      try {
        if (preparando) await preparando;
        if (!voz) throw new Error("sin voz");

        const { wav, rapidez } = await hablar(data.texto);

        postMessage({ tipo: "audio", id: data.id, wav, rapidez }, [wav]);
      } catch (e) {
        postMessage({ tipo: "error", id: data.id, mensaje: String(e && e.message ? e.message : e) });
      }
    });
  }
};

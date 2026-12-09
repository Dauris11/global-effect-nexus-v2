// Copia el motor de la voz de Elly (ONNX Runtime Web + fonemizador de Piper) de
// node_modules a public/voz/motor/, para servirlo desde el propio portal y no
// depender de un CDN. Corre antes de `dev` y de `build`; la carpeta no se commitea.
import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const destino = "public/voz/motor";
const archivos = [
  ["node_modules/onnxruntime-web/dist", "ort.wasm.min.js"],
  ["node_modules/onnxruntime-web/dist", "ort-wasm-simd-threaded.mjs"],
  ["node_modules/onnxruntime-web/dist", "ort-wasm-simd-threaded.wasm"],
  ["node_modules/@diffusionstudio/piper-wasm/build", "piper_phonemize.js"],
  ["node_modules/@diffusionstudio/piper-wasm/build", "piper_phonemize.wasm"],
  ["node_modules/@diffusionstudio/piper-wasm/build", "piper_phonemize.data"],
];

await mkdir(destino, { recursive: true });
await Promise.all(archivos.map(([carpeta, nombre]) => copyFile(join(carpeta, nombre), join(destino, nombre))));
console.log(`voz: motor copiado a ${destino} (${archivos.length} archivos)`);

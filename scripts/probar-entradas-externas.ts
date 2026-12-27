// Datos que llegan de fuera: la cabecera de autenticación del correo y la dirección de avisos del navegador. Pura.
// Uso: npx tsx scripts/probar-entradas-externas.ts
import assert from "node:assert/strict";

import { autenticacionRecibida } from "../src/lib/correos-patrocinador";
import { esServicioDePush } from "../src/lib/push-servicios";

const nuestra = "mx.ejemplo.org; dkim=pass header.d=ejemplo.com; spf=pass; dmarc=pass";
const ajena = "otro.ejemplo.net; dkim=pass header.d=ejemplo.com; spf=pass; dmarc=pass";

assert.equal(autenticacionRecibida([nuestra], "mx.ejemplo.org"), "pass");
assert.equal(autenticacionRecibida([ajena, nuestra], "MX.ejemplo.org"), "pass");
assert.equal(autenticacionRecibida([ajena], "mx.ejemplo.org"), "desconocida");
assert.equal(autenticacionRecibida([nuestra, nuestra], "mx.ejemplo.org"), "desconocida");
assert.equal(autenticacionRecibida([nuestra], ""), "desconocida");
assert.equal(autenticacionRecibida([nuestra.replaceAll("pass", "fail"), ajena], "mx.ejemplo.org"), "fail");
console.log("✓ solo cuenta la cabecera del servidor que recibe");

for (const si of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://wns2-by3p.notify.windows.com/w/?token=x", "https://updates.push.services.mozilla.com/wpush/v2/x"]) assert.equal(esServicioDePush(si), true, si);
for (const no of ["http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://fcm.googleapis.com.ejemplo.com/x", "https://ejemplo.com/fcm.googleapis.com", "https://fcm.googleapis.com@ejemplo.com/x", "https://fcm.googleapis.com:8443/x", "https://malpush.apple.com.ejemplo.com/x", "no es url"]) assert.equal(esServicioDePush(no), false, no);
console.log("✓ los avisos solo se mandan a los servicios de los navegadores");

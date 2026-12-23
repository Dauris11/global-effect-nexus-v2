/**
 * Con qué clave se habla con el servidor de video de Cloudflare.
 *
 * Sus nombres son `SFU_APP_ID` / `SFU_APP_SECRET`. En la Fundación se guardaron como `TURN_KEY_ID` / `TURN_KEY_API_TOKEN`
 * y Vercel no deja renombrar una variable; además puede quedar una con cada nombre. Por eso cada dato se busca por su
 * lado: si falta el nuevo, vale el viejo. Entonces las `TURN_KEY_*` NO son claves de TURN (`prestadas`), y `turn.ts` lo
 * pregunta aquí para no usarlas como tales.
 */
const leer = (nombre: string) => process.env[nombre]?.trim() ?? "";

export function clavesSfu(): { id: string; secreto: string; prestadas: boolean } {
  const id = leer("SFU_APP_ID");
  const secreto = leer("SFU_APP_SECRET");

  return { id: id || leer("TURN_KEY_ID"), secreto: secreto || leer("TURN_KEY_API_TOKEN"), prestadas: !id || !secreto };
}

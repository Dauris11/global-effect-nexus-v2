import { spawnSync } from "node:child_process";
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from "node:crypto";

/**
 * La clave con que esta Mac cifra la base local y la sesión.
 *
 * macOS ata lo que Chromium guarda en el Llavero a una compilación exacta: sin cuenta de desarrollador de Apple, cada versión
 * volvería a pedir la contraseña dos veces. Por eso Chromium no lo usa (`use-mock-keychain`) y la clave la guarda y la lee la
 * herramienta del sistema, que es la misma en todas las versiones. Sigue en el Llavero, cifrada con la contraseña de la Mac;
 * lo que ya no hay es una pregunta cuando la lee otro programa de la misma cuenta, igual que en Windows.
 */
const SERVICIO = "Portal GlobalEffect";
const CUENTA = "clave de este equipo";
const MARCA = Buffer.from("GE1");
/** `security` contesta esto cuando no existe. Con cualquier otro fallo no se crea otra: taparía la que hay. */
const NO_ESTA = 44;

const herramienta = (argumentos, entrada) => {
  const r = spawnSync("/usr/bin/security", argumentos, { input: entrada, encoding: "utf8" });
  return { codigo: r.status, salida: (r.stdout ?? "").trim() };
};

function leerClave(security) {
  const leer = () => security(["find-generic-password", "-s", SERVICIO, "-a", CUENTA, "-w"]);
  let r = leer();
  if (r.codigo === NO_ESTA) {
    // Por la entrada y no como argumento: los argumentos de un programa los puede ver cualquiera.
    security(["-i"], `add-generic-password -s "${SERVICIO}" -a "${CUENTA}" -w "${randomBytes(32).toString("base64")}"\n`);
    r = leer();
  }
  const clave = Buffer.from(r.codigo === 0 ? r.salida : "", "base64");
  return clave.length === 32 ? clave : null;
}

/** Lo que cifró Chromium hasta la 0.1.16. Leer su clave pide permiso, y solo pasa si quedaba algo por subir. */
function descifrarDeChromium(r, datos) {
  if (r.codigo !== 0) throw new Error("sin_llavero");
  const d = createDecipheriv("aes-128-cbc", pbkdf2Sync(r.salida, "saltysalt", 1003, 16, "sha1"), Buffer.alloc(16, " "));
  return Buffer.concat([d.update(datos.subarray(3)), d.final()]).toString("utf8");
}

export function crearLlavero({ security = herramienta, fija = null } = {}) {
  let clave = fija;
  /** La respuesta vale hasta cerrar la app, también si dijeron que no: cada intento sería otra pregunta. */
  let deChromium = null;
  const pedir = () => {
    clave ??= leerClave(security);
    if (!clave) throw new Error("sin_llavero");
    return clave;
  };
  const esVieja = (datos) => !Buffer.from(datos).subarray(0, 3).equals(MARCA);
  return {
    esVieja,
    async cifrar(texto) {
      const iv = randomBytes(12);
      const c = createCipheriv("aes-256-gcm", pedir(), iv);
      const cuerpo = Buffer.concat([c.update(texto, "utf8"), c.final()]);
      return Buffer.concat([MARCA, iv, c.getAuthTag(), cuerpo]);
    },
    async descifrar(datos) {
      const b = Buffer.from(datos);
      if (esVieja(b)) return descifrarDeChromium((deChromium ??= security(["find-generic-password", "-s", "Portal GlobalEffect Safe Storage", "-w"])), b);
      const d = createDecipheriv("aes-256-gcm", pedir(), b.subarray(3, 15));
      d.setAuthTag(b.subarray(15, 31));
      return Buffer.concat([d.update(b.subarray(31)), d.final()]).toString("utf8");
    },
  };
}

import { readFileSync, renameSync, writeFileSync } from "node:fs";

/**
 * La sesión del portal en Mac. Chromium no usa el Llavero (ver `llavero-mac.mjs`), así que sus cookies quedarían en el disco
 * casi en claro. Aquí las que duran más que la app se le dejan solo en memoria y se guardan aparte, cifradas con la clave del
 * equipo; al abrir se devuelven.
 */
export class Sesion {
  #guardadas = new Map();
  /** Lo que puso esta clase: si llega tarde y pisa a una más nueva, se sabe que no la mandó el portal. */
  #propias = new Map();
  #turno = Promise.resolve();

  constructor({ cookies, portal, archivo, llavero }) {
    Object.assign(this, { cookies, portal: new URL(portal), archivo, llavero });
  }

  async restaurar() {
    try {
      const lista = JSON.parse(await this.llavero.descifrar(readFileSync(this.archivo)));
      for (const c of lista) if (c.expirationDate * 1000 > Date.now()) this.#guardadas.set(clave(c), c);
    } catch {
      // Sin archivo o cifrado con otra clave: se entra otra vez en el portal.
    }
    await Promise.all([...this.#guardadas.values()].map((c) => this.#enMemoria(c)));
    this.cookies.on("changed", (_e, c, causa, quitada) => this.#cambio(c, causa, quitada));
  }

  /** En memoria ya no caducan solas, y la app puede pasar semanas abierta. */
  caducar() {
    const vencidas = [...this.#guardadas.values()].filter((c) => c.expirationDate * 1000 <= Date.now());
    if (!vencidas.length) return;
    for (const c of vencidas) {
      this.#guardadas.delete(clave(c));
      void this.cookies.remove(new URL(c.path ?? "/", this.portal).href, c.name).catch(() => {});
    }
    this.#guardar();
  }

  /** Alguna cookie de acceso dura más que la app («Confiar en este dispositivo»). */
  dura() {
    return [...this.#guardadas.values()].some((c) => /^sb-.+-auth-token/.test(c.name));
  }

  /** Cuando esto termina, lo último que cambió ya está en el disco. */
  alDia() {
    return this.#turno;
  }

  #cambio(c, causa, quitada) {
    if (c.domain?.replace(/^\./, "") !== this.portal.hostname) return;
    const k = clave(c);
    const tenia = this.#guardadas.get(k);
    if (quitada) {
      // «overwrite» es la mitad de un cambio: la nueva llega justo después.
      if (causa === "overwrite" || !tenia) return;
      this.#guardadas.delete(k);
    } else if (!c.session) {
      this.#guardadas.set(k, c);
      void this.#enMemoria(c);
    } else {
      if (!tenia || tenia.value === c.value) return;
      if (this.#propias.get(k)?.has(c.value)) return void this.#enMemoria(tenia);
      this.#guardadas.delete(k);
    }
    this.#guardar();
  }

  #enMemoria(c) {
    const k = clave(c);
    const puestas = this.#propias.get(k) ?? new Set();
    puestas.add(c.value);
    // Solo importan las últimas.
    if (puestas.size > 5) puestas.delete(puestas.values().next().value);
    this.#propias.set(k, puestas);
    const { name, value, path, secure, httpOnly, sameSite } = c;
    return this.cookies.set({ url: new URL(path ?? "/", this.portal).href, name, value, path, secure, httpOnly, sameSite, ...(!c.hostOnly && { domain: c.domain }) }).catch((e) => console.error("[sesión]", e?.message));
  }

  #guardar() {
    this.#turno = this.#turno.then(async () => {
      const datos = await this.llavero.cifrar(JSON.stringify([...this.#guardadas.values()]));
      writeFileSync(`${this.archivo}.nueva`, datos, { mode: 0o600 });
      renameSync(`${this.archivo}.nueva`, this.archivo);
    }).catch((e) => console.error("[sesión]", e?.message));
  }
}

const clave = (c) => `${c.name}|${c.path}`;

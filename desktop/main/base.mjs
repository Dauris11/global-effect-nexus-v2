import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

/**
 * La base de la PC: la copia de trabajo y la cola de lo que falta por subir, por persona.
 *
 * SQLite viene dentro de Electron, así que no hay módulo nativo que compilar para Windows. El contenido va cifrado fila a
 * fila (AES-256-GCM) con una clave por persona que guarda el sistema (`llavero`: DPAPI en Windows): copiar el archivo a
 * otra PC no sirve de nada. En claro solo quedan identificadores, estados y fechas.
 */

const DIA = 86_400_000;

export class Base {
  #db;
  #llavero;
  #claves = new Map();

  /** `llavero`: `{ cifrar(texto): Promise<Buffer>, descifrar(datos): Promise<string> }`. */
  constructor(archivo, llavero) {
    this.#llavero = llavero;
    this.#db = new DatabaseSync(archivo);
    // FULL: lo que la pantalla dio por guardado sigue ahí aunque se vaya la luz un segundo después.
    this.#db.exec(`
      PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS ajuste (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS persona (
        id TEXT PRIMARY KEY, clave BLOB NOT NULL, copia BLOB, version TEXT, sincronizada INTEGER, cerrada INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS cola (
        orden INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, persona TEXT NOT NULL,
        estado TEXT NOT NULL CHECK (estado IN ('pendiente', 'atencion', 'subida')),
        incluida INTEGER NOT NULL DEFAULT 0, cambiada INTEGER NOT NULL, contenido BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS adjunto (id TEXT PRIMARY KEY, contenido BLOB NOT NULL);`);
  }

  cerrar() {
    this.#db.close();
  }

  ajuste(clave) {
    return this.#db.prepare("SELECT valor FROM ajuste WHERE clave = ?").get(clave)?.valor ?? null;
  }

  ponerAjuste(clave, valor) {
    this.#db.prepare("INSERT INTO ajuste VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor").run(clave, String(valor));
  }

  /** El identificador de esta PC ante el portal: se crea una vez. */
  equipo() {
    if (!this.ajuste("equipo")) this.ponerAjuste("equipo", randomUUID());
    return this.ajuste("equipo");
  }

  async #clave(persona) {
    if (this.#claves.has(persona)) return this.#claves.get(persona);
    const fila = this.#db.prepare("SELECT clave FROM persona WHERE id = ?").get(persona);
    const clave = fila ? Buffer.from(await this.#llavero.descifrar(Buffer.from(fila.clave)), "base64") : randomBytes(32);
    if (fila && this.#llavero.esVieja?.(fila.clave)) this.#db.prepare("UPDATE persona SET clave = ? WHERE id = ?").run(await this.#llavero.cifrar(clave.toString("base64")), persona);
    if (!fila) this.#db.prepare("INSERT INTO persona (id, clave) VALUES (?, ?)").run(persona, await this.#llavero.cifrar(clave.toString("base64")));
    this.#claves.set(persona, clave);
    return clave;
  }

  // La etiqueta ata cada contenido a su fila: no se puede mover el de una operación a otra.
  async #cifrar(persona, etiqueta, valor) {
    return this.#cifrarBytes(persona, etiqueta, JSON.stringify(valor));
  }

  async #cifrarBytes(persona, etiqueta, datos) {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", await this.#clave(persona), iv).setAAD(Buffer.from(etiqueta));
    const cuerpo = Buffer.concat([c.update(datos), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), cuerpo]);
  }

  async #descifrar(persona, etiqueta, datos) {
    return JSON.parse((await this.#descifrarBytes(persona, etiqueta, datos)).toString("utf8"));
  }

  async #descifrarBytes(persona, etiqueta, datos) {
    const b = Buffer.from(datos);
    const d = createDecipheriv("aes-256-gcm", await this.#clave(persona), b.subarray(0, 12)).setAAD(Buffer.from(etiqueta));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]);
  }

  // --- copia de trabajo

  async guardarCopia(copia, version, ahora) {
    const persona = copia.usuario.id;
    const cifrada = await this.#cifrar(persona, `copia:${persona}`, copia);
    this.#db.prepare("UPDATE persona SET copia = ?, version = ? WHERE id = ?").run(cifrada, version, persona);
    this.ponerAjuste("persona", persona);
    this.marcarAlDia(persona, ahora);
  }

  /** El portal confirmó que la copia está al día: lo que ya había subido viene dentro de ella. */
  marcarAlDia(persona, ahora) {
    this.#db.prepare("UPDATE persona SET sincronizada = ?, cerrada = 0 WHERE id = ?").run(ahora, persona);
    this.#db.prepare("UPDATE cola SET incluida = 1 WHERE persona = ? AND estado = 'subida'").run(persona);
    this.#db.prepare("DELETE FROM cola WHERE persona = ? AND estado = 'subida' AND cambiada < ?").run(persona, ahora - 7 * DIA);
  }

  situacion(persona) {
    const f = this.#db.prepare("SELECT version, sincronizada, cerrada, copia IS NOT NULL AS tiene FROM persona WHERE id = ?").get(persona);
    return f ? { version: f.version, sincronizada: f.sincronizada, cerrada: Boolean(f.cerrada), tiene: Boolean(f.tiene) } : null;
  }

  async copia(persona) {
    const f = this.#db.prepare("SELECT copia FROM persona WHERE id = ?").get(persona);
    return f?.copia ? this.#descifrar(persona, `copia:${persona}`, f.copia) : null;
  }

  /** Se cerró la sesión: la copia deja de verse hasta volver a entrar. La cola no se toca. */
  cerrarPersona(persona) {
    this.#db.prepare("UPDATE persona SET cerrada = 1 WHERE id = ?").run(persona);
  }

  /** Equipo retirado o sin permiso: se borra lo descargado. Lo que faltaba por subir se conserva cifrado. */
  borrarCopia(persona) {
    this.#db.prepare("UPDATE persona SET copia = NULL, version = NULL, cerrada = 1 WHERE id = ?").run(persona);
  }

  /**
   * Leer una clave que cifró Chromium pide permiso en Mac. A quien no le queda nada por subir no se le pide: se quita su copia
   * y se vuelve a bajar al entrar.
   */
  soltarViejas(esVieja) {
    for (const { id, clave } of this.#db.prepare("SELECT id, clave FROM persona WHERE id NOT IN (SELECT persona FROM cola WHERE estado <> 'subida')").all()) {
      if (!esVieja(clave)) continue;
      this.#db.prepare("DELETE FROM cola WHERE persona = ?").run(id);
      this.#db.prepare("DELETE FROM persona WHERE id = ?").run(id);
    }
  }

  // --- cola

  async agregar(persona, operacion, ahora, foto) {
    const contenido = await this.#cifrar(persona, `cola:${operacion.id}`, operacion);
    const cifrada = foto && (await this.#cifrarBytes(persona, `adjunto:${operacion.id}`, foto));
    this.#juntos(() => {
      this.#db.prepare("INSERT INTO cola (id, persona, estado, cambiada, contenido) VALUES (?, ?, 'pendiente', ?, ?)").run(operacion.id, persona, ahora, contenido);
      if (cifrada) this.#db.prepare("INSERT INTO adjunto VALUES (?, ?)").run(operacion.id, cifrada);
    });
  }

  /** `foto`: bytes para reemplazarla, `null` para quitarla; sin ella, la que hubiera se queda. */
  async cambiar(persona, operacion, estado, ahora, foto) {
    const contenido = await this.#cifrar(persona, `cola:${operacion.id}`, operacion);
    const cifrada = foto && (await this.#cifrarBytes(persona, `adjunto:${operacion.id}`, foto));
    this.#juntos(() => {
      this.#db.prepare("UPDATE cola SET estado = ?, incluida = 0, cambiada = ?, contenido = ? WHERE id = ? AND persona = ?").run(estado, ahora, contenido, operacion.id, persona);
      // Ya subida, la foto está en el portal: guardarla también aquí solo ocuparía disco.
      if (foto === null || estado === "subida") this.#db.prepare("DELETE FROM adjunto WHERE id = ?").run(operacion.id);
      if (cifrada) this.#db.prepare("INSERT INTO adjunto VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET contenido = excluded.contenido").run(operacion.id, cifrada);
    });
  }

  quitar(persona, id) {
    const quitada = this.#db.prepare("DELETE FROM cola WHERE id = ? AND persona = ? AND estado <> 'subida'").run(id, persona).changes > 0;
    if (quitada) this.#db.prepare("DELETE FROM adjunto WHERE id = ?").run(id);
    return quitada;
  }

  /** La foto de una operación. Va aparte de la cola porque la cola se lee entera en cada cambio de pantalla. */
  async adjunto(persona, id) {
    const f = this.#db.prepare("SELECT contenido FROM adjunto WHERE id = ?").get(id);
    return f ? this.#descifrarBytes(persona, `adjunto:${id}`, f.contenido) : null;
  }

  /** El registro y su foto se guardan los dos o ninguno. */
  #juntos(hacer) {
    this.#db.exec("BEGIN");
    try {
      hacer();
      this.#db.exec("COMMIT");
    } catch (error) {
      this.#db.exec("ROLLBACK");
      throw error;
    }
  }

  async cola(persona) {
    const filas = this.#db.prepare("SELECT id, estado, incluida, contenido FROM cola WHERE persona = ? ORDER BY orden").all(persona);
    return Promise.all(filas.map(async (f) => ({ ...(await this.#descifrar(persona, `cola:${f.id}`, f.contenido)), estado: f.estado, incluida: Boolean(f.incluida) })));
  }

  siguienteProvisional() {
    const n = Number(this.ajuste("provisional") ?? 0) + 1;
    this.ponerAjuste("provisional", n);
    return `P-${String(n).padStart(4, "0")}`;
  }
}
